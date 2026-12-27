import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import listaPrzykladowa from '../../../../packages/silnik/dane/lista-przykladowa.json';
import {
  czyPaczkaList, KONTRAKT_LIST, SCIEZKA_LIST, type PaczkaList, type TrescListy,
} from '../../../../packages/kontrakt/src/index.ts';
import { CZAS_STARTU, JEDNOSTKA_B, ORGANIZACJA_A, ORGANIZACJA_B, utworzStanowisko, type Stanowisko } from '../testy/stanowisko.ts';

type Konto = { id?: string; token?: string; urzadzenie?: string };
const LISTA = 'umowa_powierzenia';
const DAWNY = '00000000-0000-4000-8000-0000000000d1';
const PRZYSZLY = '00000000-0000-4000-8000-0000000000d2';
const PUNKTY = listaPrzykladowa.punkty;
const log: string[] = [];
/** Odpowiedzi, które wystąpiły w tym pliku: „status kod”. */
const sprawdzone = new Set<string>();
let s: Stanowisko;

beforeAll(async () => {
  s = await utworzStanowisko();
  await s.sql(`insert into redacta.regulacje (id, nazwa, numer, zrodlo)
    values ('00000000-0000-4000-8000-0000000000d0', 'Ustawa przykładowa', '1', 'https://prawo.example')`);
  await s.sql(`insert into redacta.przepisy (id, regulacja_id, oznaczenie, tresc, od) values
    ('${DAWNY}', '00000000-0000-4000-8000-0000000000d0', 'art. 1', 'Treść', '2018-05-25'),
    ('${PRZYSZLY}', '00000000-0000-4000-8000-0000000000d0', 'art. 2', 'Treść', '2099-01-01')`);
}, CZAS_STARTU);
afterAll(() => s?.zamknij());
beforeEach(async () => {
  log.length = 0;
  for (const m of ['log', 'error'] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void log.push(a.map(String).join(' ')));
  }
  await s.sql("set session_replication_role = 'replica'");
  await s.sql('delete from redacta.wersje_list');
  await s.sql("set session_replication_role = 'origin'");
});

const tresc = (przepisy = [DAWNY]): TrescListy => ({
  ...(listaPrzykladowa as TrescListy),
  punkty: (listaPrzykladowa as TrescListy).punkty.map((p, i) => ({ ...p, przepisy: i === 0 ? przepisy : [DAWNY] })),
});
/** `od`: przesunięcie początku obowiązywania w godzinach. */
const wydaj = (numer: string, od = -1, dane = tresc(), stan = 'opublikowana') =>
  s.sql(
    `insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
     values ($1, $2, $3, $4::text::jsonb, case when $3 = 'szkic' then null else now() + make_interval(hours => $5) end)`,
    [LISTA, numer, stan, JSON.stringify(dane), od],
  );
const wycofaj = (numer: string) => s.sql("update redacta.wersje_list set stan = 'wycofana' where numer = $1", [numer]);

async function pobierz(kto: Konto, znacznik?: string) {
  const o = await s.wyslij('GET', SCIEZKA_LIST, {
    ...(kto.token ? { token: kto.token } : {}),
    ...(kto.urzadzenie ? { urzadzenie: kto.urzadzenie } : {}),
    ...(znacznik ? { naglowki: { 'if-none-match': znacznik } } : {}),
  });
  const tekst = await o.text();
  const dane = (tekst ? JSON.parse(tekst) : undefined) as unknown;
  if (o.status >= 400) {
    const { kod } = dane as { kod: string };
    expect((KONTRAKT_LIST.bledy as Record<number, readonly string[]>)[o.status]).toContain(kod);
    sprawdzone.add(`${o.status} ${kod}`);
  } else {
    expect(KONTRAKT_LIST.sukces).toContain(o.status);
    if (o.status === 200) expect(czyPaczkaList(dane)).toBe(true);
    sprawdzone.add(String(o.status));
  }
  return { status: o.status, etag: o.headers.get('etag'), tekst, dane: dane as PaczkaList & { kod: string; powod?: string } };
}
const wersja = async (kto: Konto) => (await pobierz(kto)).dane.listy.map((l) => [l.id, l.wersja]);

it('W-06/K8: osoba z licencją dostaje nazwę, wersję i reguły bez warunków spełnienia, wzorów i identyfikatorów przepisów', async () => {
  await wydaj('1.0');
  const o = await pobierz(await s.zalogowany());
  expect(o.status).toBe(200);
  const [l] = o.dane.listy;
  expect(l).toMatchObject({ id: LISTA, nazwa: 'Umowa powierzenia', wersja: '1.0' });
  expect(l!.reguly!.punkty.map((p) => p.id)).toEqual(PUNKTY.map((p) => p.id));
  for (const p of PUNKTY as TrescListy['punkty']) {
    expect(o.tekst).not.toContain(JSON.stringify(p.warunek).slice(1, -1));
    if (p.wzor) expect(o.tekst).not.toContain(JSON.stringify(p.wzor).slice(1, -1));
  }
  expect(o.tekst).not.toMatch(/"(warunek|wzor|przepisy)"/);
  expect(o.tekst).not.toContain(DAWNY);
  expect(log.join()).toContain(`"zdarzenie":"lista.pobrana"`);
  expect(log.join()).toContain(`"powod":"1.0","obiekt":"${LISTA}"`);
});

it('W-06/K8: funkcja SQL też nie oddaje warunków ani wzorów', async () => {
  await wydaj('1.0');
  const k = await s.zalogowany();
  const { session_id } = JSON.parse(Buffer.from(k.token.split('.')[1]!, 'base64url').toString()) as { session_id: string };
  const [w] = await s.baza.jakoOsoba({ sub: k.id, session_id, aal: 'aal1' }, (q) => q('select redacta.listy_panelu() as listy'));
  expect(JSON.stringify(w)).toContain(PUNKTY[0]!.pytanie);
  expect(JSON.stringify(w)).not.toMatch(/"(warunek|wzor|przepisy)"/);
});

it('W-06/R7: punkt ma datę najpóźniejszego ze swoich przepisów', async () => {
  await wydaj('1.0', -1, tresc([DAWNY, PRZYSZLY]));
  const [l] = (await pobierz(await s.zalogowany())).dane.listy;
  expect(l!.od[PUNKTY[0]!.id]).toBe('2099-01-01');
  expect(l!.od[PUNKTY[1]!.id]).toBe('2018-05-25');
});

it('W-06/K4: po publikacji nowej wersji panel ją dostaje, a szkic i wersja zaplanowana nie wychodzą', async () => {
  const k = await s.zalogowany();
  await wydaj('1.0', -2);
  await wydaj('1.2', 24);
  await wydaj('1.3', 0, tresc(), 'szkic');
  expect(await wersja(k)).toEqual([[LISTA, '1.0']]);
  await wydaj('1.1', -1);
  expect(await wersja(k)).toEqual([[LISTA, '1.1']]);
});

it('W-06/K5: po wycofaniu panel dostaje poprzednią opublikowaną, a po wycofaniu jedynej listę bez reguł', async () => {
  const k = await s.zalogowany();
  await wydaj('1.0', -2);
  await wydaj('1.1', -1);
  await wycofaj('1.1');
  expect(await wersja(k)).toEqual([[LISTA, '1.0']]);
  await wycofaj('1.0');
  expect((await pobierz(k)).dane.listy).toEqual([{ id: LISTA, nazwa: 'Umowa powierzenia', wersja: null, reguly: null, od: {} }]);
});

it('ten sam znacznik daje 304 bez treści, a po zmianie wersji 200', async () => {
  const k = await s.zalogowany();
  await wydaj('1.0');
  const { etag, dane } = await pobierz(k);
  expect(etag).toBe(`"${dane.znacznik}"`);
  log.length = 0;
  expect(await pobierz(k, etag!)).toMatchObject({ status: 304, tekst: '' });
  expect(log.join()).toContain('"zdarzenie":"lista.pobrana"');
  await wydaj('1.1', 0);
  expect((await pobierz(k, etag!)).status).toBe(200);
});

it('W-04/K7: dostęp cofnięty i zablokowany dają 403 także dla reguł, a konto spoza listy osób nie dostaje niczego', async () => {
  await wydaj('1.0');
  const k = await s.zalogowany();
  const inny = await s.zalogowany();
  await s.sql("update redacta.osoby set stan = 'cofnieta' where user_id = $1", [k.id]);
  expect(await pobierz(k)).toMatchObject({ status: 403, dane: { kod: 'brak_dostepu', powod: 'cofniety' } });
  expect(log.join()).toContain('dostep.odmowa');

  await s.sql("insert into redacta.blokady (organizacja_id, powod) values ($1, 'powód tylko dla ISKT')", [ORGANIZACJA_A]);
  const zablokowany = await pobierz(inny);
  await s.sql('delete from redacta.blokady');
  expect(zablokowany).toMatchObject({ status: 403, dane: { kod: 'brak_dostepu', powod: 'zablokowana' } });
  for (const o of [zablokowany, await pobierz(k)]) expect(o.tekst).not.toContain(PUNKTY[0]!.pytanie);

  const obcy = await pobierz(await s.zalogowany({ jednostka: null }));
  expect(obcy).toMatchObject({ status: 403, tekst: '{"kod":"brak_dostepu"}' });
});

it('W-04/R8: po wygaśnięciu licencji reguły nadal wychodzą', async () => {
  await wydaj('1.0');
  const k = await s.zalogowany({ jednostka: JEDNOSTKA_B });
  await s.sql(
    `update redacta.licencje set pokaz_od = current_date - 40, wazna_od = current_date - 40, wazna_do = current_date - 20
     where organizacja_id = $1`,
    [ORGANIZACJA_B],
  );
  expect(await wersja(k)).toEqual([[LISTA, '1.0']]);
});

it('listy spoza licencji nie ma w odpowiedzi', async () => {
  await wydaj('1.0');
  await s.sql("insert into redacta.listy (id, nazwa) values ('lista_obca', 'Lista obca') on conflict do nothing");
  expect(await wersja(await s.zalogowany())).toEqual([[LISTA, '1.0']]);
});

it('odmowy sesji, komputera i awarie mają kody z kontraktu', async () => {
  expect((await pobierz({})).dane.kod).toBe('brak_sesji');
  const k = await s.zalogowany();
  expect((await pobierz({ token: k.token })).dane.kod).toBe('kod_wymagany');
  s.awaria.limit = true;
  const limit = await pobierz(k);
  s.awaria.limit = false;
  expect(limit.dane.kod).toBe('auth_niedostepne');
  const baza = vi.spyOn(s.zaleznosci.baza, 'jakoOsoba').mockRejectedValue(new Error('awaria'));
  expect((await pobierz(k)).dane.kod).toBe('blad_serwera');
  baza.mockRestore();
  await s.sql("update auth.sessions set created_at = now() - interval '31 days' where user_id = $1", [k.id]);
  expect((await pobierz(k)).dane.kod).toBe('sesja_wygasla');
});

// Ostatni: korzysta z odpowiedzi zebranych przez wszystkie testy pliku.
it('każdy sukces i każdy kod odmowy z kontraktu ma test', () => {
  const kody = Object.entries(KONTRAKT_LIST.bledy).flatMap(([status, k]) => k.map((kod) => `${status} ${kod}`));
  expect([...sprawdzone].sort()).toEqual([...KONTRAKT_LIST.sukces.map(String), ...kody].sort());
});
