import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import listaPrzykladowa from '../../../../packages/silnik/dane/lista-przykladowa.json';
import {
  czyHistoria, czyKluczSkrotu, czyWynikStartu, czyWzorPunktu, czyZapisane, KONTRAKT_DECYZJI, KONTRAKT_HISTORII,
  KONTRAKT_KLUCZA, KONTRAKT_STARTU, KONTRAKT_WZORU, KONTRAKT_ZAPISU, SCIEZKA_KLUCZA, SCIEZKA_SPRAWDZEN, SCIEZKA_STARTU,
  sciezkaDecyzji, sciezkaWzoru, SCIEZKI_DOSTEPU, ZGODY_DEMO, type NoweSprawdzenie, type SprawdzenieZHistorii, type TrescListy,
  type ZapisDecyzji,
} from '../../../../packages/kontrakt/src/index.ts';
import { utworzApi } from '../app.ts';
import {
  CZAS_STARTU, JEDNOSTKA_A, JEDNOSTKA_B, ORGANIZACJA_A, ORGANIZACJA_B, utworzStanowisko, type Stanowisko,
} from '../testy/stanowisko.ts';

type Osoba = { id?: string; token?: string; urzadzenie?: string };
const LISTA = 'umowa_powierzenia';
const JEDNOSTKA_A2 = '00000000-0000-4000-8000-000000000012';
const TRESC = listaPrzykladowa as TrescListy;
const wzorPunktu = (id: string) => TRESC.punkty.find((p) => p.id === id)!.wzor!;
const wyniki = Object.fromEntries(TRESC.punkty.map((p) => [p.id, p.id === 'audyt' ? 'brak' : 'jest'])) as NoweSprawdzenie['wyniki'];

/** Trasy tego pliku: kontrakt, sprawdzenie kształtu i odpowiedzi, które wystąpiły („status kod”). */
const TRASY = {
  start: { kontrakt: KONTRAKT_STARTU, ksztalt: czyWynikStartu as (d: unknown) => boolean, byly: new Set<string>() },
  zapis: { kontrakt: KONTRAKT_ZAPISU, ksztalt: czyZapisane as (d: unknown) => boolean, byly: new Set<string>() },
  historia: { kontrakt: KONTRAKT_HISTORII, ksztalt: czyHistoria as (d: unknown) => boolean, byly: new Set<string>() },
  decyzja: { kontrakt: KONTRAKT_DECYZJI, ksztalt: czyZapisane as (d: unknown) => boolean, byly: new Set<string>() },
  klucz: { kontrakt: KONTRAKT_KLUCZA, ksztalt: czyKluczSkrotu as (d: unknown) => boolean, byly: new Set<string>() },
  wzor: { kontrakt: KONTRAKT_WZORU, ksztalt: czyWzorPunktu as (d: unknown) => boolean, byly: new Set<string>() },
};
type Trasa = keyof typeof TRASY;
const log: string[] = [];
let s: Stanowisko;

beforeAll(async () => {
  s = await utworzStanowisko();
}, CZAS_STARTU);
afterAll(() => s?.zamknij());
beforeEach(async () => {
  log.length = 0;
  for (const m of ['log', 'error'] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void log.push(a.map(String).join(' ')));
  }
  // Razem z wynikami i decyzjami; kasowanie po wierszu trwałoby po teście planów kilkanaście sekund.
  await s.sql('truncate redacta.sprawdzenia cascade');
  await s.sql("set session_replication_role = 'replica'");
  await s.sql('delete from redacta.wersje_list');
  await s.sql("set session_replication_role = 'origin'");
  await s.sql(
    `update redacta.licencje set wazna_od = current_date - 30, wazna_do = current_date + 335, listy = array['${LISTA}']
     where organizacja_id = $1`,
    [ORGANIZACJA_A],
  );
  await wydaj('1.0', -5);
});

const wydaj = (numer: string, godziny: number, tresc: TrescListy = TRESC, stan = 'opublikowana') =>
  s.sql(
    `insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
     values ($1, $2, $3, $4::text::jsonb, case when $3 = 'szkic' then null else now() + make_interval(hours => $5) end)`,
    [LISTA, numer, stan, JSON.stringify(tresc), godziny],
  );
const nowe = (zmiany: Partial<NoweSprawdzenie> = {}): NoweSprawdzenie => ({
  id: randomUUID(), lista: LISTA, wersja: '1.0', zakres: 'dokument', skrot: 'a'.repeat(64), wyniki, ...zmiany,
});

async function wyslij(trasa: Trasa, metoda: string, sciezka: string, kto: Osoba, tresc?: unknown) {
  const { kontrakt, ksztalt, byly } = TRASY[trasa];
  const o = await s.wyslij(metoda, sciezka, {
    ...(kto.token ? { token: kto.token } : {}),
    ...(kto.urzadzenie ? { urzadzenie: kto.urzadzenie } : {}),
    ...(tresc === undefined ? {} : { tresc }),
  });
  const dane = (await o.json()) as { kod: string; powod?: string };
  if (o.status === 200) {
    expect(ksztalt(dane), JSON.stringify(dane)).toBe(true);
    byly.add('200');
  } else {
    expect((kontrakt.bledy as Record<number, readonly string[]>)[o.status]).toContain(dane.kod);
    byly.add(`${o.status} ${dane.kod}`);
  }
  return { status: o.status, dane: dane as unknown, ...(o.status === 200 ? {} : { kod: dane.kod, powod: dane.powod }) };
}
const zacznij = (kto: Osoba, id: string = randomUUID(), lista = LISTA) =>
  wyslij('start', 'POST', SCIEZKA_STARTU, kto, { id, lista });
const zapisz = (kto: Osoba, tresc: unknown = nowe()) =>wyslij('zapis', 'POST', SCIEZKA_SPRAWDZEN, kto, tresc);
const historia = (kto: Osoba) => wyslij('historia', 'GET', SCIEZKA_SPRAWDZEN, kto);
const klucz = (kto: Osoba) => wyslij('klucz', 'GET', SCIEZKA_KLUCZA, kto);
const wzor = (kto: Osoba, punkt = 'audyt', wersja = '1.0', lista = LISTA) =>
  wyslij('wzor', 'GET', sciezkaWzoru(punkt, lista, wersja), kto);
const zdecyduj = (kto: Osoba, id: string, punkt: string, tresc: unknown) =>
  wyslij('decyzja', 'PUT', sciezkaDecyzji(id, punkt), kto, tresc);
/** Sprawdzenie zapisane w bazie: krytyczne „przedmiot” i istotne „naruszenia” są w umowie, a istotnego „audyt” brakuje. */
async function zeSprawdzeniem(kto: Osoba, zmiany: Partial<NoweSprawdzenie> = {}) {
  const dane = nowe(zmiany);
  expect((await zapisz(kto, dane)).status).toBe(200);
  return {
    id: dane.id,
    zdecyduj: (punkt: string, tresc: unknown, jako = kto) => zdecyduj(jako, dane.id, punkt, tresc),
    decyzje: async () => ((await historia(kto)).dane as SprawdzenieZHistorii[]).find((h) => h.id === dane.id)!.decyzje,
  };
}
/** Osoba bez organizacji z demem włączonym tą samą trasą, której używa serwis. */
async function zDemo() {
  const k = await s.zalogowany({ jednostka: null });
  await s.sql("insert into redacta.konta (user_id, imie_nazwisko) values ($1, 'Maria Przykładna')", [k.id]);
  const o = await utworzApi({ ...s.zaleznosci, kluczHmac: 'a1'.repeat(32) }).request(SCIEZKI_DOSTEPU.demo, {
    method: 'POST',
    headers: { authorization: `Bearer ${k.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ zgody: ZGODY_DEMO }),
  });
  expect(o.status).toBe(200);
  log.length = 0;
  return k;
}
const demo = (wykorzystane: number) => ({ status: 200, dane: { demo: { wykorzystane, limit: 5 } } });
const LIMIT = { status: 403, dane: { kod: 'limit_demo' } };

const wszystkie = [
  (k: Osoba) => zacznij(k), zapisz, historia, klucz, (k: Osoba) => wzor(k),
  (k: Osoba) => zdecyduj(k, randomUUID(), 'audyt', { numer: 1, decyzja: 'wstawiono' }),
];
/** Dzień po terminie: 1 oznacza licencję, która skończyła się wczoraj. */
const poTerminie = (dni: number) =>
  s.sql(
    `update redacta.licencje set wazna_od = current_date - 100,
       wazna_do = (now() at time zone 'Europe/Warsaw')::date - $2::int where organizacja_id = $1`,
    [ORGANIZACJA_A, dni],
  );
const ileSprawdzen = async () => (await s.sql<{ ile: number }>('select count(*)::int as ile from redacta.sprawdzenia'))[0]!.ile;

it('W-04/K1: dzień i 14 dni po terminie osoba dostaje wzór, a 15 dni po terminie odmowę bez wzoru', async () => {
  const k = await s.zalogowany();
  for (const dni of [1, 14]) {
    await poTerminie(dni);
    expect(await wzor(k)).toMatchObject({ status: 200, dane: { wzor: wzorPunktu('audyt') } });
  }
  expect(log.join()).toContain('"zdarzenie":"wzor.pobrany"');
  expect(log.join()).toContain('"obiekt":"audyt"');
  await poTerminie(15);
  log.length = 0;
  expect(await wzor(k)).toMatchObject({ status: 403, dane: { kod: 'licencja_wygasla' } });
  expect(log.join()).toMatch(/"zdarzenie":"dostep.odmowa".*"powod":"wygasla"/);
});

it('W-04/K2, K7, R5: bez ważnej licencji żadna trasa nie oddaje danych, także z pominięciem panelu', async () => {
  const k = await s.zalogowany();
  await zapisz(k);
  await poTerminie(15);
  for (const trasa of wszystkie) expect(await trasa(k)).toMatchObject({ status: 403, kod: 'licencja_wygasla' });

  await poTerminie(1);
  await s.sql("insert into redacta.blokady (organizacja_id, powod) values ($1, 'powód tylko dla ISKT')", [ORGANIZACJA_A]);
  for (const trasa of wszystkie) expect(await trasa(k)).toMatchObject({ status: 403, kod: 'brak_dostepu', powod: 'zablokowana' });
  await s.sql('delete from redacta.blokady');

  await s.sql("update redacta.osoby set stan = 'cofnieta' where user_id = $1", [k.id]);
  for (const trasa of wszystkie) expect(await trasa(k)).toMatchObject({ status: 403, kod: 'brak_dostepu', powod: 'cofniety' });

  const obcy = await s.zalogowany({ jednostka: null });
  for (const trasa of wszystkie) expect((await trasa(obcy)).dane).toEqual({ kod: 'brak_dostepu' });
});

it('W-04/K2: same funkcje SQL też nie oddają wzoru, klucza ani historii po wygaśnięciu', async () => {
  const k = await s.zalogowany();
  await zapisz(k);
  await poTerminie(15);
  const { session_id } = JSON.parse(Buffer.from(k.token.split('.')[1]!, 'base64url').toString()) as { session_id: string };
  const sql = (tresc: string) => s.baza.jakoOsoba({ sub: k.id, session_id, aal: 'aal1' }, (q) => q(tresc));
  await expect(sql(`select redacta.wzor_punktu('${LISTA}', '1.0', 'audyt')`)).rejects.toThrow('licencja_wygasla');
  await expect(
    sql(`select redacta.sprawdzenie_zapisz(gen_random_uuid(), '${LISTA}', '1.0', 'dokument', repeat('a', 64), '{"audyt":"brak"}')`),
  ).rejects.toThrow('licencja_wygasla');
  expect(await sql('select redacta.klucz_skrotu() as k, redacta.sprawdzenia_moje() as h')).toEqual([{ k: null, h: [] }]);
});

it('W-08: punkt bez wzoru daje null, a nieznany punkt, wersja, szkic i wersja zaplanowana 404', async () => {
  const k = await s.zalogowany();
  await wydaj('1.1', 24);
  await wydaj('1.2', 0, TRESC, 'szkic');
  expect((await wzor(k, 'forma')).dane).toEqual({ wzor: null });
  for (const [punkt, wersja] of [['nie-ma', '1.0'], ['audyt', '9.9'], ['audyt', '1.1'], ['audyt', '1.2'], ['Zdanie z umowy', '1.0']]) {
    expect(await wzor(k, punkt, wersja)).toMatchObject({ status: 404, kod: 'nie_znaleziono' });
  }
  expect(log.join()).not.toContain('Zdanie z umowy');
});

it('W-08: po korekcie listy punkt jest wyłączony, a pozostałe punkty starszej wersji nadal mają wzór', async () => {
  const k = await s.zalogowany();
  await wydaj('1.1', -1, { ...TRESC, punkty: TRESC.punkty.filter((p) => p.id !== 'audyt') });
  expect(await wzor(k, 'audyt')).toMatchObject({ status: 409, kod: 'punkt_wylaczony' });
  expect(await wzor(k, 'naruszenia')).toMatchObject({ status: 200, dane: { wzor: wzorPunktu('naruszenia') } });
  await s.sql("update redacta.wersje_list set stan = 'wycofana' where numer = '1.0'");
  expect(await wzor(k, 'naruszenia')).toMatchObject({ status: 409, kod: 'punkt_wylaczony' });
});

it('lista spoza licencji daje odmowę dla wzoru i zapisu', async () => {
  const k = await s.zalogowany();
  await s.sql("insert into redacta.listy (id, nazwa) values ('lista_obca', 'Lista obca') on conflict do nothing");
  expect(await wzor(k, 'audyt', '1.0', 'lista_obca')).toMatchObject({ status: 403, kod: 'lista_spoza_licencji' });
  expect(await zapisz(k, nowe({ lista: 'lista_obca' }))).toMatchObject({ status: 403, kod: 'lista_spoza_licencji' });
  expect(log.join()).toContain('"powod":"lista_spoza_licencji"');
});

it('W-22/K4: ponowiony start i zapis z tym samym id liczą się raz, także równocześnie', async () => {
  const k = await zDemo();
  const dane = nowe();
  expect(await Promise.all([zacznij(k, dane.id), zacznij(k, dane.id)])).toEqual([demo(1), demo(1)]);
  expect(await zacznij(k, dane.id)).toEqual(demo(1));
  expect((await zapisz(k, dane)).status).toBe(200);
  expect((await zapisz(k, dane)).status).toBe(200);
  expect(await zacznij(k)).toEqual(demo(2));
});

it('W-22/K3, K5: szóste sprawdzenie dostaje limit_demo i log, a piąte da się dokończyć: zapis, decyzja, wzór', async () => {
  const k = await zDemo();
  for (const n of [1, 2, 3, 4]) expect(await zacznij(k)).toEqual(demo(n));
  // Dwa równoczesne starty przy jednym wolnym.
  const id = [randomUUID(), randomUUID()];
  const dwa = await Promise.all(id.map((i) => zacznij(k, i)));
  expect(dwa.map((o) => o.status).sort()).toEqual([200, 403]);
  const piate = id[dwa.findIndex((o) => o.status === 200)]!;
  expect(dwa.find((o) => o.status === 403)).toMatchObject(LIMIT);

  log.length = 0;
  expect(await zacznij(k)).toMatchObject(LIMIT);
  expect(log.join()).toMatch(/"zdarzenie":"sprawdzenie.limit_demo"/);
  log.length = 0;
  // Starszy panel nie woła startu, więc limitu pilnuje też zapis.
  expect(await zapisz(k)).toMatchObject(LIMIT);
  expect(log.join()).toMatch(/"zdarzenie":"sprawdzenie.limit_demo"/);
  expect(log.join()).not.toContain(k.email);
  expect(await ileSprawdzen()).toBe(0);

  expect(await zacznij(k, piate)).toEqual(demo(5));
  const spr = await zeSprawdzeniem(k, { id: piate });
  expect((await spr.zdecyduj('audyt', { numer: 1, decyzja: 'wstawiono' })).status).toBe(200);
  expect(await wzor(k)).toMatchObject({ status: 200, dane: { wzor: wzorPunktu('audyt') } });
});

it('start w organizacji nie ma limitu, a błędne dane i lista spoza dostępu niczego nie zużywają', async () => {
  const org = await s.zalogowany();
  for (let n = 0; n < 7; n += 1) expect(await zacznij(org)).toEqual({ status: 200, dane: { demo: null } });

  const k = await zDemo();
  const zdanie = 'Zdanie kontrolne z umowy';
  for (const tresc of [{ id: randomUUID(), lista: LISTA, tekst: zdanie }, { id: zdanie, lista: LISTA }, { id: randomUUID() }, []]) {
    expect(await wyslij('start', 'POST', SCIEZKA_STARTU, k, tresc)).toMatchObject({ status: 422, kod: 'niepoprawne_dane' });
  }
  expect(await zacznij(k, randomUUID(), 'lista_nieznana')).toMatchObject({ status: 403, kod: 'lista_spoza_licencji' });
  expect(log.join()).not.toContain(zdanie);
  expect(await zacznij(k)).toEqual(demo(1));
});

it('zapis trafia do historii osoby, a log ma tylko listę i wersję', async () => {
  const k = await s.zalogowany();
  const dane = nowe({ zakres: 'zaznaczenie' });
  const o = await zapisz(k, dane);
  expect(o.status).toBe(200);
  const [w] = (await historia(k)).dane as SprawdzenieZHistorii[];
  expect(w).toEqual({ ...dane, kiedy: expect.any(String), decyzje: {} });
  expect(new Date(w!.kiedy).toISOString()).toBe((o.dane as { kiedy: string }).kiedy);
  expect(log.join()).toMatch(/"zdarzenie":"sprawdzenie.zapis".*"powod":"1.0","obiekt":"umowa_powierzenia"/);
  expect(log.join()).not.toContain(dane.skrot);
});

it('ponowienie i równoczesne wysłanie zapisują jedno sprawdzenie, a inna treść pod tym samym id jest konfliktem', async () => {
  const k = await s.zalogowany();
  const dane = nowe();
  const odpowiedzi = await Promise.all([zapisz(k, dane), zapisz(k, dane), zapisz(k, dane)]);
  expect(new Set(odpowiedzi.map((o) => JSON.stringify(o.dane))).size).toBe(1);
  expect(await ileSprawdzen()).toBe(1);
  for (const zmiana of [
    { skrot: 'b'.repeat(64) }, { zakres: 'zaznaczenie' as const }, { wyniki: { audyt: 'jest' as const } },
    { wyniki: { ...wyniki, audyt: 'jest' as const } },
  ]) {
    expect(await zapisz(k, { ...dane, ...zmiana })).toMatchObject({ status: 409, kod: 'operacja_uzyta' });
  }
  expect((await historia(k)).dane).toMatchObject([{ wyniki, skrot: dane.skrot }]);
});

it('W-04/K4: osoba z organizacji A nie dostaje sprawdzeń organizacji B ani kolegi, a cudze id niczego nie zdradza', async () => {
  const a = await s.zalogowany();
  const kolega = await s.zalogowany();
  const b = await s.zalogowany({ jednostka: JEDNOSTKA_B });
  const dane = nowe();
  expect((await zapisz(b, dane)).status).toBe(200);
  for (const k of [a, kolega]) expect((await historia(k)).dane).toEqual([]);
  // To samo id u innej osoby to osobny zapis, a nie konflikt.
  expect((await zapisz(a, { ...dane, skrot: 'c'.repeat(64) })).status).toBe(200);
  expect((await historia(b)).dane).toMatchObject([{ skrot: dane.skrot }]);
  expect((await historia(kolega)).dane).toEqual([]);
  expect(ORGANIZACJA_B).not.toBe(ORGANIZACJA_A);
});

it('po przejściu osoby do innej jednostki historia zostaje przy starej', async () => {
  const k = await s.zalogowany();
  await zapisz(k);
  await s.sql('update redacta.jednostki set stanowiska = 1000 where id = $1', [JEDNOSTKA_A2]);
  await s.sql('update redacta.osoby set jednostka_id = $2 where user_id = $1', [k.id, JEDNOSTKA_A2]);
  expect((await historia(k)).dane).toEqual([]);
  expect(await s.sql('select jednostka_id from redacta.sprawdzenia')).toEqual([{ jednostka_id: JEDNOSTKA_A }]);
});

it('W-02/R6: po usunięciu konta zostaje statystyka bez powiązania z osobą', async () => {
  const k = await s.zalogowany();
  await zapisz(k);
  expect((await s.wyslij('DELETE', '/api/konto', { ...k, tresc: { haslo: 'przykladowe-haslo-1' } })).status).toBeLessThan(300);
  const [w] = await s.sql(
    `select o.stan, o.user_id, o.email, o.imie_nazwisko from redacta.sprawdzenia s join redacta.osoby o on o.id = s.osoba_id`,
  );
  expect(w).toEqual({ stan: 'usunieta', user_id: null, email: null, imie_nazwisko: null });
});

it('W-08/K3: zapis odrzuca tekst dokumentu w każdym polu i nie pokazuje go w logu', async () => {
  const k = await s.zalogowany();
  const zdanie = 'Zdanie kontrolne z umowy';
  for (const tresc of [
    { ...nowe(), tekst: zdanie }, { ...nowe(), nazwa_pliku: 'umowa.docx' }, nowe({ skrot: zdanie }), nowe({ wersja: '9.9' }),
    nowe({ wyniki: { [zdanie]: 'jest' } }), nowe({ wyniki: { 'nieznany-punkt': 'jest' } }), { id: 'x' }, [],
  ]) {
    expect(await zapisz(k, tresc)).toMatchObject({ status: 422, kod: 'niepoprawne_dane' });
  }
  expect(await ileSprawdzen()).toBe(0);
  expect(log.join()).not.toContain(zdanie);
});

it('sprawdzenie rozpoczęte przed wycofaniem wersji nadal się zapisuje, razem z decyzją', async () => {
  const k = await s.zalogowany();
  await s.sql("update redacta.wersje_list set stan = 'wycofana' where numer = '1.0'");
  const spr = await zeSprawdzeniem(k);
  expect((await spr.zdecyduj('audyt', { numer: 1, decyzja: 'komentarz' })).status).toBe(200);
});

it('W-11/K4: pominięcie wyniku krytycznego bez powodu nie zapisuje się, a z powodem i przy istotnym tak', async () => {
  const k = await s.zalogowany();
  const spr = await zeSprawdzeniem(k);
  expect(await spr.zdecyduj('przedmiot', { numer: 1, decyzja: 'pominieto' })).toMatchObject({ status: 422, kod: 'brak_powodu' });
  expect(await spr.decyzje()).toEqual({});
  expect((await spr.zdecyduj('przedmiot', { numer: 2, decyzja: 'pominieto', powod: 'inny_dokument' })).status).toBe(200);
  expect((await spr.zdecyduj('audyt', { numer: 3, decyzja: 'pominieto' })).status).toBe(200);
  expect(await spr.decyzje()).toEqual({
    przedmiot: { decyzja: 'pominieto', powod: 'inny_dokument' }, audyt: { decyzja: 'pominieto', powod: null },
  });
  expect(log.join()).toMatch(/"zdarzenie":"decyzja.zapis".*"powod":"pominieto","obiekt":"audyt"/);
});

it('W-11/K7: ponowienie zapisuje decyzję raz, a spóźnione żądanie nie przywraca cofniętej', async () => {
  const k = await s.zalogowany();
  const spr = await zeSprawdzeniem(k);
  const wstawiono: ZapisDecyzji = { numer: 1, decyzja: 'wstawiono' };
  const odpowiedzi = await Promise.all([1, 2, 3].map(() => spr.zdecyduj('audyt', wstawiono)));
  expect(odpowiedzi.map((o) => o.status)).toEqual([200, 200, 200]);
  expect(new Set(odpowiedzi.map((o) => JSON.stringify(o.dane))).size).toBe(1);
  expect(await spr.zdecyduj('audyt', { numer: 1, decyzja: 'komentarz' })).toMatchObject({ status: 409, kod: 'operacja_uzyta' });
  expect(await spr.decyzje()).toEqual({ audyt: { decyzja: 'wstawiono', powod: null } });

  expect((await spr.zdecyduj('audyt', { numer: 2, decyzja: null })).status).toBe(200);
  expect(await spr.zdecyduj('audyt', wstawiono)).toMatchObject({ status: 409, kod: 'operacja_uzyta' });
  expect(await spr.decyzje()).toEqual({});
  expect(await s.sql('select count(*)::int as ile from redacta.decyzje')).toEqual([{ ile: 1 }]);
});

it('W-11/K8: „Treść wystarcza” zapisuje się tylko przy znalezionym zapisie', async () => {
  const k = await s.zalogowany();
  const spr = await zeSprawdzeniem(k);
  expect(await spr.zdecyduj('audyt', { numer: 1, decyzja: 'sprawdzone' })).toMatchObject({ status: 422, kod: 'niepoprawne_dane' });
  expect((await spr.zdecyduj('przedmiot', { numer: 2, decyzja: 'sprawdzone' })).status).toBe(200);
  expect(await spr.decyzje()).toEqual({ przedmiot: { decyzja: 'sprawdzone', powod: null } });
});

it('ADR-006: decyzja, która zmieniła dokument, aktualizuje jego skrót, a ponowienie i odmowa nie', async () => {
  const k = await s.zalogowany();
  const spr = await zeSprawdzeniem(k);
  const skrot = async () => ((await historia(k)).dane as SprawdzenieZHistorii[])[0]!.skrot;
  await spr.zdecyduj('audyt', { numer: 1, decyzja: 'komentarz', skrot: 'b'.repeat(64) });
  expect(await skrot()).toBe('b'.repeat(64));
  await spr.zdecyduj('naruszenia', { numer: 2, decyzja: 'komentarz', skrot: 'c'.repeat(64) });
  await spr.zdecyduj('audyt', { numer: 1, decyzja: 'komentarz', skrot: 'b'.repeat(64) });
  expect(await skrot()).toBe('c'.repeat(64));
  await spr.zdecyduj('naruszenia', { numer: 3, decyzja: 'sprawdzone' });
  expect(await skrot()).toBe('c'.repeat(64));
});

it('decyzja przy cudzym albo nieznanym sprawdzeniu, nieznanym punkcie i po zmianie jednostki daje 404', async () => {
  const k = await s.zalogowany();
  const kolega = await s.zalogowany();
  const spr = await zeSprawdzeniem(k);
  const tresc = { numer: 1, decyzja: 'komentarz' };
  const brak = { status: 404, kod: 'nie_znaleziono' };
  expect(await spr.zdecyduj('audyt', tresc, kolega)).toMatchObject(brak);
  expect(await spr.zdecyduj('Zdanie z umowy', tresc)).toMatchObject(brak);
  expect(await zdecyduj(k, 'nie-uuid', 'audyt', tresc)).toMatchObject(brak);
  expect(await zdecyduj(k, randomUUID(), 'audyt', tresc)).toMatchObject(brak);
  await s.sql('update redacta.jednostki set stanowiska = 1000 where id = $1', [JEDNOSTKA_A2]);
  await s.sql('update redacta.osoby set jednostka_id = $2 where user_id = $1', [k.id, JEDNOSTKA_A2]);
  expect(await spr.zdecyduj('audyt', tresc)).toMatchObject(brak);
  expect(await s.sql('select * from redacta.decyzje')).toEqual([]);
  expect(log.join()).not.toContain('Zdanie z umowy');
});

it('decyzja odrzuca wolny tekst, a po odebraniu listy z licencji odmawia', async () => {
  const k = await s.zalogowany();
  const spr = await zeSprawdzeniem(k);
  const zdanie = 'Zdanie kontrolne z umowy';
  for (const tresc of [
    { numer: 1, decyzja: zdanie }, { numer: 1, decyzja: 'pominieto', powod: zdanie }, { numer: 1, decyzja: 'komentarz', tresc: zdanie },
    { decyzja: 'komentarz' }, [],
  ]) {
    expect(await spr.zdecyduj('audyt', tresc)).toMatchObject({ status: 422, kod: 'niepoprawne_dane' });
  }
  expect(log.join()).not.toContain(zdanie);
  await s.sql("insert into redacta.listy (id, nazwa) values ('lista_obca', 'Lista obca') on conflict do nothing");
  await s.sql("update redacta.licencje set listy = array['lista_obca'] where organizacja_id = $1", [ORGANIZACJA_A]);
  expect(await spr.zdecyduj('audyt', { numer: 1, decyzja: 'komentarz' })).toMatchObject({ status: 403, kod: 'lista_spoza_licencji' });
});

it('klucz skrótu jest wspólny dla organizacji i inny w każdej, także dla nowej', async () => {
  const [a, kolega, b] = [await s.zalogowany(), await s.zalogowany(), await s.zalogowany({ jednostka: JEDNOSTKA_B })];
  const [ka, kk, kb] = [(await klucz(a)).dane, (await klucz(kolega)).dane, (await klucz(b)).dane];
  expect(ka).toEqual(kk);
  expect(ka).not.toEqual(kb);
  expect(log.join()).not.toContain((ka as { klucz: string }).klucz);
  await s.sql("insert into redacta.organizacje (nazwa, nip, typ) values ('Nowa Gmina', '5260001246', 'samorzad')");
  const [ile] = await s.sql(
    'select count(*)::int as bez from redacta.organizacje o left join redacta.klucze_organizacji k on k.organizacja_id = o.id where k.klucz is null',
  );
  expect(ile).toEqual({ bez: 0 });
});

it('odmowy sesji, komputera i awarie mają kody z kontraktu', async () => {
  const k = await s.zalogowany();
  for (const trasa of wszystkie) {
    expect((await trasa({})).kod).toBe('brak_sesji');
    expect((await trasa({ token: k.token })).kod).toBe('kod_wymagany');
    s.awaria.limit = true;
    const limit = await trasa(k);
    s.awaria.limit = false;
    expect(limit.kod).toBe('auth_niedostepne');
    const baza = vi.spyOn(s.zaleznosci.baza, 'jakoOsoba').mockRejectedValue(new Error('awaria'));
    expect((await trasa(k)).kod).toBe('blad_serwera');
    baza.mockRestore();
  }
  await s.sql("update auth.sessions set created_at = now() - interval '31 days' where user_id = $1", [k.id]);
  for (const trasa of wszystkie) expect((await trasa(k)).kod).toBe('sesja_wygasla');
});

// Plany na tabelach, które rosną. Treść zapytań pochodzi z funkcji i polityk w bazie, a nie z kopii w teście.
it('historia, zapis i odczyt przez RLS używają indeksów przy 60 000 sprawdzeń', async () => {
  const k = await s.zalogowany();
  await zapisz(k);
  const [o] = await s.sql<{ id: string }>('select id from redacta.osoby where user_id = $1', [k.id]);
  await s.sql(
    `insert into redacta.osoby (organizacja_id, jednostka_id, rola, stan)
     select $1, $2, 'uzytkownik', 'usunieta' from generate_series(1, 2000)`,
    [ORGANIZACJA_A, JEDNOSTKA_A],
  );
  await s.sql(
    `insert into redacta.sprawdzenia (osoba_id, id, organizacja_id, jednostka_id, wersja_id, zakres, dokument_skrot, kiedy)
     select o.id, gen_random_uuid(), o.organizacja_id, o.jednostka_id, w.id, 'dokument', repeat('d', 64), now() - n * interval '1 hour'
     from redacta.osoby o cross join generate_series(1, 30) as n cross join redacta.wersje_list w
     where o.stan = 'usunieta' or o.id = $1`,
    [o!.id],
  );
  await s.sql(
    `insert into redacta.wyniki_sprawdzen (osoba_id, sprawdzenie_id, punkt_id, stan)
     select osoba_id, id, p, 'jest' from redacta.sprawdzenia cross join unnest(array['audyt', 'czas', 'forma']) as p
     on conflict do nothing`,
  );
  await s.sql(
    `insert into redacta.decyzje (osoba_id, sprawdzenie_id, punkt_id, numer, decyzja)
     select osoba_id, sprawdzenie_id, punkt_id, 1, 'komentarz' from redacta.wyniki_sprawdzen where punkt_id in ('audyt', 'czas')`,
  );
  await s.sql('analyze redacta.decyzje');
  await s.sql('analyze redacta.sprawdzenia');
  await s.sql('analyze redacta.wyniki_sprawdzen');
  await s.sql('analyze redacta.osoby');
  const { session_id } = JSON.parse(Buffer.from(k.token.split('.')[1]!, 'base64url').toString()) as { session_id: string };
  const [funkcja] = await s.sql<{ prosrc: string }>("select prosrc from pg_proc where proname = 'sprawdzenia_moje'");
  const plan = async (zapytanie: string, opcje = 'analyze, costs off, timing off, summary off') =>
    (
      await s.baza.jakoOsoba({ sub: k.id, session_id, aal: 'aal1' }, (q) =>
        q<{ 'QUERY PLAN': string }>(`explain (${opcje}) ${zapytanie}`),
      )
    ).map((w) => w['QUERY PLAN']).join('\n');
  // Funkcja działa z prawami właściciela, więc jej treść wykonujemy jako właściciel, z tożsamością osoby.
  await s.sql("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: k.id, session_id, aal: 'aal1' })]);
  const historiaWlasciciela = (
    await s.sql<{ 'QUERY PLAN': string }>(`explain (analyze, costs off, timing off, summary off) ${funkcja!.prosrc}`)
  ).map((w) => w['QUERY PLAN']).join('\n');
  const ponowienie = (
    await s.sql<{ 'QUERY PLAN': string }>(
      'explain (costs off) select * from redacta.sprawdzenia where osoba_id = $1 and id = $2', [o!.id, randomUUID()],
    )
  ).map((w) => w['QUERY PLAN']).join('\n');
  // Odczyt sprawdzenia przed zapisem decyzji, z wartościami w miejscu parametrów funkcji.
  const [zapisDecyzji] = await s.sql<{ prosrc: string }>("select prosrc from pg_proc where proname = 'decyzja_zapisz'");
  const odczytDecyzji = /select w\.lista_id[^;]*;/.exec(zapisDecyzji!.prosrc)![0]
    .replace(/into v_lista, v_stan, v_waga/, '')
    .replaceAll('p_punkt', "'audyt'").replace('v_osoba', `'${o!.id}'`).replace('p_sprawdzenie', `'${randomUUID()}'`);
  const decyzja = (
    await s.sql<{ 'QUERY PLAN': string }>(`explain (costs off) ${odczytDecyzji}`)
  ).map((w) => w['QUERY PLAN']).join('\n');
  await s.sql("select set_config('request.jwt.claims', '', false)");
  const plany = {
    historia: historiaWlasciciela,
    ponowienie,
    decyzja,
    'RLS decyzji': await plan('select * from redacta.decyzje'),
    'RLS sprawdzeń': await plan('select * from redacta.sprawdzenia order by kiedy desc limit 50'),
    'RLS wyników': await plan('select * from redacta.wyniki_sprawdzen'),
  };
  for (const [nazwa, tresc] of Object.entries(plany)) {
    expect(tresc, nazwa).toMatch(/Index/);
    expect(tresc, nazwa).not.toMatch(/Seq Scan on (sprawdzenia|wyniki_sprawdzen|decyzje|osoby)/);
  }
}, 60_000);

// Ostatni: korzysta z odpowiedzi zebranych przez wszystkie testy pliku.
it.each(Object.entries(TRASY))('każdy sukces i każdy kod odmowy z kontraktu ma test: %s', (_, { kontrakt, byly }) => {
  const kody = Object.entries(kontrakt.bledy).flatMap(([status, k]) => (k as readonly string[]).map((kod) => `${status} ${kod}`));
  expect([...byly].sort()).toEqual(['200', ...kody].sort());
});
