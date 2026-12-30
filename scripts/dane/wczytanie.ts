/**
 * Zapis pliku listy w działającej bazie (W-19/K9). Całość działa w jednej transakcji wywołującego, więc odmowa w dowolnym
 * miejscu nic nie zostawia. Istniejących wierszy nie zmieniamy, poza pustym oczekiwanym rodzajem, który uzupełnia plik.
 */
import { isDeepStrictEqual } from 'node:util';
import { bledyTresciListy, type PunktListy, type TrescListy } from '../../packages/kontrakt/src/index.ts';
import type { Sql } from './dane.ts';
import { odmow, type PlikListy, type PrzepisPliku } from './plik-listy.ts';

export interface Liczby {
  regulacje: number;
  przepisy: number;
  dokumenty: number;
  /** Uzupełniony oczekiwany rodzaj w istniejących dokumentach. */
  rodzaje: number;
}
export interface WynikWczytania {
  nowaLista: boolean;
  /** `null`: plik nie tworzy wersji listy. `nowa: false`: ta treść już jest w bazie. */
  wersja: { numer: string; nowa: boolean } | null;
  dodane: Liczby;
  /** Były w bazie wcześniej. */
  zastane: Liczby;
}

interface WierszWersji {
  id: string;
  numer: string;
  stan: 'szkic' | 'opublikowana' | 'wycofana';
  tresc: TrescListy;
  obowiazujaca: boolean;
  zaplanowana: boolean;
}

const zera = (): Liczby => ({ regulacje: 0, przepisy: 0, dokumenty: 0, rodzaje: 0 });
const taSama = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Daty RRRR-MM-DD porównują się jak tekst; `do` to ostatni dzień obowiązywania. */
const nachodza = (a: PrzepisPliku, b: PrzepisPliku) =>
  a.od <= (b.do ?? '9999-12-31') && b.od <= (a.do ?? '9999-12-31');

export async function wczytaj(sql: Sql, plik: PlikListy): Promise<WynikWczytania> {
  const dodane = zera();
  const zastane = zera();
  const { lista } = plik;

  // Pierwsze zapytanie transakcji: panel może czytać, a jego zapisy czekają. Kolejność jak w funkcjach panelu, które
  // blokują listę przed przepisami, więc nie ma zakleszczenia.
  await sql(
    `lock table redacta.listy, redacta.regulacje, redacta.przepisy, redacta.wersje_list, redacta.umowy_testowe
     in exclusive mode`,
  );

  const wstaw = async (tabela: string, wiersz: Record<string, unknown>) => {
    const kolumny = Object.keys(wiersz).map((k) => `"${k}"`).join(', ');
    await sql(
      `insert into redacta.${tabela} (${kolumny})
       select ${kolumny} from jsonb_populate_record(null::redacta.${tabela}, $1::text::jsonb)`,
      [JSON.stringify(wiersz)],
    );
  };
  // Te same zdarzenia co w panelu, bez osoby.
  const dziennik = (zdarzenie: string, obiekt: string, po: object, przed: object | null = null) =>
    sql('select redacta.dopisz_dziennik($1::text, null, $2::text::uuid, $3::text::jsonb, $4::text::jsonb, null)', [
      zdarzenie, obiekt, JSON.stringify(przed), JSON.stringify(po),
    ]);

  // Lista ------------------------------------------------------------------------------------------------
  const listy = (await sql('select id, nazwa, rodzaj from redacta.listy')) as { id: string; nazwa: string; rodzaj: string }[];
  const wBazie = listy.find((l) => l.id === lista.id);
  if (wBazie && wBazie.rodzaj !== lista.rodzaj) odmow('lista.rodzaj', 'inny_rodzaj', 'Lista w bazie ma inny rodzaj.');
  if (wBazie && !taSama(wBazie.nazwa, lista.nazwa)) {
    odmow('lista.nazwa', 'inna_nazwa', 'Lista o tym id ma w bazie inną nazwę. Popraw id albo nazwę.');
  }
  const uzupelnia = !plik.wersja || 'uzupelnienie' in plik.wersja;
  if (!wBazie) {
    if (uzupelnia) odmow('lista.id', 'nie_znaleziono', 'Uzupełnić można tylko istniejącą listę.');
    if (lista.rodzaj === 'ogolna' && listy.some((l) => l.rodzaj === 'ogolna')) {
      odmow('lista.id', 'przeglad_istnieje', 'Przegląd ogólny już istnieje. Podaj jego id, a powstanie nowa wersja.');
    }
    await wstaw('listy', lista);
  }

  // Najpierw ta, na której powstałby szkic w panelu; szkic jest ostatni.
  const wersje = (await sql(
    `select id, numer, stan, tresc, coalesce(id = redacta.wersja_obowiazujaca(lista_id), false) as obowiazujaca,
       stan = 'opublikowana' and obowiazuje_od > now() as zaplanowana
     from redacta.wersje_list where lista_id = $1
     order by stan = 'szkic', stan = 'opublikowana' desc, obowiazuje_od desc`,
    [lista.id],
  )) as unknown as WierszWersji[];
  const wczytana = wersje.find((w) => w.id === plik.wersja?.id);
  if (!wczytana && wersje.some((w) => w.stan === 'szkic')) {
    odmow(
      'lista', 'szkic_istnieje',
      'Ta lista ma już szkic, a polecenie go nie nadpisuje. Dokończ go i opublikuj w panelu ISKT albo wprowadź tam zmiany.',
    );
  }
  const wynikWersji = async (): Promise<WynikWczytania['wersja']> => {
    if (!plik.wersja) return null;
    if (wczytana) {
      zastane.regulacje = plik.regulacje.length;
      zastane.przepisy = plik.regulacje.flatMap((r) => r.przepisy).length;
      return { numer: wczytana.numer, nowa: false };
    }
    return nowaWersja(plik.wersja);
  };

  // Regulacje i przepisy ---------------------------------------------------------------------------------
  /** Identyfikator z pliku → identyfikator w bazie. */
  async function przepisy(): Promise<Map<string, string>> {
    const mapa = new Map<string, string>();
    const regulacje = (await sql('select id, nazwa, numer from redacta.regulacje')) as Record<'id' | 'nazwa' | 'numer', string>[];
    const znane = (await sql(
      `select id, regulacja_id, oznaczenie, tresc, od::text as od, "do"::text as "do" from redacta.przepisy`,
    )) as unknown as (PrzepisPliku & { regulacja_id: string })[];
    for (const [i, r] of plik.regulacje.entries()) {
      const miejsce = `regulacje[${i}]`;
      const oNumerze = regulacje.filter((x) => taSama(x.numer, r.numer));
      const pasujace = oNumerze.filter((x) => taSama(x.nazwa, r.nazwa));
      const jest = regulacje.find((x) => x.id === r.id) ?? pasujace[0];
      if (!jest && oNumerze.length > 0) {
        odmow(`${miejsce}.nazwa`, 'inna_nazwa', 'Regulacja o tym numerze ma w bazie inną nazwę. Wpisz ją tak jak w panelu ISKT.');
      }
      if (jest?.id !== r.id && pasujace.length > 1) {
        odmow(miejsce, 'niejednoznaczna', 'W bazie jest kilka regulacji o tym numerze i nazwie.');
      }
      const { przepisy: przepisyPliku, ...wiersz } = r;
      if (jest) zastane.regulacje += 1;
      else {
        await wstaw('regulacje', wiersz);
        await dziennik('regulacja.zapis', r.id, { nazwa: r.nazwa, numer: r.numer, zrodlo: r.zrodlo });
        dodane.regulacje += 1;
      }
      const regulacja_id = jest?.id ?? r.id;
      for (const [j, p] of przepisyPliku.entries()) {
        const kolidujace = znane.filter(
          (x) => x.regulacja_id === regulacja_id && taSama(x.oznaczenie, p.oznaczenie) && nachodza(x, p),
        );
        const ten =
          znane.find((x) => x.id === p.id) ??
          kolidujace.find((x) => x.tresc.trim() === p.tresc.trim() && x.od === p.od && x.do === p.do);
        if (ten) {
          mapa.set(p.id, ten.id);
          zastane.przepisy += 1;
          continue;
        }
        if (kolidujace.length > 0) {
          odmow(
            `${miejsce}.przepisy[${j}]`, 'inny_przepis',
            'Ta jednostka ma już w tym okresie inną treść albo inne daty. Popraw plik albo przepis w panelu ISKT.',
          );
        }
        await wstaw('przepisy', { ...p, regulacja_id });
        const { id, ...opis } = p;
        await dziennik('przepis.zapis', id, opis);
        znane.push({ ...p, regulacja_id });
        mapa.set(id, id);
        dodane.przepisy += 1;
      }
    }
    return mapa;
  }

  // Wersja -------------------------------------------------------------------------------------------------
  async function nowaWersja(nowa: NonNullable<PlikListy['wersja']>) {
    const obowiazujaca = wersje.find((w) => w.obowiazujaca);
    let podstawa: WierszWersji | undefined = wersje[0];
    let tresc: TrescListy;
    if ('uzupelnienie' in nowa) {
      if (!obowiazujaca) return odmow('lista', 'brak_wersji', 'Uzupełnić można tylko listę z obowiązującą wersją.');
      if (wersje.some((w) => w.zaplanowana)) {
        odmow('lista', 'zaplanowana_wersja', 'Ta lista ma wersję zaplanowaną na później. Uzupełnij ją, gdy zacznie obowiązywać.');
      }
      podstawa = obowiazujaca;
      tresc = { ...obowiazujaca.tresc, ...nowa.uzupelnienie };
      const [blad] = bledyTresciListy(tresc, lista.rodzaj);
      if (blad) odmow('lista', 'niepoprawna_wersja', 'Obowiązującej wersji nie da się skopiować. Popraw ją w panelu ISKT.');
    } else {
      const mapa = await przepisy();
      tresc = {
        ...nowa.tresc,
        punkty: nowa.tresc.punkty.map((p) => ({ ...p, przepisy: p.przepisy!.map((id) => mapa.get(id)!) })),
      };
    }
    // Taka sama treść wpisana wcześniej ręcznie.
    if (obowiazujaca && isDeepStrictEqual(tresc, obowiazujaca.tresc)) return { numer: obowiazujaca.numer, nowa: false };
    await sprawdzZastapione(tresc.zastepuje, 'uzupelnienie' in nowa ? 'uzupelnij' : 'tresc');

    const [glowny, poboczny] = wersje
      .map((w) => w.numer.split('.').map(Number) as [number, number])
      .reduce((a, b) => (b[0] > a[0] || (b[0] === a[0] && b[1] > a[1]) ? b : a), [1, -1]);
    const numer = `${glowny}.${poboczny + 1}`;
    // Bez autorów, jak po imporcie: publikacja traktuje taki szkic jak własny i wymaga uzasadnienia.
    await wstaw('wersje_list', { id: nowa.id, lista_id: lista.id, numer, tresc, powod: plik.powod, poprzednia_id: podstawa?.id ?? null });
    const opis = { lista: wBazie?.nazwa ?? lista.nazwa, numer };
    await dziennik('lista.nowy_szkic', nowa.id, opis);
    const dawne = new Map(podstawa?.tresc.punkty.map((p) => [p.id, p]));
    const nowe = new Set(tresc.punkty.map((p) => p.id));
    const zmienione: PunktListy[] = [
      ...tresc.punkty.filter((p) => !isDeepStrictEqual(p, dawne.get(p.id))),
      ...[...dawne.values()].filter((p) => !nowe.has(p.id)),
    ];
    await dziennik('lista.szkic', nowa.id, { ...opis, powod: plik.powod, zmienione_punkty: zmienione.map((p) => p.nazwa) });
    return { numer, nowa: true };
  }

  /** Jak w szkic_zapisz: najnowsza niewycofana wersja przeglądu ogólnego, także szkic. */
  async function sprawdzZastapione(zastepuje: string[] | undefined, miejsce: string) {
    if (!zastepuje?.length) return;
    const [ogolna] = await sql(
      `select w.tresc -> 'punkty' as punkty from redacta.wersje_list w join redacta.listy l on l.id = w.lista_id
       where l.rodzaj = 'ogolna' and w.stan <> 'wycofana' order by string_to_array(w.numer, '.')::integer[] desc limit 1`,
    );
    const punkty = new Set(((ogolna?.punkty ?? []) as PunktListy[]).map((p) => p.id));
    const nr = zastepuje.findIndex((id) => !punkty.has(id));
    if (nr >= 0) odmow(`${miejsce}.zastepuje[${nr}]`, 'zastapiony_punkt', 'W przeglądzie ogólnym nie ma tego punktu.');
  }

  const wersja = await wynikWersji();

  // Dokumenty testowe ------------------------------------------------------------------------------------
  const dokumenty = (await sql(
    'select id, nazwa, tekst, tekst_skrot, oczekiwane, oczekiwany_rodzaj from redacta.umowy_testowe where lista_id = $1',
    [lista.id],
  )) as unknown as (PlikListy['dokumenty'][number] & { tekst_skrot: string })[];
  // Uzupełnienie dotyczy dokumentów, które były przed wczytaniem.
  for (const [i, { dokument, rodzaj }] of plik.rodzajeDokumentow.entries()) {
    const miejsce = `uzupelnij.oczekiwany_rodzaj[${i}]`;
    const pasujace = dokumenty.filter((d) => taSama(d.nazwa, dokument));
    const [d] = pasujace;
    if (!d) return odmow(`${miejsce}.dokument`, 'nie_znaleziono', 'Ta lista nie ma dokumentu testowego o tej nazwie.');
    if (pasujace.length > 1) odmow(`${miejsce}.dokument`, 'niejednoznaczny', 'Ta lista ma kilka dokumentów o tej nazwie.');
    if (d.oczekiwany_rodzaj === rodzaj) {
      zastane.rodzaje += 1;
      continue;
    }
    if (d.oczekiwany_rodzaj) odmow(`${miejsce}.rodzaj`, 'rodzaj_wpisany', 'Dokument ma już inny rodzaj. Zmień go w panelu ISKT.');
    await sql(
      'update redacta.umowy_testowe set oczekiwany_rodzaj = $2, rewizja = rewizja + 1 where id = $1::text::uuid',
      [d.id, rodzaj],
    );
    const opis = { nazwa: d.nazwa, tekst_skrot: d.tekst_skrot, oczekiwane: d.oczekiwane };
    await dziennik('umowa_testowa.zapis', d.id, { ...opis, oczekiwany_rodzaj: rodzaj }, opis);
    dodane.rodzaje += 1;
  }
  for (const [i, nowy] of plik.dokumenty.entries()) {
    const oNazwie = dokumenty.filter((d) => taSama(d.nazwa, nowy.nazwa));
    const taki = (d: PlikListy['dokumenty'][number]) =>
      d.tekst === nowy.tekst && d.oczekiwany_rodzaj === nowy.oczekiwany_rodzaj && isDeepStrictEqual(d.oczekiwane, nowy.oczekiwane);
    if (dokumenty.some((d) => d.id === nowy.id) || oNazwie.some(taki)) {
      zastane.dokumenty += 1;
      continue;
    }
    if (oNazwie.length > 0) {
      odmow(`dokumenty[${i}]`, 'inny_dokument', 'Ta lista ma już inny dokument o tej nazwie. Zmień nazwę albo popraw go w panelu ISKT.');
    }
    await wstaw('umowy_testowe', { ...nowy, lista_id: lista.id, fikcyjna: true });
    const [w] = await sql('select tekst_skrot from redacta.umowy_testowe where id = $1::text::uuid', [nowy.id]);
    await dziennik('umowa_testowa.zapis', nowy.id, {
      nazwa: nowy.nazwa, tekst_skrot: w!.tekst_skrot, oczekiwane: nowy.oczekiwane,
      ...(nowy.oczekiwany_rodzaj ? { oczekiwany_rodzaj: nowy.oczekiwany_rodzaj } : {}),
    });
    dodane.dokumenty += 1;
  }
  return { nowaLista: !wBazie, wersja, dodane, zastane };
}
