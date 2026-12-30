/**
 * W-19/K8 i K9 od polecenia do bazy. Lokalnie i w jobie `test` baza działa w procesie (PGlite), a w jobie `baza` te same
 * testy idą na prawdziwym Postgresie (`REDACTA_TEST_BAZY=lokalna`).
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import ogolna from '../../packages/silnik/dane/lista-ogolna-przykladowa.json';
import { CZAS_STARTU, utworzStanowisko, type Stanowisko } from '../../supabase/functions/api/testy/stanowisko.ts';
import { REPO } from '../dev/ustawienia.ts';
import { eksportuj, importuj, wLokalnejBazie, type Dane, type WBazie } from './dane.ts';
import { dodaj } from './dodaj.ts';

const PRAWDZIWA = process.env.REDACTA_TEST_BAZY === 'lokalna';
// Testy czyszczą tabele list, a lokalna baza poza CI ma dane właściciela (ADR-008).
if (PRAWDZIWA && process.env.CI !== 'true') throw new Error('REDACTA_TEST_BAZY działa tylko w CI: testy kasują listy.');

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- testy zmieniają dowolne pole pliku
type Plik = any;
const [pelny, uzupelnienie] = [...readFileSync(new URL('README.md', import.meta.url), 'utf8').matchAll(/```json\n(.*?)```/gs)]
  .map(([, json]) => JSON.parse(json!) as Plik) as [Plik, Plik];
const zmieniony = (zrodlo: Plik, zmien: (p: Plik) => void): Plik => {
  const p = structuredClone(zrodlo) as Plik;
  zmien(p);
  return p;
};

let stanowisko: Stanowisko | undefined;
let wBazie: WBazie;
let katalog: string;
const sql = (tresc: string, parametry: string[] = []) => wBazie((q) => q(tresc, parametry));

beforeAll(async () => {
  katalog = mkdtempSync(path.join(process.env.TMPDIR ?? tmpdir(), 'redacta-dodaj.'));
  if (PRAWDZIWA) {
    wBazie = wLokalnejBazie;
    return;
  }
  const s = (stanowisko = await utworzStanowisko());
  wBazie = async (praca, { zapisz = true } = {}) => {
    await s.sql('begin isolation level repeatable read');
    try {
      const wynik = await praca((tresc, parametry = []) => s.sql(tresc, parametry));
      await s.sql(zapisz ? 'commit' : 'rollback');
      return wynik;
    } catch (blad) {
      await s.sql('rollback');
      throw blad;
    }
  };
}, CZAS_STARTU);
afterAll(async () => {
  await stanowisko?.zamknij();
  rmSync(katalog, { recursive: true, force: true });
});

// Dane, które polecenie zastaje ------------------------------------------------------------------------

const wyczysc = () =>
  sql('truncate redacta.listy, redacta.wersje_list, redacta.umowy_testowe, redacta.regulacje, redacta.przepisy cascade');
const ID = (n: number) => `77777777-0000-4000-8000-00000000000${n}`;
const PUNKT = {
  id: 'skladka', nazwa: 'Składka', pytanie: 'Czy umowa podaje składkę?', podstawa: 'Regulamin ligi, pkt 1', waga: 'istotny',
  frazy: ['składk* klubow*'], warunek: 'Przykładowy warunek: umowa podaje składkę.', przepisy: [ID(2)],
};

beforeEach(async () => {
  await wyczysc();
  const wstaw = (tabela: string, wiersze: object[]) =>
    wBazie(async (q) => {
      for (const w of wiersze) {
        const k = Object.keys(w).map((x) => `"${x}"`).join(', ');
        await q(
          `insert into redacta.${tabela} (${k}) select ${k} from jsonb_populate_record(null::redacta.${tabela}, $1::text::jsonb)`,
          [JSON.stringify(w)],
        );
      }
    });
  await wstaw('regulacje', [{ id: ID(1), nazwa: 'Regulamin ligi', numer: 'L/1', zrodlo: 'https://liga.example/r' }]);
  await wstaw('przepisy', [{ id: ID(2), regulacja_id: ID(1), oznaczenie: 'pkt 1', tresc: 'Składka jest roczna.', od: '2026-01-01' }]);
  await wstaw('listy', [
    { id: 'umowa_klubowa', nazwa: 'Umowa klubowa' },
    { id: 'przeglad', nazwa: 'Przegląd przykładowy', rodzaj: 'ogolna' },
  ].map((l) => ({ rodzaj: 'szczegolowa', ...l })));
  const wydana = { stan: 'opublikowana', numer: '1.0', obowiazuje_od: '2026-01-02T00:00:00Z' };
  await wstaw('wersje_list', [
    { ...wydana, id: ID(3), lista_id: 'umowa_klubowa', tresc: { nazwa: 'Umowa klubowa', stan_prawny: '2026-01-01', punkty: [PUNKT] } },
    {
      ...wydana, id: ID(4), lista_id: 'przeglad',
      tresc: { ...ogolna, punkty: ogolna.punkty.map((p) => ({ ...p, przepisy: [ID(2)] })) },
    },
  ]);
  await wstaw('umowy_testowe', [
    { id: ID(5), lista_id: 'umowa_klubowa', nazwa: 'Umowa przykładowa A', fikcyjna: true, tekst: 'Umowa klubowa', oczekiwane: { skladka: 'brak' } },
    { id: ID(6), lista_id: 'przeglad', nazwa: 'Dokument przeglądu', fikcyjna: true, tekst: 'Tekst', oczekiwane: { 'przyklad-robot': 'ukryty' } },
  ]);
});

// Pomocnicze -------------------------------------------------------------------------------------------

let numer = 0;
function zapisz(plik: Plik): string {
  numer += 1;
  const sciezka = path.join(katalog, `plik-${numer}.json`);
  writeFileSync(sciezka, JSON.stringify(plik));
  return sciezka;
}
const uruchom = (plik: Plik, ...opcje: string[]) => dodaj(['--plik', zapisz(plik), ...opcje], {}, wBazie);

/** Każdy wiersz każdej tabeli aplikacji. */
const stan = () =>
  wBazie(async (q) => {
    const tabele = await q("select tablename as t from pg_catalog.pg_tables where schemaname = 'redacta' order by 1");
    const wynik: Record<string, string[]> = {};
    for (const { t } of tabele) {
      wynik[t as string] = (await q(`select to_jsonb(w)::text as w from redacta.${t as string} w order by 1`)).map((x) => x.w as string);
    }
    return wynik;
  });
type Stan = Awaited<ReturnType<typeof stan>>;
/** Ile wierszy doszło w tabelach, które się zmieniły. Zmiana albo zniknięcie starego wiersza to błąd. */
function doszlo(przed: Stan, po: Stan): Record<string, number> {
  const wynik: Record<string, number> = {};
  for (const [tabela, wiersze] of Object.entries(po)) {
    const nowe = new Set(wiersze);
    for (const w of przed[tabela]!) expect(nowe.has(w), `zmieniony wiersz w ${tabela}`).toBe(true);
    if (wiersze.length !== przed[tabela]!.length) wynik[tabela] = wiersze.length - przed[tabela]!.length;
  }
  return wynik;
}
const wersja = async (lista: string, nr: string) =>
  (await sql('select stan, tresc, poprzednia_id, powod from redacta.wersje_list where lista_id = $1 and numer = $2', [lista, nr]))[0]!;
const opublikuj = (lista: string, od = 'now()') =>
  sql(`update redacta.wersje_list set stan = 'opublikowana', obowiazuje_od = ${od} where lista_id = $1 and stan = 'szkic'`, [lista]);

const PELNY = { regulacje: 1, przepisy: 2, listy: 1, wersje_list: 1, umowy_testowe: 1 };

describe('W-19/K9: nowa treść', () => {
  it('dodaje szkic nowej listy z przepisami i dokumentem, a ponowienie niczego nie dubluje', async () => {
    const przed = await stan();
    const wynik = await uruchom(pelny);
    expect(wynik).toContain('powstał 1.0 nowej listy');
    expect(wynik).toContain('Dodane: regulacje: 1, przepisy: 2, dokumenty testowe: 1, oczekiwany rodzaj: 0');
    const po = await stan();
    expect(doszlo(przed, po)).toEqual({ ...PELNY, dziennik: 6 });

    const { tresc, stan: stanWersji } = (await wersja('regulamin_boiska', '1.0')) as { tresc: Plik; stan: string };
    expect(stanWersji).toBe('szkic');
    const zBazy = await sql("select id from redacta.przepisy where oznaczenie in ('pkt 1', 'pkt 2') and id <> $1::text::uuid", [ID(2)]);
    expect([...tresc.punkty[0].przepisy].sort()).toEqual(zBazy.map((p) => p.id).sort());
    // Poza zamianą kluczy na identyfikatory treść jest taka jak w pliku.
    tresc.punkty[0].przepisy = pelny.tresc.punkty[0].przepisy;
    expect(tresc).toEqual(pelny.tresc);

    expect(await uruchom(pelny)).toContain('bez nowego, ta treść jest już w wersji 1.0');
    expect(await stan()).toEqual(po);
  });

  it('ponowienie po zmianach i publikacji w panelu też niczego nie dubluje', async () => {
    await uruchom(pelny);
    await sql("update redacta.wersje_list set tresc = jsonb_set(tresc, '{nazwa}', '\"Inna\"') where stan = 'szkic'");
    await sql("update redacta.przepisy set tresc = 'Poprawiona', oznaczenie = 'pkt 9' where oznaczenie = 'pkt 2'");
    await sql("update redacta.umowy_testowe set nazwa = 'Po zmianie' where lista_id = 'regulamin_boiska'");
    await opublikuj('regulamin_boiska');
    const przed = await stan();
    await uruchom(pelny);
    expect(await stan()).toEqual(przed);
  });

  it('dodaje szkic nowej wersji istniejącej listy i korzysta z regulacji i przepisu z bazy', async () => {
    const plik = zmieniony(pelny, (p) => {
      p.lista = { id: 'umowa_klubowa', nazwa: 'Umowa klubowa' };
      p.regulacje = [
        {
          nazwa: 'regulamin ligi', numer: 'L/1', zrodlo: 'https://liga.example/inny',
          przepisy: [
            { klucz: 'pkt-1', oznaczenie: 'Pkt 1', tresc: 'Składka jest roczna.', od: '2026-01-01' },
            { klucz: 'pkt-2', oznaczenie: 'pkt 2', tresc: 'Nowy punkt.', od: '2026-01-01' },
          ],
        },
      ];
    });
    const przed = await stan();
    expect(await uruchom(plik)).toContain('powstał 1.1 istniejącej listy');
    expect(doszlo(przed, await stan())).toEqual({ przepisy: 1, wersje_list: 1, umowy_testowe: 1, dziennik: 4 });
    const w = (await wersja('umowa_klubowa', '1.1')) as { tresc: Plik; poprzednia_id: string; powod: string };
    expect(w.poprzednia_id).toBe(ID(3));
    expect(w.powod).toBe('Pierwsza treść z pliku');
    expect(w.tresc.punkty[0].przepisy[0]).toBe(ID(2));
  });

  it('dodaje nową wersję przeglądu ogólnego, a drugiego nie zakłada', async () => {
    const plik = zmieniony(pelny, (p) => {
      p.lista = { id: 'przeglad', nazwa: 'Przegląd przykładowy', rodzaj: 'ogolna' };
      p.tresc = { ...ogolna, punkty: ogolna.punkty.map((x) => ({ ...x, przepisy: ['pkt-1'] })) };
      delete p.dokumenty;
    });
    const drugi = zmieniony(plik, (p) => (p.lista.id = 'inny_przeglad'));
    await expect(uruchom(drugi)).rejects.toThrow('przeglad_istnieje');
    expect(await uruchom(plik)).toContain('powstał 1.1 istniejącej listy');
  });

  it.each<[string, (p: Plik) => void, string]>([
    ['zły dokument na końcu pliku', (p) => (p.dokumenty[0].fikcyjna = false), 'dokumenty[0].fikcyjna: brak'],
    ['inna treść przepisu z bazy', (p) => {
      p.regulacje.push({
        nazwa: 'Regulamin ligi', numer: 'L/1', zrodlo: 'https://liga.example/r',
        przepisy: [{ klucz: 'x', oznaczenie: 'pkt 1', tresc: 'Składka jest miesięczna.', od: '2026-06-01' }],
      });
    }, 'regulacje[1].przepisy[0]: inny_przepis'],
    ['inna nazwa regulacji', (p) => (p.regulacje[0].numer = 'L/1'), 'regulacje[0].nazwa: inna_nazwa'],
    ['nieistniejący zastąpiony punkt', (p) => (p.tresc.zastepuje = ['nie-ma']), 'tresc.zastepuje[0]: zastapiony_punkt'],
    ['inny rodzaj listy', (p) => (p.lista = { id: 'przeglad', nazwa: 'Przegląd przykładowy' }), 'lista.rodzaj: inny_rodzaj'],
    ['id innej listy', (p) => (p.lista.id = 'umowa_klubowa'), 'lista.nazwa: inna_nazwa'],
    ['inny dokument o tej nazwie', (p) => {
      p.lista = { id: 'umowa_klubowa', nazwa: 'Umowa klubowa' };
      p.dokumenty[0].nazwa = 'Umowa przykładowa A';
    }, 'dokumenty[0]: inny_dokument'],
  ])('błąd niczego nie zapisuje: %s', async (_, zmien, oczekiwany) => {
    const przed = await stan();
    await expect(uruchom(zmieniony(pelny, zmien))).rejects.toThrow(oczekiwany);
    expect(await stan()).toEqual(przed);
  });

  it('błąd bazy w połowie zapisu niczego nie zostawia i nie cytuje pliku', async () => {
    const przed = await stan();
    // Ostatni zapis wczytania: wszystkie wcześniejsze już się udały.
    const zAwaria: WBazie = (praca, opcje) =>
      wBazie((q) => praca((t, p) => q(t.replace('insert into redacta.umowy_testowe (', 'insert into redacta.umowy_testowe (brak, '), p)), opcje);
    await expect(dodaj(['--plik', zapisz(pelny)], {}, zAwaria)).rejects.toThrow('Nic nie zapisano.');
    expect(await stan()).toEqual(przed);
  });
});

describe('uzupełnienie istniejącej listy', () => {
  it('kopiuje punkty z obowiązującej wersji, dodaje frazy, dokument i pusty rodzaj, a ponowienie nic nie zmienia', async () => {
    const przed = await stan();
    const wynik = await uruchom(uzupelnienie);
    expect(wynik).toContain('powstał 1.1 istniejącej listy');
    expect(wynik).toContain('dokumenty testowe: 1, oczekiwany rodzaj: 1');
    const { tresc, stan: s } = await wersja('umowa_klubowa', '1.1');
    expect(s).toBe('szkic');
    expect(tresc).toEqual({
      nazwa: 'Umowa klubowa', stan_prawny: '2026-01-01', punkty: [PUNKT],
      rozpoznanie: uzupelnienie.uzupelnij.rozpoznanie, zastepuje: ['przyklad-opiekun'],
    });

    const po = await stan();
    const dokument = await sql('select oczekiwany_rodzaj, rewizja from redacta.umowy_testowe where id = $1::text::uuid', [ID(5)]);
    expect(dokument).toEqual([{ oczekiwany_rodzaj: 'pewna', rewizja: 2 }]);
    // Poza tym jednym dokumentem stare wiersze są nietknięte.
    const bez = (x: Stan) => ({ ...x, umowy_testowe: x.umowy_testowe!.filter((w) => !w.includes(ID(5))) });
    expect(doszlo(bez(przed), bez(po))).toEqual({ wersje_list: 1, umowy_testowe: 1, dziennik: 4 });

    await uruchom(uzupelnienie);
    expect(await stan()).toEqual(po);
    await opublikuj('umowa_klubowa');
    const poPublikacji = await stan();
    await uruchom(uzupelnienie);
    expect(await stan()).toEqual(poPublikacji);
  });

  it('bez fraz i zastąpionych punktów nie tworzy wersji', async () => {
    const plik = zmieniony(uzupelnienie, (p) => (p.uzupelnij = {}));
    const przed = await stan();
    expect(await uruchom(plik)).toContain('plik zmienia tylko dokumenty testowe');
    expect(doszlo(przed, await stan())).toEqual({ umowy_testowe: 1, dziennik: 1 });
  });

  it('istniejący szkic daje odmowę z wyjaśnieniem i zostaje bez zmian, także przy pełnej treści', async () => {
    await uruchom(uzupelnienie);
    const przed = await stan();
    const inne = zmieniony(uzupelnienie, (p) => (p.uzupelnij.rozpoznanie.tytul = ['inny tytuł']));
    const pelnaTresc = zmieniony(pelny, (p) => (p.lista = { id: 'umowa_klubowa', nazwa: 'Umowa klubowa' }));
    const same = zmieniony(uzupelnienie, (p) => (p.uzupelnij = {}));
    for (const plik of [inne, pelnaTresc, same]) {
      await expect(uruchom(plik)).rejects.toThrow('lista: szkic_istnieje. Ta lista ma już szkic, a polecenie go nie nadpisuje.');
    }
    expect(await stan()).toEqual(przed);
  });

  it.each<[string, (p: Plik) => void, string, string?]>([
    ['nieznana lista', (p) => (p.lista.id = 'nie_ma'), 'lista.id: nie_znaleziono'],
    ['nieznany dokument', (p) => (p.uzupelnij.oczekiwany_rodzaj[0].dokument = 'Nie ma'), 'oczekiwany_rodzaj[0].dokument: nie_znaleziono'],
    ['nieistniejący punkt', (p) => (p.uzupelnij.zastepuje = ['nie-ma']), 'uzupelnij.zastepuje[0]: zastapiony_punkt'],
    ['wpisany już inny rodzaj', () => {}, 'rodzaj: rodzaj_wpisany', "update redacta.umowy_testowe set oczekiwany_rodzaj = 'mozliwa' where lista_id = 'umowa_klubowa'"],
    ['brak obowiązującej wersji', () => {}, 'lista: brak_wersji', "update redacta.wersje_list set stan = 'wycofana' where lista_id = 'umowa_klubowa'"],
    ['wersja zaplanowana', () => {}, 'lista: zaplanowana_wersja', `insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
      select lista_id, '1.1', stan, tresc, now() + interval '9 days' from redacta.wersje_list where lista_id = 'umowa_klubowa'`],
  ])('odmawia i niczego nie zapisuje: %s', async (_, zmien, oczekiwany, przygotuj) => {
    if (przygotuj) await sql(przygotuj);
    const przed = await stan();
    await expect(uruchom(zmieniony(uzupelnienie, zmien))).rejects.toThrow(oczekiwany);
    expect(await stan()).toEqual(przed);
  });
});

describe('polecenie', () => {
  it('--sprawdz podaje te same liczby co zapis i niczego nie zapisuje', async () => {
    const przed = await stan();
    const liczby = 'regulacje: 1, przepisy: 2, dokumenty testowe: 1, oczekiwany rodzaj: 0';
    const wynik = await uruchom(pelny, '--sprawdz');
    expect(wynik).toContain('Nic nie zapisano.');
    expect(wynik).toContain('powstanie 1.0 nowej listy');
    expect(wynik).toContain(`Do dodania: ${liczby}`);
    await expect(uruchom(zmieniony(pelny, (p) => (p.tresc.zastepuje = ['nie-ma'])), '--sprawdz')).rejects.toThrow('zastapiony_punkt');
    expect(await stan()).toEqual(przed);
    expect(await uruchom(pelny)).toContain(`Dodane: ${liczby}`);
  });

  it('odmawia pliku z repo, także przez dowiązanie, i bazy spoza lokalnego adresu, zanim sięgnie do bazy', async () => {
    const bezBazy: WBazie = () => Promise.reject(new Error('połączenie z bazą'));
    const wRepo = path.join(REPO, 'package.json');
    const doRepo = path.join(katalog, 'do-repo.json');
    symlinkSync(wRepo, doRepo);
    const inneRepo = path.join(katalog, 'inne-repo');
    mkdirSync(path.join(inneRepo, '.git'), { recursive: true });
    const zRepo = path.join(inneRepo, 'lista.json');
    symlinkSync(zapisz(pelny), zRepo);
    for (const plik of [wRepo, doRepo, zRepo]) {
      await expect(dodaj(['--plik', plik], {}, bezBazy)).rejects.toThrow('Plik leży w repo git');
    }
    await expect(dodaj(['--plik', 'package.json'], { INIT_CWD: REPO }, bezBazy)).rejects.toThrow('Plik leży w repo git');
    const env = { SUPABASE_URL: 'https://projekt.supabase.example' };
    await expect(dodaj(['--plik', zapisz(pelny)], env, bezBazy)).rejects.toThrow('nie wskazuje lokalnej bazy');
    await expect(dodaj(['--plik', path.join(katalog, 'nie-ma.json')], {}, bezBazy)).rejects.toThrow('Nie ma pliku');
    await expect(dodaj([], {}, bezBazy)).rejects.toThrow('--plik ŚCIEŻKA');
  });

  it('pnpm dane:dodaj uruchamia to polecenie i kończy się błędem przy odmowie', () => {
    const { scripts } = JSON.parse(readFileSync(path.join(REPO, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    const [program, skrypt] = scripts['dane:dodaj']!.split(' ');
    expect(program).toBe('node');
    const w = spawnSync(process.execPath, [skrypt!, '--plik', 'package.json'], { cwd: REPO, encoding: 'utf8' });
    expect(w.status).toBe(1);
    expect(w.stderr).toContain('Plik leży w repo git');
  });
});

describe('W-19/K8: eksport i import', () => {
  it('odtwarza rodzaj listy, sygnały, frazy rozpoznania, zastąpione punkty i oczekiwany rodzaj', async () => {
    await uruchom(uzupelnienie);
    const dane = JSON.parse(JSON.stringify(await wBazie(eksportuj))) as Dane;
    expect(dane.listy.map((l) => l.rodzaj).sort()).toEqual(['ogolna', 'szczegolowa']);
    const tresci = dane.wersje_list.map((w) => w.tresc as Plik);
    expect(tresci.filter((t) => t.sygnaly)).toHaveLength(1);
    expect(tresci.filter((t) => t.rozpoznanie && t.zastepuje)).toHaveLength(1);
    expect(dane.umowy_testowe.map((u) => u.oczekiwany_rodzaj).filter(Boolean).sort()).toEqual(['brak', 'pewna']);

    await wyczysc();
    await wBazie((q) => importuj(q, dane));
    expect(await wBazie(eksportuj)).toEqual(dane);
    // Po odtworzeniu ponowne wczytanie tego samego pliku nadal niczego nie dodaje.
    const przed = await stan();
    await uruchom(uzupelnienie);
    expect(await stan()).toEqual(przed);
  });

  it('starszy plik bez nowych pól nadal się wczytuje, a zły rodzaj daje odmowę', async () => {
    const dane = await wBazie(eksportuj);
    const starszy = JSON.parse(JSON.stringify(dane)) as Dane;
    const bezPrzegladu = (w: Record<string, unknown>) => w.lista_id !== 'przeglad';
    starszy.wersje_list = starszy.wersje_list.filter(bezPrzegladu);
    starszy.umowy_testowe = starszy.umowy_testowe.filter(bezPrzegladu);
    starszy.listy = starszy.listy.filter((l) => l.id !== 'przeglad');
    for (const l of starszy.listy) delete l.rodzaj;
    for (const u of starszy.umowy_testowe) delete u.oczekiwany_rodzaj;
    await wyczysc();
    await expect(wBazie((q) => importuj(q, { ...starszy, listy: [{ ...starszy.listy[0], rodzaj: 'inny' }] }))).rejects.toThrow('rodzaj');
    await wBazie((q) => importuj(q, starszy));
    const po = await wBazie(eksportuj);
    expect(po.listy.map((l) => l.rodzaj)).toEqual(['szczegolowa']);
    expect(po.umowy_testowe.map((u) => u.oczekiwany_rodzaj)).toEqual([null]);
  });
});
