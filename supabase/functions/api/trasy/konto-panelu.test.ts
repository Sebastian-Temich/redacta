import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import listaPrzykladowa from '../../../../packages/silnik/dane/lista-przykladowa.json';
import {
  czyKontoPanelu, KONTRAKT_KONTA_PANELU, SCIEZKI_KONTA, SCIEZKI_SESJI, type KontoPanelu, type TrescListy,
} from '../../../../packages/kontrakt/src/index.ts';
import {
  CZAS_STARTU, JEDNOSTKA_A, JEDNOSTKA_B, ORGANIZACJA_A, ORGANIZACJA_B, utworzStanowisko, type Stanowisko,
} from '../testy/stanowisko.ts';

const JEDNOSTKA_A2 = '00000000-0000-4000-8000-000000000012';
const LISTA = 'umowa_powierzenia';
const TRESC = listaPrzykladowa as TrescListy;

type Osoba = { id?: string; token?: string; urzadzenie?: string };
type Zalogowana = Awaited<ReturnType<Stanowisko['zalogowany']>>;
const byly = new Set<string>();
let s: Stanowisko;

beforeAll(async () => {
  s = await utworzStanowisko();
}, CZAS_STARTU);
afterAll(() => s?.zamknij());
beforeEach(async () => {
  for (const m of ['log', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {});
  await s.sql('truncate redacta.sprawdzenia cascade');
  await s.sql("set session_replication_role = 'replica'");
  await s.sql('delete from redacta.wersje_list');
  await s.sql("set session_replication_role = 'origin'");
  await s.sql('update redacta.licencje set wazna_od = current_date - 30, wazna_do = current_date + 335 where organizacja_id = $1', [
    ORGANIZACJA_A,
  ]);
  await wydaj('1.0', 5);
});

const wydaj = (numer: string, godzinTemu: number, tresc: TrescListy = TRESC) =>
  s.sql(
    `insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
     values ($1, $2, 'opublikowana', $3::text::jsonb, now() - make_interval(hours => $4))`,
    [LISTA, numer, JSON.stringify(tresc), godzinTemu],
  );

/** Sprawdzenia osoby w jej obecnej jednostce. `kiedy`: wyrażenie SQL. */
const sprawdzenia = (kto: Zalogowana, ile: number, { wersja = '1.0', kiedy = 'now()' } = {}) =>
  s.sql(
    `insert into redacta.sprawdzenia (osoba_id, id, organizacja_id, jednostka_id, wersja_id, zakres, dokument_skrot, kiedy)
     select o.id, gen_random_uuid(), o.organizacja_id, o.jednostka_id, w.id, 'dokument', repeat('a', 64), ${kiedy}
     from redacta.osoby o cross join generate_series(1, $2::int) join redacta.wersje_list w on w.numer = $3
     where o.user_id = $1`,
    [kto.id, ile, wersja],
  );

async function wyslij(kto: Osoba) {
  const o = await s.wyslij('GET', SCIEZKI_KONTA.panel, {
    ...(kto.token ? { token: kto.token } : {}), ...(kto.urzadzenie ? { urzadzenie: kto.urzadzenie } : {}),
  });
  const dane = (await o.json()) as { kod: string; powod?: string };
  if (o.status === 200) {
    expect(czyKontoPanelu(dane), JSON.stringify(dane)).toBe(true);
    byly.add('200');
  } else {
    byly.add(`${o.status} ${dane.kod}`);
  }
  return { status: o.status, dane };
}
async function konto(kto: Osoba): Promise<KontoPanelu> {
  const { status, dane } = await wyslij(kto);
  expect(status).toBe(200);
  return dane as unknown as KontoPanelu;
}

describe('liczba sprawdzeń (W-13/K1, K4)', () => {
  it('K1: 12 sprawdzeń jednostki w miesiącu to 12 dla każdej osoby z jednostki, bez limitu i bez nazwisk', async () => {
    const [ja, kolega] = [await s.zalogowany(), await s.zalogowany()];
    await sprawdzenia(ja, 5);
    await sprawdzenia(kolega, 7);
    for (const kto of [ja, kolega]) {
      const dane = await konto(kto);
      expect(dane.sprawdzenia).toBe(12);
      expect(Object.keys(dane).sort()).toEqual(['dostep', 'miesiac', 'sprawdzenia', 'zmiany']);
      expect(dane.dostep).toMatchObject({ stan: 'aktywna', organizacja: 'Gmina Przykładowa', jednostka: 'Urząd Gminy' });
      expect(JSON.stringify(dane)).not.toMatch(/limit|Osoba Przykładowa|@/);
    }
    await sprawdzenia(ja, 100);
    expect((await konto(ja)).sprawdzenia).toBe(112);
  });

  it('K4: nie liczą się sprawdzenia innej jednostki tej samej organizacji ani innej organizacji', async () => {
    const a = await s.zalogowany();
    const a2 = await s.zalogowany({ jednostka: JEDNOSTKA_A2 });
    const b = await s.zalogowany({ jednostka: JEDNOSTKA_B });
    await sprawdzenia(a, 1);
    await sprawdzenia(a2, 2);
    await sprawdzenia(b, 4);
    expect((await konto(a)).sprawdzenia).toBe(1);
    expect(await konto(a2)).toMatchObject({ sprawdzenia: 2, dostep: { jednostka: 'Szkoła Przykładowa' } });
    const obca = await konto(b);
    expect(obca).toMatchObject({ sprawdzenia: 4, dostep: { organizacja: 'Przykładowe Systemy sp. z o.o.', jednostka: 'Biuro' } });
    expect(JSON.stringify(obca)).not.toContain('Gmina');
    expect(JEDNOSTKA_A).not.toBe(JEDNOSTKA_A2);
    expect(ORGANIZACJA_B).not.toBe(ORGANIZACJA_A);
  });

  it('miesiąc zaczyna się o północy w Warszawie', async () => {
    const k = await s.zalogowany();
    const poczatek = `(date_trunc('month', now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw')`;
    await sprawdzenia(k, 1, { kiedy: poczatek });
    await sprawdzenia(k, 3, { kiedy: `${poczatek} - interval '1 second'` });
    const dane = await konto(k);
    expect(dane.sprawdzenia).toBe(1);
    const warszawa = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(new Date());
    expect(dane.miesiac).toBe(warszawa.slice(0, 7));
  });
});

describe('zmiany w listach (W-13/K2, W-08/R6)', () => {
  const zmieniona: TrescListy = {
    ...TRESC, punkty: TRESC.punkty.map((p, i) => (i < 2 ? { ...p, pytanie: `${p.pytanie} Nowe brzmienie.` } : p)),
  };

  it('K2: nowa wersja ze zmianą 2 punktów daje nazwę listy, liczbę 2 i wersję z ostatniego sprawdzenia', async () => {
    const k = await s.zalogowany();
    await sprawdzenia(k, 1);
    expect((await konto(k)).zmiany).toEqual([]);
    await wydaj('1.1', 1, zmieniona);
    const oczekiwane = [{ lista: LISTA, nazwa: 'Umowa powierzenia', wersja: '1.0', punkty: 2 }];
    expect((await konto(k)).zmiany).toEqual(oczekiwane);
    await sprawdzenia(k, 1, { wersja: '1.1', kiedy: "now() + interval '1 second'" });
    expect((await konto(k)).zmiany).toEqual([]);
  });

  it('punkt dodany i usunięty też się liczą, a kolejność punktów i pól nie', async () => {
    const k = await s.zalogowany();
    await sprawdzenia(k, 1);
    const [pierwszy, ...reszta] = TRESC.punkty;
    await wydaj('1.1', 2, { ...TRESC, punkty: [...TRESC.punkty].reverse() });
    expect((await konto(k)).zmiany).toEqual([]);
    await wydaj('1.2', 1, { ...TRESC, punkty: [...reszta, { ...pierwszy!, id: 'nowy-punkt' }] });
    expect((await konto(k)).zmiany).toMatchObject([{ punkty: 2 }]);
  });

  it('liczy się sprawdzenie tej osoby, a nie kolegi; wersja zaplanowana i szkic jeszcze nic nie zmieniają', async () => {
    const [ja, kolega] = [await s.zalogowany(), await s.zalogowany()];
    await sprawdzenia(ja, 1);
    await wydaj('1.1', -24, zmieniona);
    expect((await konto(ja)).zmiany).toEqual([]);
    await wydaj('1.2', 1, zmieniona);
    expect((await konto(ja)).zmiany).toHaveLength(1);
    expect((await konto(kolega)).zmiany, 'bez własnego sprawdzenia nie ma z czym porównać').toEqual([]);
  });

  it('K4: po przeniesieniu osoby nie widać danych ze sprawdzeń w poprzedniej jednostce ani organizacji', async () => {
    const k = await s.zalogowany();
    const przenies = (jednostka: string, organizacja: string) =>
      s.sql('update redacta.osoby set jednostka_id = $2, organizacja_id = $3 where user_id = $1', [k.id, jednostka, organizacja]);
    await s.sql("update redacta.licencje set listy = array['umowa_powierzenia'] where organizacja_id = $1", [ORGANIZACJA_B]);
    await sprawdzenia(k, 3);
    await wydaj('1.1', 1, zmieniona);
    expect(await konto(k)).toMatchObject({ sprawdzenia: 3, zmiany: [{ wersja: '1.0', punkty: 2 }] });

    for (const [jednostka, organizacja, nazwa] of [
      [JEDNOSTKA_A2, ORGANIZACJA_A, 'Szkoła Przykładowa'], [JEDNOSTKA_B, ORGANIZACJA_B, 'Biuro'],
    ] as const) {
      await przenies(jednostka, organizacja);
      expect(await konto(k), nazwa).toMatchObject({ sprawdzenia: 0, zmiany: [], dostep: { jednostka: nazwa, listy: [LISTA] } });
    }
    // Własne sprawdzenie w nowej jednostce znów daje porównanie.
    await sprawdzenia(k, 1);
    expect(await konto(k)).toMatchObject({ sprawdzenia: 1, zmiany: [{ wersja: '1.0', punkty: 2 }] });
  });
});

describe('dostęp', () => {
  it('po wygaśnięciu licencji widać stan i datę (O-9)', async () => {
    const k = await s.zalogowany();
    await s.sql("update redacta.licencje set wazna_od = current_date - 100, wazna_do = current_date - 20 where organizacja_id = $1", [
      ORGANIZACJA_A,
    ]);
    expect((await konto(k)).dostep).toMatchObject({ stan: 'wygasla', wazna_do: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) });
  });

  it('cofnięty, zablokowany i konto spoza listy dostają odmowę, także z samej funkcji SQL', async () => {
    const k = await s.zalogowany();
    await sprawdzenia(k, 3);
    const { session_id } = JSON.parse(Buffer.from(k.token.split('.')[1]!, 'base64url').toString()) as { session_id: string };
    const zBazy = async () =>
      (
        await s.baza.jakoOsoba({ sub: k.id, session_id, aal: 'aal1' }, (q) =>
          q<{ konto: KontoPanelu }>('select redacta.konto_panelu() as konto'),
        )
      )[0]!.konto;

    await s.sql("insert into redacta.blokady (organizacja_id, powod) values ($1, 'powód tylko dla ISKT')", [ORGANIZACJA_A]);
    expect(await wyslij(k)).toEqual({ status: 403, dane: { kod: 'brak_dostepu', powod: 'zablokowana' } });
    expect(await zBazy()).toMatchObject({ sprawdzenia: 0, zmiany: [] });
    await s.sql('delete from redacta.blokady');

    await s.sql("update redacta.osoby set stan = 'cofnieta' where user_id = $1", [k.id]);
    expect(await wyslij(k)).toEqual({ status: 403, dane: { kod: 'brak_dostepu', powod: 'cofniety' } });
    expect(await zBazy()).toMatchObject({ sprawdzenia: 0, zmiany: [] });

    const obcy = await s.zalogowany({ jednostka: null });
    expect(await wyslij(obcy)).toEqual({ status: 403, dane: { kod: 'brak_dostepu' } });
  });

  it('K3: po wylogowaniu stary token nie działa', async () => {
    const k = await s.zalogowany();
    await konto(k);
    const o = await s.wyslij('POST', SCIEZKI_SESJI.wyloguj, { ...k, tresc: { token_odnowienia: k.tokenOdnowienia } });
    expect(o.status).toBe(204);
    expect(await wyslij(k)).toEqual({ status: 401, dane: { kod: 'brak_sesji' } });
    const odnowienie = await s.wyslij('POST', SCIEZKI_SESJI.odnow, { tresc: { token_odnowienia: k.tokenOdnowienia } });
    expect(odnowienie.status).toBe(401);
  });

  it('odmowy sesji, komputera i awarie mają kody z kontraktu', async () => {
    const k = await s.zalogowany();
    expect((await wyslij({})).dane.kod).toBe('brak_sesji');
    expect((await wyslij({ token: k.token })).dane.kod).toBe('kod_wymagany');
    expect((await wyslij({ token: k.token, urzadzenie: randomUUID() })).dane.kod).toBe('kod_wymagany');
    s.awaria.limit = true;
    const limit = await wyslij(k);
    s.awaria.limit = false;
    expect(limit.dane.kod).toBe('auth_niedostepne');
    const baza = vi.spyOn(s.zaleznosci.baza, 'jakoOsoba').mockRejectedValue(new Error('awaria'));
    expect((await wyslij(k)).dane.kod).toBe('blad_serwera');
    baza.mockRestore();
    await s.sql("update auth.sessions set created_at = now() - interval '31 days' where user_id = $1", [k.id]);
    expect((await wyslij(k)).dane.kod).toBe('sesja_wygasla');
  });
});

// Ostatni: korzysta z odpowiedzi zebranych przez wszystkie testy pliku.
it('każdy sukces i każdy kod odmowy z kontraktu ma test', () => {
  const kody = Object.entries(KONTRAKT_KONTA_PANELU.bledy).flatMap(([status, k]) => k.map((kod) => `${status} ${kod}`));
  expect([...byly].sort()).toEqual(['200', ...kody].sort());
});
