import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import type {
  DokumentTestu, ListaKontrolna, NowySzkic, Regulacja, TrescListy, UmowaTestowaNaLiscie, UmowaTestowaSzczegoly,
  WersjaListy, WynikiPunktow,
} from '../../../../packages/kontrakt/src/index.ts';
import {
  bledyTresciListy, bledyUmowyTestowej, LIMIT_ZNAKOW_DOKUMENTU,
} from '../../../../packages/kontrakt/src/index.ts';
import { akapityZTekstu, sprawdzDokument } from '../../_shared/silnik.js';
import type { Zapytanie } from '../baza.ts';
import { BladApi } from '../bledy.ts';
import { data, idZeSciezki, operacja, pola, tekst, uuid, wersja, type Pola } from '../dane.ts';
import { zapiszLog } from '../log.ts';
import { wymagajSesji } from '../sesja.ts';
import type { Kontekst, Srodowisko, Zaleznosci } from '../srodowisko.ts';

const ID_LISTY = /^[a-z][a-z0-9_]{1,59}$/;
const NUMER = /^\d{1,4}\.\d{1,4}$/;

function idListy(w: unknown): string {
  if (typeof w !== 'string' || !ID_LISTY.test(w)) throw new BladApi(404, 'nie_znaleziono');
  return w;
}

function wersjaZeSciezki(c: Kontekst): [string, string] {
  const numer = c.req.param('numer') ?? '';
  if (!NUMER.test(numer)) throw new BladApi(404, 'nie_znaleziono');
  return [idListy(c.req.param('id')), numer];
}

/** „Umowa powierzenia” → `umowa_powierzenia`. Identyfikator trafia do licencji i nie zmienia się z nazwą. */
function identyfikator(nazwa: string): string {
  const slowa = nazwa.toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/\p{M}/gu, '').match(/[a-z0-9]+/g) ?? [];
  const id = slowa.join('_');
  return (/^[a-z]/.test(id) ? id : `lista_${id}`).slice(0, 60);
}

/** Zapis w bazie nie przyjmuje znaku zerowego w żadnym polu JSON. */
const bezZnakuZerowego = (dane: unknown) => !JSON.stringify(dane).includes('\\u0000');

function stany(tekstUmowy: string, tresc: TrescListy): WynikiPunktow {
  return Object.fromEntries(sprawdzDokument(akapityZTekstu(tekstUmowy), tresc.punkty).map((w) => [w.id, w.stan]));
}

/**
 * Panel ISKT, przepisy i listy (W-06). Rolę i drugi składnik sprawdza tu API, a drugi raz każda funkcja SQL i RLS;
 * o tym, czy to ekspert, czy zatwierdzający, decyduje funkcja SQL. Warunki publikacji są tylko w bazie (ADR-004).
 */
export function trasyRedakcji(z: Zaleznosci) {
  const trasy = new Hono<Srodowisko>();
  const wBazie = <W>(c: Kontekst, praca: (q: Zapytanie) => Promise<W>) => z.baza.jakoOsoba(c.get('sesja').kto, praca);

  trasy.use(
    '*',
    wymagajSesji(z),
    createMiddleware<Srodowisko>(async (c, next) => {
      const { drugiSkladnik, role } = c.get('sesja');
      const powod = !drugiSkladnik
        ? 'brak_drugiego_skladnika'
        : !role.includes('ekspert') && !role.includes('zatwierdzajacy')
          ? 'brak_roli'
          : undefined;
      if (powod) {
        zapiszLog(c, 'lista.odmowa', powod);
        throw new BladApi(403, powod);
      }
      await next();
      if (!(c.error instanceof BladApi)) return;
      const { status, tresc } = c.error;
      if (status === 403) zapiszLog(c, 'lista.odmowa', tresc.kod);
      if (status !== 409) return;
      const zdarzenie =
        tresc.kod === 'wersja_niezmienna'
          ? 'lista.niezmienna'
          : c.req.path.endsWith('/publikacja')
            ? 'lista.publikacja_odmowa'
            : 'lista.konflikt';
      zapiszLog(c, zdarzenie, tresc.kod);
    }),
  );

  // Regulacje i przepisy -------------------------------------------------------------------------------

  trasy.get('/regulacje', async (c) => {
    const regulacje = await wBazie(c, (q) =>
      q<Regulacja>(
        `select r.id, r.nazwa, r.numer, r.zrodlo, r.wersja, coalesce((
           select jsonb_agg(jsonb_build_object(
             'id', p.id, 'oznaczenie', p.oznaczenie, 'tresc', p.tresc, 'od', p.od, 'do', p."do", 'wersja', p.wersja
           ) order by p.oznaczenie, p.od) from redacta.przepisy p where p.regulacja_id = r.id
         ), '[]') as przepisy
         from redacta.regulacje r order by lower(r.nazwa), r.id`,
      ),
    );
    return c.json(regulacje);
  });

  async function zapiszRegulacje(c: Kontekst, id: string | null) {
    const p = await pola(c);
    const parametry = [
      id, id && wersja(p), tekst(p, 'nazwa'), tekst(p, 'numer'), tekst(p, 'zrodlo'), id ? null : operacja(p),
    ];
    const [w] = await wBazie(c, (q) =>
      q<{ id: string }>('select redacta.regulacja_zapisz($1, $2, $3, $4, $5, $6) as id', parametry),
    );
    zapiszLog(c, 'lista.zmiana', 'regulacja', w!.id);
    return { id: w!.id };
  }
  trasy.post('/regulacje', async (c) => c.json(await zapiszRegulacje(c, null), 201));
  trasy.put('/regulacje/:id', async (c) => c.json(await zapiszRegulacje(c, idZeSciezki(c))));

  async function zapiszPrzepis(c: Kontekst, id: string | null, regulacja: string | null) {
    const p = await pola(c);
    const parametry = [
      id, id && wersja(p), regulacja, tekst(p, 'oznaczenie'), tekst(p, 'tresc', 20_000), data(p, 'od'), data(p, 'do'),
    ];
    const [w] = await wBazie(c, (q) =>
      q<{ id: string }>(
        'select redacta.przepis_zapisz($1, $2, $3, $4, $5, $6::text::date, $7::text::date) as id',
        parametry,
      ),
    );
    zapiszLog(c, 'lista.zmiana', 'przepis', w!.id);
    return { id: w!.id };
  }
  trasy.post('/regulacje/:id/przepisy', async (c) => c.json(await zapiszPrzepis(c, null, idZeSciezki(c)), 201));
  trasy.put('/przepisy/:id', async (c) => c.json(await zapiszPrzepis(c, idZeSciezki(c), null)));

  // Listy i szkice -------------------------------------------------------------------------------------

  trasy.get('/listy', async (c) => {
    const listy = await wBazie(c, (q) =>
      q<ListaKontrolna>(
        `select l.id, l.nazwa,
           (select numer from redacta.wersje_list where id = redacta.wersja_obowiazujaca(l.id)) as obowiazujaca,
           coalesce((
             select jsonb_agg(
               jsonb_build_object('numer', w.numer, 'stan', w.stan, 'obowiazuje_od', w.obowiazuje_od)
               order by string_to_array(w.numer, '.')::int[] desc
             ) from redacta.wersje_list w where w.lista_id = l.id
           ), '[]') as wersje
         from redacta.listy l order by lower(l.nazwa), l.id`,
      ),
    );
    return c.json(listy);
  });

  trasy.post('/listy', async (c) => {
    const nazwa = tekst(await pola(c), 'nazwa')?.trim() ?? '';
    if (nazwa.length < 2 || nazwa.length > 120) throw new BladApi(422, 'nazwa_listy');
    const lista = identyfikator(nazwa);
    const [w] = await wBazie(c, (q) => q<{ numer: string }>('select redacta.lista_dodaj($1, $2) as numer', [lista, nazwa]));
    zapiszLog(c, 'lista.zmiana', 'lista', lista);
    return c.json({ lista, numer: w!.numer } satisfies NowySzkic, 201);
  });

  trasy.post('/listy/:id/szkic', async (c) => {
    const lista = idListy(c.req.param('id'));
    const [w] = await wBazie(c, (q) => q<{ numer: string }>('select redacta.szkic_utworz($1) as numer', [lista]));
    zapiszLog(c, 'lista.zmiana', 'szkic', lista);
    return c.json({ lista, numer: w!.numer } satisfies NowySzkic, 201);
  });

  trasy.get('/listy/:id/wersje/:numer', async (c) => {
    const parametry = wersjaZeSciezki(c);
    const wynik = await wBazie(c, async (q): Promise<WersjaListy> => {
      const [w] = await q<Omit<WersjaListy, 'dokumenty'>>(
        `select jsonb_build_object('id', l.id, 'nazwa', l.nazwa) as lista, w.numer, w.stan, w.rewizja, w.powod,
           w.obowiazuje_od, w.tresc,
           case when p.id is not null then jsonb_build_object('numer', p.numer, 'tresc', p.tresc) end as poprzednia,
           (select numer from redacta.wersje_list where id = redacta.wersja_obowiazujaca(l.id)) as obowiazujaca,
           (select numer from redacta.wersje_list i
            where i.lista_id = l.id and i.id <> w.id and i.stan = 'opublikowana' and i.obowiazuje_od <= now()
            order by i.obowiazuje_od desc limit 1) as po_wycofaniu,
           w.autorzy = '{}' or auth.uid() = any (w.autorzy) as wlasny,
           (select wlasne_szkice from redacta.ustawienia) as wlasne_szkice,
           redacta.ocena_testow(w.id) as ocena
         from redacta.wersje_list w join redacta.listy l on l.id = w.lista_id
         left join redacta.wersje_list p on p.id = w.poprzednia_id
         where w.lista_id = $1 and w.numer = $2`,
        parametry,
      );
      if (!w) throw new BladApi(404, 'nie_znaleziono');
      const dokumenty = await q<DokumentTestu>(
        `select u.id, u.nazwa, u.oczekiwane, t.wyniki, t.poprzednie
         from redacta.wersje_list w join redacta.umowy_testowe u on u.lista_id = w.lista_id
         left join redacta.wyniki_testow t on t.wersja_id = w.id and t.umowa_id = u.id
           and t.tresc_skrot = w.skrot and t.tekst_skrot = u.tekst_skrot
         where w.lista_id = $1 and w.numer = $2 order by lower(u.nazwa), u.id`,
        parametry,
      );
      return { ...w, dokumenty };
    });
    return c.json(wynik);
  });

  trasy.put('/listy/:id/wersje/:numer', async (c) => {
    const [lista, numer] = wersjaZeSciezki(c);
    const p = await pola(c);
    const rewizja = wersja(p, 'rewizja');
    const powod = tekst(p, 'powod');
    const [blad] = bledyTresciListy(p.tresc);
    if (blad) throw new BladApi(422, 'niepelny_punkt', { szczegoly: blad.pole });
    if (!bezZnakuZerowego(p.tresc)) throw new BladApi(422, 'niepoprawne_dane');
    const [w] = await wBazie(c, (q) =>
      q<{ rewizja: number }>('select redacta.szkic_zapisz($1, $2, $3, $4, $5::text::jsonb) as rewizja', [
        lista, numer, rewizja, powod, JSON.stringify(p.tresc),
      ]),
    );
    zapiszLog(c, 'lista.szkic', undefined, lista);
    return c.json({ rewizja: w!.rewizja });
  });

  // Testy: jeden dokument na zapytanie, więc przerwanie zostawia wyniki skończonych (ADR-004) ----------

  trasy.post('/listy/:id/wersje/:numer/testy', async (c) => {
    const [lista, numer] = wersjaZeSciezki(c);
    const umowa = uuid((await pola(c)).umowa);
    const [d] = await wBazie(c, (q) =>
      q<{ tresc: TrescListy; skrot: string; poprzednia: TrescListy | null; tekst: string; tekst_skrot: string }>(
        `select w.tresc, w.skrot, p.tresc as poprzednia, u.tekst, u.tekst_skrot
         from redacta.wersje_list w join redacta.umowy_testowe u on u.lista_id = w.lista_id
         left join redacta.wersje_list p on p.id = w.poprzednia_id
         where w.lista_id = $1 and w.numer = $2 and u.id = $3`,
        [lista, numer, umowa],
      ),
    );
    if (!d) throw new BladApi(404, 'nie_znaleziono');
    const wyniki = stany(d.tekst, d.tresc);
    const poprzednie = d.poprzednia && stany(d.tekst, d.poprzednia);
    await wBazie(c, (q) =>
      q('select redacta.test_zapisz($1, $2, $3, $4, $5, $6::text::jsonb, $7::text::jsonb)', [
        lista, numer, umowa, d.skrot, d.tekst_skrot, JSON.stringify(wyniki), poprzednie && JSON.stringify(poprzednie),
      ]),
    );
    zapiszLog(c, 'lista.test', undefined, umowa);
    return c.json({ wyniki });
  });

  // Publikacja -----------------------------------------------------------------------------------------

  trasy.post('/listy/:id/wersje/:numer/publikacja', async (c) => {
    const [lista, numer] = wersjaZeSciezki(c);
    const p = await pola(c);
    const parametry = [lista, numer, wersja(p, 'rewizja'), data(p, 'od'), tekst(p, 'uzasadnienie')];
    const [w] = await wBazie(c, (q) =>
      q<{ obowiazuje_od: string }>(
        'select redacta.wersja_opublikuj($1, $2, $3, $4::text::date, $5) as obowiazuje_od',
        parametry,
      ),
    );
    zapiszLog(c, 'lista.publikacja', numer, lista);
    return c.json({ obowiazuje_od: w!.obowiazuje_od });
  });

  trasy.post('/listy/:id/wersje/:numer/wycofanie', async (c) => {
    const [lista, numer] = wersjaZeSciezki(c);
    await wBazie(c, (q) => q('select redacta.wersja_wycofaj($1, $2)', [lista, numer]));
    zapiszLog(c, 'lista.wycofanie', numer, lista);
    return c.json({ numer });
  });

  // Umowy testowe --------------------------------------------------------------------------------------

  trasy.get('/umowy-testowe', async (c) => {
    const umowy = await wBazie(c, (q) =>
      q<UmowaTestowaNaLiscie>(
        `select id, lista_id as lista, nazwa, (select count(*)::int from jsonb_object_keys(oczekiwane)) as punkty
         from redacta.umowy_testowe order by lista_id, lower(nazwa), id`,
      ),
    );
    return c.json(umowy);
  });

  trasy.get('/umowy-testowe/:id', async (c) => {
    const id = idZeSciezki(c);
    const [u] = await wBazie(c, (q) =>
      q<UmowaTestowaSzczegoly>(
        `select id, lista_id as lista, nazwa, fikcyjna, tekst, oczekiwane, rewizja from redacta.umowy_testowe where id = $1`,
        [id],
      ),
    );
    if (!u) throw new BladApi(404, 'nie_znaleziono');
    return c.json(u);
  });

  const KODY_UMOWY: Record<string, string> = { fikcyjna: 'fikcyjna', nazwa: 'nazwa_umowy', tekst: 'tekst_umowy' };

  async function zapiszUmowe(c: Kontekst, id: string | null) {
    const p: Pola = await pola(c);
    const umowa = { nazwa: p.nazwa, fikcyjna: p.fikcyjna, tekst: p.tekst, oczekiwane: p.oczekiwane };
    const [blad] = bledyUmowyTestowej(umowa);
    if (blad) throw new BladApi(422, KODY_UMOWY[blad.pole] ?? 'oczekiwane');
    if (!bezZnakuZerowego(umowa)) throw new BladApi(422, 'niepoprawne_dane');
    const parametry = [
      id, id && wersja(p, 'rewizja'), id ? null : idListy(p.lista), umowa.nazwa, true,
      tekst(p, 'tekst', LIMIT_ZNAKOW_DOKUMENTU), JSON.stringify(umowa.oczekiwane), id ? null : operacja(p),
    ];
    const [w] = await wBazie(c, (q) =>
      q<{ id: string }>('select redacta.umowa_testowa_zapisz($1, $2, $3, $4, $5, $6, $7::text::jsonb, $8) as id', parametry),
    );
    zapiszLog(c, 'lista.zmiana', 'umowa_testowa', w!.id);
    return { id: w!.id };
  }
  trasy.post('/umowy-testowe', async (c) => c.json(await zapiszUmowe(c, null), 201));
  trasy.put('/umowy-testowe/:id', async (c) => c.json(await zapiszUmowe(c, idZeSciezki(c))));

  return trasy;
}
