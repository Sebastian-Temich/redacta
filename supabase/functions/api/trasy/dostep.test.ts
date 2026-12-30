/** Włączenie demo i prośba o dostęp (W-22/K1, K2, K7) na prawdziwych migracjach. */
import { createHmac, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import listaPrzykladowa from '../../../../packages/silnik/dane/lista-przykladowa.json';
import {
  czyStanProsby, czyUprawnienia, KONTRAKT_DEMO, KONTRAKT_PROSBY, NAGLOWEK_URZADZENIA, SCIEZKA_UPRAWNIEN, SCIEZKI_DOSTEPU,
  SCIEZKI_KONTA, ZGODY_DEMO,
} from '../../../../packages/kontrakt/src/index.ts';
import { utworzApi } from '../app.ts';
import { CZAS_STARTU, JEDNOSTKA_A, utworzStanowisko, type Stanowisko } from '../testy/stanowisko.ts';

const KLUCZ = 'a1'.repeat(32);
const IMIE = 'Maria Przykładna';
const NAZWA = 'Gmina Wzorcowa';
const PROSBA = { organizacja: NAZWA, rodzaj: 'samorzad', nip: null };
const ZGODY = { zgody: ZGODY_DEMO };

type Osoba = { token?: string; urzadzenie?: string };
let s: Stanowisko;
let api: ReturnType<typeof utworzApi>;
const log: string[] = [];
const byly = { [SCIEZKI_DOSTEPU.demo]: new Set<string>(), [SCIEZKI_DOSTEPU.prosba]: new Set<string>() };

const wydaj = (lista: string) =>
  s.sql(
    `insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
     values ($1, '1.0', 'opublikowana', $2::text::jsonb, now() - interval '1 hour')`,
    [lista, JSON.stringify(listaPrzykladowa)],
  );

beforeAll(async () => {
  s = await utworzStanowisko();
  api = utworzApi({ ...s.zaleznosci, kluczHmac: KLUCZ });
  await s.sql("insert into redacta.listy (id, nazwa) values ('druga_lista', 'Druga lista'), ('bez_wersji', 'Bez wersji')");
  await wydaj('umowa_powierzenia');
  await wydaj('druga_lista');
}, CZAS_STARTU);
afterAll(() => s?.zamknij());
beforeEach(() => {
  vi.restoreAllMocks();
  log.length = 0;
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void log.push(a.map(String).join(' ')));
  }
});

async function zapytaj(metoda: string, sciezka: string, kto: Osoba, tresc?: unknown, cel = api) {
  const o = await cel.request(sciezka, {
    method: metoda,
    headers: {
      ...(kto.token ? { authorization: `Bearer ${kto.token}` } : {}),
      ...(kto.urzadzenie ? { [NAGLOWEK_URZADZENIA]: kto.urzadzenie } : {}),
      ...(tresc === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(tresc === undefined ? {} : { body: JSON.stringify(tresc) }),
  });
  const tekst = await o.text();
  const dane = (tekst ? JSON.parse(tekst) : null) as Record<string, unknown>;
  if (sciezka in byly) byly[sciezka as keyof typeof byly].add(o.status === 200 ? '200' : `${o.status} ${String(dane.kod)}`);
  return { status: o.status, dane };
}
const demo = (kto: Osoba, tresc: unknown = ZGODY) => zapytaj('POST', SCIEZKI_DOSTEPU.demo, kto, tresc);
const popros = (kto: Osoba, zmiana: object = {}) => zapytaj('POST', SCIEZKI_DOSTEPU.prosba, kto, { ...PROSBA, ...zmiana });
const konto = async (kto: Osoba) => (await zapytaj('GET', SCIEZKI_KONTA.konto, kto)).dane;

/** Potwierdzony adres spoza list organizacji. */
async function bezDostepu() {
  const k = await s.zalogowany({ jednostka: null });
  await s.sql('insert into redacta.konta (user_id, imie_nazwisko) values ($1, $2)', [k.id, IMIE]);
  return k;
}
/** Zdarzenia z logu bez logowania, które przygotowuje konto do testu. */
const zdarzenia = () =>
  log
    .map((w) => JSON.parse(w) as { zdarzenie: string; powod?: string })
    .filter(({ zdarzenie }) => zdarzenie !== 'sesja.start')
    .map(({ zdarzenie, powod }) => (powod ? `${zdarzenie} ${powod}` : zdarzenie));

describe('demo osoby (W-22/K2)', () => {
  it('trzy zgody dają 5 sprawdzeń, wszystkie opublikowane listy i dostęp w Wordzie bez działania ISKT', async () => {
    const k = await bezDostepu();
    const { status, dane } = await demo(k);
    expect(status).toBe(200);
    expect(czyUprawnienia(dane)).toBe(true);
    expect(dane).toMatchObject({ stan: 'probna', plan: 'demo', demo: { wykorzystane: 0, limit: 5 }, organizacja: null, wazna_do: null });
    expect(dane.listy).toEqual(['druga_lista', 'umowa_powierzenia']);
    expect(zdarzenia()).toEqual(['dostep.demo']);

    // Te same trasy, z których korzysta panel w Wordzie na potwierdzonym komputerze.
    expect(await zapytaj('GET', SCIEZKA_UPRAWNIEN, k)).toMatchObject({ status: 200, dane: { plan: 'demo', listy: dane.listy } });
    const listy = await zapytaj('GET', '/api/listy', k);
    expect(listy.status).toBe(200);
    expect(JSON.stringify(listy.dane)).toContain('druga_lista');
    expect(await konto(k)).toMatchObject({ imie_nazwisko: IMIE, wybor_dostepu: false, prosba: null, dostep: { plan: 'demo' } });

    const zgody = await s.sql('select zgoda, wersja, wyrazono is not null as czas from redacta.zgody_demo where user_id = $1 order by zgoda', [k.id]);
    expect(zgody).toEqual([...ZGODY_DEMO].sort().map((zgoda) => ({ zgoda, wersja: 'robocza-2', czas: true })));
  });

  it('podwójne kliknięcie daje jedno demo, a wykorzystane sprawdzenia zostają', async () => {
    const k = await bezDostepu();
    const wyniki = await Promise.all([demo(k), demo(k)]);
    expect(wyniki.map((w) => w.status)).toEqual([200, 200]);
    await s.sql(
      `insert into redacta.uzycia_demo (organizacja_id, sprawdzenie_id)
       select organizacja_id, gen_random_uuid() from redacta.osoby where user_id = $1`, [k.id],
    );
    expect((await demo(k)).dane.demo).toEqual({ wykorzystane: 1, limit: 5 });
    expect(await s.sql('select id from redacta.osoby where user_id = $1', [k.id])).toHaveLength(1);
  });

  it('bez kompletu zgód i z dodatkowymi polami nic nie powstaje', async () => {
    const k = await bezDostepu();
    for (const zgody of [[], ZGODY_DEMO.slice(0, 2), ZGODY_DEMO.slice(1)]) {
      expect(await demo(k, { zgody })).toEqual({ status: 422, dane: { kod: 'zgody' } });
    }
    for (const tresc of [{}, [], { ...ZGODY, limit: 50 }, { zgody: ['inna'] }]) {
      expect(await demo(k, tresc)).toEqual({ status: 422, dane: { kod: 'niepoprawne_dane' } });
    }
    expect((await konto(k)).dostep).toMatchObject({ stan: 'czeka' });
    expect(zdarzenia(), 'błąd w danych bez wpisu').toEqual([]);
  });

  it('po usunięciu konta ten sam adres nie dostaje nowego demo, a w bazie jest tylko HMAC adresu', async () => {
    const k = await bezDostepu();
    expect((await demo(k)).status).toBe(200);
    expect((await zapytaj('DELETE', SCIEZKI_KONTA.konto, k)).status).toBe(204);
    const slad = createHmac('sha256', Buffer.from(KLUCZ, 'hex')).update(`demo:${k.email}`).digest('hex');
    expect(await s.sql('select user_id from redacta.slady_demo where adres_hmac = $1', [slad])).toEqual([{ user_id: null }]);

    const nowe = await bezDostepu();
    await s.sql('update auth.users set email = $2 where id = $1', [nowe.id, k.email]);
    log.length = 0;
    expect(await demo(nowe)).toEqual({ status: 409, dane: { kod: 'demo_wykorzystane' } });
    expect(zdarzenia()).toEqual(['dostep.odmowa demo_wykorzystane']);
    expect((await popros(nowe)).status, 'prośba nadal działa').toBe(200);
  });
});

describe('prośba o dostęp (W-22/K7)', () => {
  it('druga prośba zastępuje dane pierwszej, a osoba nie ma dostępu do list i wzorów', async () => {
    const k = await bezDostepu();
    expect(await konto(k)).toMatchObject({ wybor_dostepu: true, prosba: null, dostep: { stan: 'czeka' } });
    const pierwsza = await popros(k);
    expect(pierwsza).toMatchObject({ status: 200, dane: { ...PROSBA, stan: 'czeka' } });
    const druga = await popros(k, { organizacja: '\t Firma Wzorcowa \n', rodzaj: 'firma', nip: '123-456 32-18' });
    expect(czyStanProsby(druga.dane)).toBe(true);
    const oczekiwana = { organizacja: 'Firma Wzorcowa', rodzaj: 'firma', nip: '1234563218', stan: 'czeka', zlozono: pierwsza.dane.zlozono };
    expect(druga).toEqual({ status: 200, dane: oczekiwana });
    expect(zdarzenia()).toEqual(['dostep.prosba', 'dostep.prosba']);

    expect(await s.sql('select organizacja from redacta.prosby_o_dostep where user_id = $1', [k.id])).toEqual([{ organizacja: 'Firma Wzorcowa' }]);
    expect(await konto(k)).toMatchObject({ wybor_dostepu: true, prosba: oczekiwana, dostep: { stan: 'czeka', listy: [] } });
    for (const sciezka of ['/api/listy', '/api/wzory/1', '/api/sprawdzenia']) {
      expect((await zapytaj('GET', sciezka, k)).status, sciezka).toBeGreaterThanOrEqual(400);
    }
  });

  it.each([
    [{ organizacja: '' }, 'organizacja'],
    [{ organizacja: ' x ' }, 'organizacja'],
    [{ organizacja: 'x'.repeat(201) }, 'organizacja'],
    [{ rodzaj: '' }, 'rodzaj'],
    [{ rodzaj: 'osoba' }, 'rodzaj'],
    [{ nip: '123' }, 'nip'],
    [{ nip: '1234563219' }, 'nip'],
    [{ nip: 1234563218 }, 'niepoprawne_dane'],
    [{ konto: randomUUID() }, 'niepoprawne_dane'],
  ])('%j daje 422 %s i nic nie zapisuje', async (zmiana, kod) => {
    const k = await bezDostepu();
    expect(await popros(k, zmiana)).toEqual({ status: 422, dane: { kod } });
    expect((await konto(k)).prosba).toBeNull();
    expect(zdarzenia()).toEqual([]);
  });

  it('R8: prośba zostaje po włączeniu demo, a osoba z demo może poprosić o dostęp', async () => {
    const k = await bezDostepu();
    await popros(k);
    await demo(k);
    expect(await konto(k)).toMatchObject({ prosba: { stan: 'czeka', organizacja: NAZWA }, dostep: { plan: 'demo' } });
    expect((await popros(k, { organizacja: 'Inna Gmina' })).status).toBe(200);
    expect(await konto(k)).toMatchObject({ prosba: { organizacja: 'Inna Gmina' }, dostep: { plan: 'demo' } });
  });

  it('każdy widzi tylko swoją prośbę', async () => {
    const [ja, inna] = [await bezDostepu(), await bezDostepu()];
    await popros(ja);
    const cudze = await konto(inna);
    expect(cudze.prosba).toBeNull();
    for (const t of [NAZWA, ja.email, ja.id]) expect(JSON.stringify(cudze)).not.toContain(t);
  });
});

describe('odmowy', () => {
  it('W-22/K1: osoba z listy organizacji ma od razu dostęp, a demo i prośba dają 409', async () => {
    const k = await s.zalogowany({ jednostka: JEDNOSTKA_A });
    expect(await konto(k)).toMatchObject({ wybor_dostepu: false, prosba: null, dostep: { stan: 'aktywna' } });
    log.length = 0;
    for (const o of [await demo(k), await popros(k)]) expect(o).toEqual({ status: 409, dane: { kod: 'dostep_organizacji' } });
    expect(zdarzenia()).toEqual(['dostep.odmowa dostep_organizacji', 'dostep.odmowa dostep_organizacji']);
    await s.sql("update redacta.osoby set stan = 'cofnieta' where user_id = $1", [k.id]);
    expect(await konto(k)).toMatchObject({ wybor_dostepu: false, dostep: { stan: 'cofniety' } });
    expect((await demo(k)).status, 'cofnięty dostęp nie daje demo').toBe(409);
  });

  it('bez sesji, ze starą sesją, bez potwierdzonego adresu i bez imienia', async () => {
    const [k, stara, bezImienia] = [await bezDostepu(), await bezDostepu(), await s.zalogowany({ jednostka: null })];
    await s.sql("update auth.sessions set created_at = now() - interval '31 days' where user_id = $1", [stara.id]);
    await s.sql('update auth.users set email_confirmed_at = null where id = $1', [k.id]);
    for (const wyslij of [demo, popros]) {
      expect(await wyslij({})).toEqual({ status: 401, dane: { kod: 'brak_sesji' } });
      expect(await wyslij(stara)).toEqual({ status: 401, dane: { kod: 'sesja_wygasla' } });
      expect(await wyslij(k)).toEqual({ status: 403, dane: { kod: 'brak_dostepu' } });
    }
    expect(await demo(bezImienia)).toEqual({ status: 422, dane: { kod: 'imie_nazwisko' } });
  });

  it('awaria i brak klucza HMAC dają 5xx i log dostep.blad, a demo się nie włącza', async () => {
    const k = await bezDostepu();
    const bezKlucza = await zapytaj('POST', SCIEZKI_DOSTEPU.demo, k, ZGODY, utworzApi(s.zaleznosci));
    expect(bezKlucza).toMatchObject({ status: 500, dane: { kod: 'blad_serwera' } });
    expect(zdarzenia()).toEqual(['blad_serwera', 'dostep.blad']);
    expect((await konto(k)).dostep).toMatchObject({ stan: 'czeka' });

    s.awaria.limit = true;
    for (const o of [await demo(k), await popros(k)]) expect(o).toEqual({ status: 503, dane: { kod: 'auth_niedostepne' } });
    s.awaria.limit = false;
    const baza = vi.spyOn(s.zaleznosci.baza, 'jakoOsoba').mockRejectedValue(new Error('awaria'));
    expect((await popros(k)).dane.kod).toBe('blad_serwera');
    baza.mockRestore();
  });
});

it('logi i odpowiedzi nie mają danych osobowych poza własnym kontem', async () => {
  const k = await bezDostepu();
  const odpowiedzi = [await demo(k, { zgody: [] }), await popros(k, { nip: '1234563218' }), await demo(k)];
  await popros(await s.zalogowany());
  const slad = createHmac('sha256', Buffer.from(KLUCZ, 'hex')).update(`demo:${k.email}`).digest('hex');
  for (const t of [k.email, IMIE, k.token, slad, KLUCZ]) {
    expect(log.join('\n')).not.toContain(t);
    expect(JSON.stringify(odpowiedzi)).not.toContain(t);
  }
  for (const t of [NAZWA, '1234563218']) expect(log.join('\n')).not.toContain(t);
  expect(zdarzenia()).toEqual(['dostep.prosba', 'dostep.demo', 'dostep.odmowa dostep_organizacji']);
});

// Ostatni: korzysta z odpowiedzi zebranych przez wszystkie testy pliku.
it.each([[SCIEZKI_DOSTEPU.demo, KONTRAKT_DEMO], [SCIEZKI_DOSTEPU.prosba, KONTRAKT_PROSBY]] as const)(
  '%s: każdy sukces i każdy kod odmowy z kontraktu ma test',
  (sciezka, kontrakt) => {
    const kody = Object.entries(kontrakt.bledy).flatMap(([status, k]) => k.map((kod: string) => `${status} ${kod}`));
    expect([...byly[sciezka]].sort()).toEqual(['200', ...kody].sort());
  },
);
