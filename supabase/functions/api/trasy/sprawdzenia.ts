import { Hono } from 'hono';
import {
  czyNoweSprawdzenieWersji2, czyStartSprawdzenia, czyZapisDecyzji, type KluczSkrotu, type SprawdzenieZHistoriiWersji2,
  type WynikStartu, type WzorPunktu, type ZapisaneSprawdzenie,
} from '../../../../packages/kontrakt/src/index.ts';
import type { Zapytanie } from '../baza.ts';
import { BladApi } from '../bledy.ts';
import { pola, uuid } from '../dane.ts';
import { stanOsoby, wymagajLicencji } from '../dostep.ts';
import { zapiszLog } from '../log.ts';
import { wymagajSesji, wymagajUrzadzenia } from '../sesja.ts';
import type { Kontekst, Srodowisko, Zaleznosci } from '../srodowisko.ts';

/** Praca w bazie dla osoby z ważną licencją. Odmowa listy spoza licencji i wykorzystane demo też trafiają do logu. */
async function zLicencja<W>(z: Zaleznosci, c: Kontekst, praca: (q: Zapytanie) => Promise<W[]>): Promise<W> {
  try {
    const [w] = await z.baza.jakoOsoba(c.get('sesja').kto, async (q) => {
      wymagajLicencji(c, await stanOsoby(q));
      return praca(q);
    });
    if (!w) throw new Error('funkcja SQL nie zwróciła wiersza');
    return w;
  } catch (blad) {
    const kod = blad instanceof BladApi ? blad.tresc.kod : undefined;
    if (kod === 'lista_spoza_licencji') zapiszLog(c, 'dostep.odmowa', kod);
    if (kod === 'limit_demo') zapiszLog(c, 'sprawdzenie.limit_demo');
    throw blad;
  }
}

/** Statusy sprawdzeń osoby. Treść dokumentu, cytaty i nazwa pliku nie mają tu pola (ADR-006). */
export function trasySprawdzen(z: Zaleznosci) {
  const trasy = new Hono<Srodowisko>();
  trasy.use('*', wymagajSesji(z), wymagajUrzadzenia);

  /** Bez `wersja=2` dotychczasowy kształt i tylko listy szczegółowe (ADR-012). */
  trasy.get('/', async (c) => {
    const funkcja = c.req.query('wersja') === '2' ? 'sprawdzenia_moje_wersji_2' : 'sprawdzenia_moje';
    const w = await zLicencja(z, c, (q) =>
      q<{ sprawdzenia: SprawdzenieZHistoriiWersji2[] }>(`select redacta.${funkcja}() as sprawdzenia`),
    );
    return c.json(w.sprawdzenia);
  });

  trasy.get('/klucz', async (c) => {
    const { klucz } = await zLicencja(z, c, (q) => q<{ klucz: string | null }>('select redacta.klucz_skrotu() as klucz'));
    if (!klucz) throw new Error('organizacja bez klucza');
    return c.json({ klucz } satisfies KluczSkrotu);
  });

  /** Przed szukaniem fraz. W demo zużywa jedno sprawdzenie, a ponowienie z tym samym `id` już nie (W-22/K4). */
  trasy.post('/start', async (c) => {
    const dane = await pola(c);
    if (!czyStartSprawdzenia(dane)) throw new BladApi(422, 'niepoprawne_dane');
    const { wynik } = await zLicencja(z, c, (q) =>
      q<{ wynik: WynikStartu }>('select redacta.sprawdzenie_start($1, $2) as wynik', [dane.id, dane.lista]),
    );
    return c.json(wynik);
  });

  trasy.post('/', async (c) => {
    const dane = await pola(c);
    if (!czyNoweSprawdzenieWersji2(dane)) throw new BladApi(422, 'niepoprawne_dane');
    const { id, grupa, lista, wersja, zakres, skrot, wyniki } = dane;
    const parametry = [id, lista, wersja, zakres, skrot, JSON.stringify(wyniki)];
    const w = await zLicencja(z, c, (q) =>
      grupa
        ? q<{ kiedy: Date }>(
            'select redacta.sprawdzenie_zapisz_w_grupie($1, $7, $2, $3, $4, $5, $6::text::jsonb) as kiedy',
            [...parametry, grupa],
          )
        : q<{ kiedy: Date }>('select redacta.sprawdzenie_zapisz($1, $2, $3, $4, $5, $6::text::jsonb) as kiedy', parametry),
    );
    zapiszLog(c, 'sprawdzenie.zapis', wersja, lista);
    return c.json({ id, kiedy: w.kiedy.toISOString() } satisfies ZapisaneSprawdzenie);
  });

  trasy.put('/:id/decyzje/:punkt', async (c) => {
    const { punkt } = c.req.param();
    const id = c.req.param('id').toLowerCase();
    const dane = await pola(c);
    if (!czyZapisDecyzji(dane)) throw new BladApi(422, 'niepoprawne_dane');
    const { numer, decyzja, powod = null, skrot = null } = dane;
    const w = await zLicencja(z, c, (q) =>
      q<{ kiedy: Date }>('select redacta.decyzja_zapisz($1, $2, $3, $4, $5, $6) as kiedy', [
        uuid(id), punkt, numer, decyzja, powod, skrot,
      ]),
    );
    // Punkt istnieje w liście, więc do logu nie trafia dowolny tekst.
    zapiszLog(c, 'decyzja.zapis', decyzja ?? 'cofnieto', punkt);
    return c.json({ id, kiedy: w.kiedy.toISOString() } satisfies ZapisaneSprawdzenie);
  });

  return trasy;
}

/** Wzór zapisu wychodzi pojedynczo i tylko przy ważnej licencji (W-08 Z1, W-04/K2). */
export function trasyWzorow(z: Zaleznosci) {
  const trasy = new Hono<Srodowisko>();

  trasy.get('/:punkt', wymagajSesji(z), wymagajUrzadzenia, async (c) => {
    const punkt = c.req.param('punkt');
    const { lista, wersja } = c.req.query();
    // Zły identyfikator to ten sam wynik co nieznany, a do logu i bazy nie trafia dowolny tekst.
    const znane = [punkt, lista, wersja].every((w) => w !== undefined && /^[a-z0-9_.-]{1,64}$/.test(w));
    const { wzor } = await zLicencja(z, c, (q) => {
      if (!znane) throw new BladApi(404, 'nie_znaleziono');
      return q<WzorPunktu>('select redacta.wzor_punktu($1, $2, $3) as wzor', [lista, wersja, punkt]);
    });
    zapiszLog(c, 'wzor.pobrany', wersja, punkt);
    return c.json({ wzor } satisfies WzorPunktu);
  });

  return trasy;
}
