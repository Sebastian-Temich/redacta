import { createHash } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrganizacjaSzczegoly, RolaIskt } from '../../../../packages/kontrakt/src/index.ts';
import { SCIEZKA_UPRAWNIEN, SCIEZKI_KONTA, SCIEZKI_SESJI } from '../../../../packages/kontrakt/src/index.ts';
import { CZAS_STARTU, KOD_REJESTRACJI, utworzStanowisko, type Stanowisko } from '../testy/stanowisko.ts';

let s: Stanowisko;
let admin: Awaited<ReturnType<typeof kontoIskt>>;
const log: string[] = [];

beforeAll(async () => {
  s = await utworzStanowisko();
  admin = await kontoIskt(['administrator']);
}, CZAS_STARTU);
afterAll(() => s?.zamknij());
beforeEach(() => {
  log.length = 0;
  for (const m of ['log', 'error'] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void log.push(a.map(String).join(' ')));
  }
  s.awaria.poczta = false;
  s.skrzynka.length = 0;
});

const kontoIskt = (role: RolaIskt[], totp?: boolean) => s.kontoIskt(role, totp);

async function wywolaj(metoda: string, sciezka: string, tresc?: unknown, kto: { token?: string } = admin) {
  const o = await s.wyslij(metoda, `/api/admin${sciezka}`, { tresc, ...(kto.token ? { token: kto.token } : {}) });
  return { status: o.status, tresc: (await o.json()) as Record<string, unknown> };
}

const dzien = async (przesuniecie: number) =>
  (
    await s.sql<{ d: string }>("select ((now() at time zone 'Europe/Warsaw')::date + $1::int)::text as d", [przesuniecie])
  )[0]!.d;

let numer = 0;
/** Kolejny poprawny NIP. */
function nip(): string {
  for (;;) {
    numer += 1;
    const cyfry = String(520000000 + numer);
    const suma = [6, 5, 7, 2, 3, 4, 5, 6, 7].reduce((a, w, i) => a + w * Number(cyfry[i]), 0) % 11;
    if (suma < 10) return cyfry + suma;
  }
}

const dane = (zmiany: object = {}) => ({
  nazwa: 'Miasto Wzorcowe', nip: nip(), typ: 'samorzad', kontakt_nazwa: 'Anna Wzorcowa', kontakt_email: 'anna@miasto.example',
  informatyk_nazwa: null, informatyk_email: null, jednostki: [{ nazwa: 'Urząd', stanowiska: 3 }], ...zmiany,
});
const szczegoly = async (id: string) =>
  (await wywolaj('GET', `/organizacje/${id}`)).tresc as unknown as OrganizacjaSzczegoly;
async function nowa(zmiany?: object) {
  const o = await wywolaj('POST', '/organizacje', dane(zmiany));
  expect(o.status).toBe(201);
  return szczegoly(o.tresc.id as string);
}
const licencja = async (zmiany: object = {}) => ({
  wersja: 1, rodzaj: 'aktywna', wazna_od: await dzien(0), wazna_do: await dzien(365), umowa_data: await dzien(0),
  listy: ['umowa_powierzenia'], ...zmiany,
});
const osoba = (o: OrganizacjaSzczegoly, email: string, zmiany: object = {}) => ({
  jednostka_id: o.jednostki[0]!.id, imie_nazwisko: 'Jan Testowy', email, rola: 'uzytkownik', ...zmiany,
});
const dostep = async (k: { token: string; urzadzenie: string }) => {
  const o = await s.wyslij('GET', SCIEZKA_UPRAWNIEN, k);
  return { status: o.status, tresc: (await o.json()) as Record<string, unknown> };
};

describe('dostęp do API panelu', () => {
  const trasy: [string, string][] = [
    ['GET', '/organizacje'], ['POST', '/organizacje'], ['PUT', '/organizacje/x/licencja'], ['POST', '/osoby'],
    ['GET', '/konta'], ['GET', '/dziennik'],
  ];

  it.each(trasy)('W-05/K5: %s %s bez sesji daje 401, a administrator bez drugiego składnika 403', async (metoda, sciezka) => {
    expect((await wywolaj(metoda, sciezka, undefined, {})).status).toBe(401);
    const bezKodu = await kontoIskt(['administrator'], false);
    expect(await wywolaj(metoda, sciezka, undefined, bezKodu)).toEqual({
      status: 403,
      tresc: { kod: 'brak_drugiego_skladnika' },
    });
    expect(log.join()).toContain('admin.odmowa');
    await s.sql('delete from redacta.role_iskt where user_id = $1', [bezKodu.id]);
  });

  it('W-05/K7: ekspert bez roli administratora dostaje 403 przy zapisie licencji i nic się nie zmienia', async () => {
    const o = await nowa();
    const ekspert = await kontoIskt(['ekspert', 'zatwierdzajacy']);
    const zapis = await wywolaj('PUT', `/organizacje/${o.id}/licencja`, await licencja(), ekspert);
    expect(zapis).toEqual({ status: 403, tresc: { kod: 'brak_roli' } });
    expect((await szczegoly(o.id)).licencja).toEqual(o.licencja);
    expect((await wywolaj('GET', '/organizacje', undefined, ekspert)).status).toBe(403);
  });
});

describe('organizacje', () => {
  it('W-05/K2: nowa organizacja bez umowy i pokazu jest szkicem, a jej osoba nie ma dostępu', async () => {
    const o = await nowa({ nazwa: 'Gmina Szkicowa' });
    expect(o).toMatchObject({
      nazwa: 'Gmina Szkicowa', kontakt_email: 'anna@miasto.example', wersja: 1, blokada: null, osoby: [],
      jednostki: [{ nazwa: 'Urząd', stanowiska: 3, zajete: 0 }],
      licencja: { rodzaj: 'szkic', stan: 'szkic', wersja: 1, listy: [], umowa_data: null },
    });
    const k = await s.zalogowany({ jednostka: null });
    expect((await wywolaj('POST', '/osoby', osoba(o, k.email))).tresc).toEqual({ zaproszenie: null });
    expect(await dostep(k)).toMatchObject({ status: 200, tresc: { stan: 'czeka', plan: null, listy: [] } });

    const lista = (await wywolaj('GET', '/organizacje')).tresc as unknown as object[];
    expect(lista).toContainEqual({
      id: o.id, nazwa: 'Gmina Szkicowa', typ: 'samorzad', jednostki: 1, stanowiska: 3, osoby: 1, stan: 'szkic', wazna_do: null,
      demo: null,
    });
  });

  it('lista klientów liczy osoby zaproszone i aktywne ze wszystkich jednostek, bez cofniętych', async () => {
    const o = await nowa({ jednostki: [{ nazwa: 'Urząd', stanowiska: 3 }, { nazwa: 'Szkoła', stanowiska: 3 }] });
    const naLiscie = async () =>
      ((await wywolaj('GET', '/organizacje')).tresc as unknown as { id: string }[]).find((x) => x.id === o.id);
    expect(await naLiscie()).toMatchObject({ osoby: 0, jednostki: 2, stanowiska: 6 });
    for (const [i, j] of [0, 1, 1].entries()) {
      const nowaOsoba = osoba(o, `liczona-${i}@miasto.example`, { jednostka_id: o.jednostki[j]!.id });
      expect((await wywolaj('POST', '/osoby', nowaOsoba)).tresc).toHaveProperty('zaproszenie');
    }
    expect(await naLiscie()).toMatchObject({ osoby: 3, jednostki: 2, stanowiska: 6 });
    await wywolaj('POST', `/osoby/${(await szczegoly(o.id)).osoby[0]!.id}/cofnij`);
    expect(await naLiscie()).toMatchObject({ osoby: 2 });
  });

  it.each([
    [{ nazwa: ' x ' }, 'nazwa'], [{ nip: '1234567890' }, 'nip'], [{ nip: 5 }, 'nip'], [{ typ: 'osoba' }, 'typ'],
    [{ jednostki: [] }, 'jednostka'], [{ jednostki: 'x' }, 'jednostka'], [{ jednostki: [null] }, 'jednostka'],
    [{ jednostki: [{ nazwa: 'A', stanowiska: 3 }] }, 'jednostka'],
    [{ jednostki: [{ nazwa: 'Urząd', stanowiska: 0 }] }, 'stanowiska'],
    [{ jednostki: [{ nazwa: 'Urząd', stanowiska: '3' }] }, 'stanowiska'],
    [{ jednostki: [{ nazwa: 'Urząd', stanowiska: 10001 }] }, 'stanowiska'],
    [{ kontakt_email: 'bez-malpy' }, 'kontakt'], [{ nazwa: 'a\0b' }, 'nazwa'],
  ])('błędne dane %j dają 422 z polem', async (zmiany, kod) => {
    expect(await wywolaj('POST', '/organizacje', dane(zmiany))).toEqual({ status: 422, tresc: { kod } });
  });

  it('powtórzony NIP i powtórzona jednostka dają 409', async () => {
    const o = await nowa();
    expect(await wywolaj('POST', '/organizacje', dane({ nip: o.nip }))).toEqual({
      status: 409, tresc: { kod: 'nip_istnieje' },
    });
    const jednostki = [{ nazwa: 'Urząd', stanowiska: 3 }, { nazwa: 'urząd', stanowiska: 3 }];
    expect(await wywolaj('POST', '/organizacje', dane({ jednostki }))).toEqual({
      status: 409, tresc: { kod: 'jednostka_istnieje' },
    });
  });

  it('nieznany i niepoprawny identyfikator dają 404, a treść bez JSON 422', async () => {
    for (const id of ['x', '00000000-0000-4000-8000-00000000ffff']) {
      expect((await wywolaj('GET', `/organizacje/${id}`)).status).toBe(404);
      expect((await wywolaj('POST', `/osoby/${id}/cofnij`)).status).toBe(404);
    }
    expect((await wywolaj('POST', '/organizacje')).status).toBe(422);
  });

  it('dwóch administratorów: drugi zapis organizacji i licencji ze starą wersją daje 409 i nic nie zmienia', async () => {
    const o = await nowa();
    const zapis = (nazwa: string) =>
      wywolaj('PUT', `/organizacje/${o.id}`, { ...dane({ nip: o.nip, nazwa, jednostki: o.jednostki }), wersja: 1 });
    expect((await zapis('Pierwsza zmiana')).status).toBe(200);
    expect(await zapis('Druga zmiana')).toEqual({ status: 409, tresc: { kod: 'konflikt_wersji' } });
    expect((await szczegoly(o.id)).nazwa).toBe('Pierwsza zmiana');

    const l = await licencja();
    expect((await wywolaj('PUT', `/organizacje/${o.id}/licencja`, l)).status).toBe(200);
    expect(await wywolaj('PUT', `/organizacje/${o.id}/licencja`, { ...l, wazna_do: await dzien(5) })).toEqual({
      status: 409, tresc: { kod: 'konflikt_wersji' },
    });
    expect((await szczegoly(o.id)).licencja).toMatchObject({ wazna_do: l.wazna_do, stan: 'aktywna', wersja: 2 });
    expect(log.join()).toContain('admin.konflikt');
  });
});

describe('licencja', () => {
  it('W-05/K9: dostęp pokazowy na 31 dni i stan aktywny bez umowy są odrzucone, a 30 dni przechodzi', async () => {
    const o = await nowa();
    const zapisz = async (zmiany: object) =>
      wywolaj('PUT', `/organizacje/${o.id}/licencja`, await licencja({ umowa_data: null, ...zmiany }));
    const pokaz = { rodzaj: 'pokazowa', wazna_do: await dzien(31) };
    expect(await zapisz(pokaz)).toEqual({ status: 422, tresc: { kod: 'pokaz_za_dlugi' } });
    expect((await szczegoly(o.id)).licencja.stan).toBe('szkic');
    expect((await zapisz({ ...pokaz, wazna_do: await dzien(30) })).status).toBe(200);
    expect((await szczegoly(o.id)).licencja).toMatchObject({ stan: 'probna', umowa_data: null });

    expect(await zapisz({ ...pokaz, wersja: 2 })).toEqual({ status: 422, tresc: { kod: 'pokaz_za_dlugi' } });
    expect(await zapisz({ rodzaj: 'aktywna', wersja: 2 })).toEqual({ status: 422, tresc: { kod: 'brak_umowy' } });
    const zUmowa = { ...pokaz, wazna_do: await dzien(14), umowa_data: await dzien(0), wersja: 2 };
    expect(await zapisz(zUmowa)).toEqual({ status: 422, tresc: { kod: 'pokaz_z_umowa' } });
    expect((await szczegoly(o.id)).licencja).toMatchObject({ stan: 'probna', wersja: 2 });
  });

  it.each([
    [{ wazna_do: '2020-01-01' }, 'daty'], [{ wazna_do: '2027-02-30' }, 'daty'], [{ wazna_od: 'jutro' }, 'daty'],
    [{ wazna_do: null }, 'daty'], [{ umowa_data: '2999-01-01' }, 'umowa_z_przyszlosci'], [{ listy: [] }, 'listy'],
    [{ listy: 'x' }, 'listy'], [{ listy: ['Zła Nazwa'] }, 'listy'], [{ rodzaj: 'inna' }, 'rodzaj'],
    [{ wersja: '1' }, 'niepoprawne_dane'],
  ])('błędna licencja %j daje 422', async (zmiany, kod) => {
    const o = await nowa();
    expect(await wywolaj('PUT', `/organizacje/${o.id}/licencja`, await licencja(zmiany))).toEqual({
      status: 422, tresc: { kod },
    });
  });

  it('blokada wymaga powodu, działa od następnego zapytania osoby, a powód widzi tylko ISKT', async () => {
    const o = await nowa();
    await wywolaj('PUT', `/organizacje/${o.id}/licencja`, await licencja());
    const k = await s.zalogowany({ jednostka: null });
    await wywolaj('POST', '/osoby', osoba(o, k.email));
    expect((await dostep(k)).tresc.stan).toBe('aktywna');

    const adres = `/organizacje/${o.id}/blokada`;
    expect(await wywolaj('POST', adres, { powod: ' x ' })).toEqual({ status: 422, tresc: { kod: 'powod' } });
    expect((await wywolaj('POST', adres, { powod: 'Brak kontaktu' })).status).toBe(201);
    expect(await dostep(k)).toEqual({ status: 403, tresc: { kod: 'brak_dostepu', powod: 'zablokowana' } });
    expect(await szczegoly(o.id)).toMatchObject({ blokada: { powod: 'Brak kontaktu' }, licencja: { stan: 'zablokowana' } });
    expect((await wywolaj('DELETE', adres)).status).toBe(200);
    expect((await dostep(k)).status).toBe(200);
    expect(await wywolaj('DELETE', adres)).toEqual({ status: 409, tresc: { kod: 'nie_zablokowana' } });
  });
});

describe('osoby i stanowiska', () => {
  it('nowa osoba dostaje zaproszenie z tokenem, którego skrót jest w bazie; ponowienie unieważnia poprzednie', async () => {
    const o = await nowa({ nazwa: 'Firma <b>&</b> Syn' });
    expect(await wywolaj('POST', '/osoby', osoba(o, ' Nowa@Miasto.example '))).toEqual({
      status: 201, tresc: { zaproszenie: 'wyslane' },
    });
    const [w] = s.skrzynka;
    expect(w).toMatchObject({ do: 'nowa@miasto.example', temat: 'Zaproszenie do Redacty' });
    expect(w!.html).toContain('Firma &lt;b&gt;&amp;&lt;/b&gt; Syn');
    const token = (wiadomosc: { tekst: string }) =>
      /https:\/\/redacta\.test\/rejestracja#zaproszenie=([0-9a-f]{64})$/.exec(wiadomosc.tekst)![1]!;
    const sprawdz = async (t: string) =>
      (
        await s.baza.jakoSystem((q) =>
          q<{ w: unknown }>('select redacta.zaproszenie_sprawdz($1) as w', [createHash('sha256').update(t).digest('hex')]),
        )
      )[0]!.w;
    expect(await sprawdz(token(w!))).toMatchObject({ email: 'nowa@miasto.example' });

    const [dodana] = (await szczegoly(o.id)).osoby;
    expect(dodana).toMatchObject({ stan: 'zaproszona', zaproszenie: { wysylka: 'wyslane' } });
    expect((await wywolaj('POST', `/osoby/${dodana!.id}/zaproszenie`)).tresc).toEqual({ zaproszenie: 'wyslane' });
    expect(await sprawdz(token(w!))).toBeNull();
    expect(await sprawdz(token(s.skrzynka[1]!))).not.toBeNull();
  });

  it('awaria poczty: osoba zostaje na liście, odpowiedź to 200 z zaproszenie: blad, a ponowienie działa', async () => {
    const o = await nowa();
    s.awaria.poczta = true;
    expect(await wywolaj('POST', '/osoby', osoba(o, 'bez-poczty@miasto.example'))).toEqual({
      status: 200, tresc: { zaproszenie: 'blad' },
    });
    const [dodana] = (await szczegoly(o.id)).osoby;
    expect(dodana).toMatchObject({ zaproszenie: { wysylka: 'blad' } });
    expect(log.join()).toContain('poczta.blad');
    expect(log.join()).not.toContain('bez-poczty@');
    s.awaria.poczta = false;
    expect((await wywolaj('POST', `/osoby/${dodana!.id}/zaproszenie`)).tresc).toEqual({ zaproszenie: 'wyslane' });
  });

  it('W-05/K3 i K4: czwarta osoba na 3 stanowiskach dostaje odmowę, a po „Cofnij” stanowisko jest wolne', async () => {
    const o = await nowa();
    await wywolaj('PUT', `/organizacje/${o.id}/licencja`, await licencja());
    const k = await s.zalogowany({ jednostka: null });
    for (const email of [k.email, 'druga@miasto.example', 'trzecia@miasto.example']) {
      expect((await wywolaj('POST', '/osoby', osoba(o, email))).status).toBe(201);
    }
    const czwarta = osoba(o, 'czwarta@miasto.example');
    s.skrzynka.length = 0;
    expect(await wywolaj('POST', '/osoby', czwarta)).toEqual({ status: 409, tresc: { kod: 'brak_stanowisk' } });
    expect((await szczegoly(o.id)).osoby).toHaveLength(3);
    expect(s.skrzynka).toEqual([]);

    expect((await dostep(k)).status).toBe(200);
    const id = (await szczegoly(o.id)).osoby.find((x) => x.email === k.email)!.id;
    expect((await wywolaj('POST', `/osoby/${id}/cofnij`)).status).toBe(200);
    expect(await dostep(k)).toEqual({ status: 403, tresc: { kod: 'brak_dostepu', powod: 'cofniety' } });
    expect((await szczegoly(o.id)).jednostki[0]!.zajete).toBe(2);
    expect((await wywolaj('POST', '/osoby', czwarta)).status).toBe(201);
    expect(await wywolaj('POST', `/osoby/${id}/przywroc`)).toEqual({ status: 409, tresc: { kod: 'brak_stanowisk' } });
  });

  it('W-04/K5: większa liczba stanowisk obowiązuje od razu, a mniejsza niż liczba osób jest odrzucona', async () => {
    const o = await nowa({ jednostki: [{ nazwa: 'Urząd', stanowiska: 1 }] });
    const zapisz = (stanowiska: number, wersja: number) =>
      wywolaj('PUT', `/organizacje/${o.id}`, {
        ...dane({ nip: o.nip, jednostki: [{ id: o.jednostki[0]!.id, nazwa: 'Urząd', stanowiska }] }), wersja,
      });
    expect((await wywolaj('POST', '/osoby', osoba(o, 'k5-1@miasto.example'))).status).toBe(201);
    expect((await wywolaj('POST', '/osoby', osoba(o, 'k5-2@miasto.example'))).status).toBe(409);
    expect((await zapisz(2, 1)).status).toBe(200);
    expect((await wywolaj('POST', '/osoby', osoba(o, 'k5-2@miasto.example'))).status).toBe(201);
    expect(await zapisz(1, 2)).toEqual({ status: 409, tresc: { kod: 'osob_wiecej_niz_stanowisk' } });
  });

  it('powtórzona osoba i adres z innej organizacji dają 409, ten drugi z jej nazwą', async () => {
    const a = await nowa({ nazwa: 'Organizacja Pierwsza' });
    const b = await nowa();
    await wywolaj('POST', '/osoby', osoba(a, 'wspolna@miasto.example'));
    expect(await wywolaj('POST', '/osoby', osoba(a, 'wspolna@miasto.example'))).toEqual({
      status: 409, tresc: { kod: 'osoba_istnieje' },
    });
    expect(await wywolaj('POST', '/osoby', osoba(b, 'wspolna@miasto.example'))).toEqual({
      status: 409, tresc: { kod: 'osoba_w_innej_organizacji', szczegoly: 'Organizacja Pierwsza' },
    });
  });

  it('zmiana jednostki i roli osoby', async () => {
    const o = await nowa({ jednostki: [{ nazwa: 'Urząd', stanowiska: 3 }, { nazwa: 'Szkoła', stanowiska: 1 }] });
    const urzad = o.jednostki.find((j) => j.nazwa === 'Urząd')!.id;
    await wywolaj('POST', '/osoby', osoba(o, 'zmiana@miasto.example', { jednostka_id: urzad }));
    const { id } = (await szczegoly(o.id)).osoby[0]!;
    const szkola = o.jednostki.find((j) => j.nazwa === 'Szkoła')!.id;
    expect((await wywolaj('PUT', `/osoby/${id}`, { jednostka_id: szkola, rola: 'iod' })).status).toBe(200);
    expect((await szczegoly(o.id)).osoby[0]).toMatchObject({ jednostka_id: szkola, rola: 'iod' });
    const { wpisy } = (await wywolaj('GET', `/dziennik?organizacja=${o.id}`)).tresc as { wpisy: object[] };
    expect(wpisy[0]).toMatchObject({
      zdarzenie: 'osoba.zmiana', obiekt: 'Jan Testowy',
      przed: { jednostka: 'Urząd', rola: 'uzytkownik' }, po: { jednostka: 'Szkoła', rola: 'iod' },
    });
  });
});

describe('dziennik', () => {
  it('W-05/K6: zmiana stanowisk z 3 na 5 ma autora, czas i obie wartości', async () => {
    const o = await nowa({ nazwa: 'Gmina Dziennikowa' });
    const jednostki = [{ id: o.jednostki[0]!.id, nazwa: 'Urząd', stanowiska: 5 }];
    await wywolaj('PUT', `/organizacje/${o.id}`, { ...dane({ nazwa: o.nazwa, nip: o.nip, jednostki }), wersja: 1 });
    const { wpisy } = (await wywolaj('GET', `/dziennik?organizacja=${o.id}`)).tresc as { wpisy: { kiedy: string }[] };
    expect(wpisy[0]).toMatchObject({
      kto: 'Adam Przykładny', zdarzenie: 'jednostka.zapis', organizacja: 'Gmina Dziennikowa', obiekt: 'Urząd',
      przed: { nazwa: 'Urząd', stanowiska: 3 }, po: { nazwa: 'Urząd', stanowiska: 5 },
    });
    expect(Math.abs(Date.now() - new Date(wpisy[0]!.kiedy).getTime())).toBeLessThan(60_000);
  });

  it('dzieli wpisy na strony bez powtórzeń i luk', async () => {
    const o = await nowa();
    await s.sql(
      `insert into redacta.dziennik (zdarzenie, organizacja_id, po)
       select 'test', $1, jsonb_build_object('nr', nr) from generate_series(1, 60) as nr`,
      [o.id],
    );
    type Strona = { wpisy: { id: string }[]; dalej: string | null };
    const pierwsza = (await wywolaj('GET', `/dziennik?organizacja=${o.id}`)).tresc as unknown as Strona;
    expect(pierwsza.wpisy).toHaveLength(50);
    const druga = (await wywolaj('GET', `/dziennik?organizacja=${o.id}&przed=${pierwsza.dalej}`)).tresc as unknown as Strona;
    // 60 wpisów testu, organizacja i jednostka.
    expect(druga).toMatchObject({ dalej: null, wpisy: { length: 12 } });
    expect(new Set([...pierwsza.wpisy, ...druga.wpisy].map((w) => w.id)).size).toBe(62);
    expect((await wywolaj('GET', '/dziennik?przed=x')).status).toBe(422);
  });
});

describe('konta ISKT', () => {
  const konta = async () => (await wywolaj('GET', '/konta')).tresc as unknown as { id: string; email: string; role: string[] }[];

  it('ostatniego administratora nie można wyłączyć, a przy dwóch można', async () => {
    expect((await konta()).filter((k) => k.role.includes('administrator'))).toHaveLength(1);
    const zmien = (id: string, role: string[]) => wywolaj('PUT', `/konta/${id}`, { imie_nazwisko: 'Adam Przykładny', role });
    for (const role of [[], ['ekspert']]) {
      expect(await zmien(admin.id, role)).toEqual({ status: 409, tresc: { kod: 'ostatni_administrator' } });
    }
    const drugi = await kontoIskt(['administrator']);
    expect((await zmien(drugi.id, [])).status).toBe(200);
    expect((await wywolaj('GET', '/organizacje', undefined, drugi)).status).toBe(403);
    expect((await konta()).map((k) => k.id)).not.toContain(drugi.id);
  });

  it('nowe konto dostaje zaproszenie Supabase Auth i role, a istniejące same role', async () => {
    const tresc = { email: ' Ewa@Iskt.example ', imie_nazwisko: 'Ewa Próbna', role: ['ekspert'] };
    expect(await wywolaj('POST', '/konta', tresc)).toEqual({ status: 201, tresc: { zaproszenie: 'wyslane' } });
    expect(await konta()).toContainEqual({
      id: expect.any(String), email: 'ewa@iskt.example', imie_nazwisko: 'Ewa Próbna', role: ['ekspert'], potwierdzone: false,
    });
    const k = await s.konto({ jednostka: null });
    const istniejace = { ...tresc, email: k.email };
    expect((await wywolaj('POST', '/konta', istniejace)).tresc).toEqual({ zaproszenie: null });
    expect(await wywolaj('POST', '/konta', istniejace)).toEqual({ status: 409, tresc: { kod: 'osoba_istnieje' } });
  });

  it.each([
    [{ email: 'x' }, 'email'], [{ imie_nazwisko: 'x' }, 'imie_nazwisko'], [{ role: [] }, 'rola'], [{ role: ['szef'] }, 'rola'],
  ])('błędne konto %j daje 422 i nie wysyła zaproszenia', async (zmiany, kod) => {
    const tresc = { email: 'bledne@iskt.example', imie_nazwisko: 'Osoba Błędna', role: ['ekspert'], ...zmiany };
    expect(await wywolaj('POST', '/konta', tresc)).toEqual({ status: 422, tresc: { kod } });
    expect(await s.authAdmin.znajdz('bledne@iskt.example')).toBeUndefined();
  });
});

describe('zaproszenia i rejestracja razem', () => {
  const OBCE = 'haslo-obcej-osoby';
  const WLASNE = 'haslo-wlasciciela-adresu';
  const post = async (sciezka: string, tresc: object) => {
    const o = await s.wyslij('POST', sciezka, { tresc });
    return { status: o.status, tresc: (o.status === 204 ? null : await o.json()) as Record<string, unknown> | null };
  };
  const zarejestruj = (email: string, haslo = OBCE) =>
    post(SCIEZKI_KONTA.rejestracja, { imie_nazwisko: 'Jan Testowy', email, haslo, regulamin: true, klucz: `klucz-${haslo}` });
  const zapros = (email: string) =>
    wywolaj('POST', '/konta', { email, imie_nazwisko: 'Ewa Próbna', role: ['administrator', 'ekspert'] });
  const link = (email: string) => s.pocztaAuth.findLast((w) => w.rodzaj === 'zaproszenie' && w.email === email)!.token!;
  const zaloguj = (email: string, haslo: string) => post(SCIEZKI_SESJI.zaloguj, { email, haslo });
  /** „adres_niepotwierdzony” też oznaczałby, że hasło pasuje. */
  const obceNieDziala = async (email: string, moment: string) => {
    expect(await zaloguj(email, OBCE), moment).toEqual({ status: 400, tresc: { kod: 'zle_dane' } });
    const [u] = await s.sql('select encrypted_password = $2 as obce from auth.users where email = $1', [email, OBCE]);
    expect(u, moment).toEqual({ obce: false });
  };
  const KOD_WYSLANY = { status: 200, tresc: { stan: 'kod_wyslany' } };

  it('hasło obcej osoby nie działa w żadnym momencie: przed zaproszeniem, po nim i po kliknięciu linku', async () => {
    const email = 'przejete@iskt.example';
    expect(await zarejestruj(email)).toEqual(KOD_WYSLANY);
    expect(await zapros(email)).toEqual({ status: 201, tresc: { zaproszenie: 'wyslane' } });
    await obceNieDziala(email, 'po zaproszeniu');

    await s.sql("update auth.users set confirmation_sent_at = now() - interval '2 seconds' where email = $1", [email]);
    s.pocztaAuth.length = 1 + s.pocztaAuth.findIndex((w) => w.rodzaj === 'zaproszenie' && w.email === email);
    const wyslane = s.pocztaAuth.length;
    expect(await zarejestruj(email), 'ta sama odpowiedź API').toEqual(KOD_WYSLANY);
    expect(await post(SCIEZKI_KONTA.kod, { email })).toEqual(KOD_WYSLANY);
    expect(s.pocztaAuth, 'nowy kod unieważniłby link').toHaveLength(wyslane);
    await obceNieDziala(email, 'po ponownej rejestracji');

    expect((await s.auth.potwierdzLink('invite', link(email))).ok, 'link właściciela działa').toBe(true);
    await obceNieDziala(email, 'po kliknięciu linku');
    expect(await zarejestruj(email)).toEqual(KOD_WYSLANY);
    await obceNieDziala(email, 'po rejestracji na potwierdzony adres');
  });

  it('obca osoba rejestruje się dopiero po zaproszeniu, a właściciel ustawia hasło linkiem i ma role', async () => {
    const email = 'zaproszone@iskt.example';
    expect((await zapros(email)).status).toBe(201);
    expect(await zarejestruj(email)).toEqual(KOD_WYSLANY);
    await obceNieDziala(email, 'przed kliknięciem linku');
    expect((await post(SCIEZKI_KONTA.noweHaslo, { token: link(email), haslo: WLASNE, zaproszenie: true })).status).toBe(204);
    await obceNieDziala(email, 'po ustawieniu hasła');
    expect(await zaloguj(email, WLASNE)).toMatchObject({ status: 200, tresc: { role: ['administrator', 'ekspert'] } });
  });

  it('konto założone przez obcą osobę w trakcie zapraszania też traci jej hasło', async () => {
    const email = 'wyscig@iskt.example';
    const znajdz = s.authAdmin.znajdz;
    const podgladanie = vi.spyOn(s.authAdmin, 'znajdz').mockImplementationOnce(async (adres) => {
      const wynik = await znajdz(adres);
      podgladanie.mockRestore();
      await zarejestruj(email);
      return wynik;
    });
    expect((await zapros(email)).status).toBe(201);
    await obceNieDziala(email, 'po zaproszeniu');
    expect((await s.auth.potwierdzLink('invite', link(email))).ok).toBe(true);
    await obceNieDziala(email, 'po kliknięciu linku');
  });

  it.each(['app_metadata', 'email', 'password,app_metadata'])(
    'zaproszenie wysłane tuż przed zapisem pól %s przez rejestrację: hasło obcej osoby nie zostaje',
    async (pola) => {
      const email = `w-trakcie-${pola.length}@iskt.example`;
      await zarejestruj(email, 'pierwsze-haslo-obcej-osoby');
      const zmien = s.authAdmin.zmien;
      let raz = true;
      const podgladanie = vi.spyOn(s.authAdmin, 'zmien').mockImplementation(async (id, zmiana) => {
        if (raz && Object.keys(zmiana).join() === pola) {
          raz = false;
          expect((await zapros(email)).status).toBe(201);
        }
        return zmien(id, zmiana);
      });
      expect(await zarejestruj(email)).toEqual(KOD_WYSLANY);
      podgladanie.mockRestore();
      expect(raz).toBe(false);
      await obceNieDziala(email, 'po obu zapytaniach');
    },
  );

  it('rola nadana niepotwierdzonemu kontu po identyfikatorze też odbiera hasło z rejestracji', async () => {
    const email = 'po-id@iskt.example';
    await zarejestruj(email);
    const [u] = await s.sql<{ id: string }>('select id from auth.users where email = $1', [email]);
    expect((await wywolaj('PUT', `/konta/${u!.id}`, { imie_nazwisko: 'Ewa Próbna', role: ['ekspert'] })).status).toBe(200);
    await obceNieDziala(email, 'po nadaniu roli');
    expect(await zarejestruj(email)).toEqual(KOD_WYSLANY);
    await obceNieDziala(email, 'po ponownej rejestracji');
  });

  it('gdy zaproszenie nie wyszło, właściciel adresu może się zarejestrować', async () => {
    const email = 'bez-zaproszenia@iskt.example';
    vi.spyOn(s.authAdmin, 'zapros').mockResolvedValueOnce({ ok: false, status: 429, kod: 'over_email_send_rate_limit' });
    expect((await zapros(email)).status).toBe(503);
    expect(await zarejestruj(email, WLASNE)).toEqual(KOD_WYSLANY);
    const sesja = await post(SCIEZKI_KONTA.potwierdz, { email, kod: KOD_REJESTRACJI, klucz: `klucz-${WLASNE}` });
    expect(sesja).toMatchObject({ status: 200, tresc: { role: [] } });
    expect((await zaloguj(email, WLASNE)).status).toBe(200);
  });

  it('link z zaproszenia osoby wypełnia formularz, a po rejestracji i kodzie osoba ma dostęp', async () => {
    const o = await nowa({ nazwa: 'Gmina Zapraszająca' });
    await wywolaj('PUT', `/organizacje/${o.id}/licencja`, await licencja());
    const email = 'z-linku@miasto.example';
    expect((await wywolaj('POST', '/osoby', osoba(o, email))).tresc).toEqual({ zaproszenie: 'wyslane' });
    // Ten sam odczyt co w apps/www/src/pages/rejestracja.astro.
    const adres = new URL(/https:\S+$/.exec(s.skrzynka[0]!.tekst)![0]);
    expect(adres.pathname).toBe('/rejestracja');
    const token = new URLSearchParams(adres.hash.slice(1)).get('zaproszenie');
    expect(await post(SCIEZKI_KONTA.zaproszenie, { token })).toEqual({
      status: 200, tresc: { email, imie_nazwisko: 'Jan Testowy', organizacja: 'Gmina Zapraszająca' },
    });
    expect(await zarejestruj(email, WLASNE)).toEqual(KOD_WYSLANY);
    const sesja = await post(SCIEZKI_KONTA.potwierdz, { email, kod: KOD_REJESTRACJI, klucz: `klucz-${WLASNE}` });
    const dane = await s.wyslij('GET', SCIEZKI_KONTA.konto, { token: sesja.tresc!.token as string });
    expect(await dane.json()).toMatchObject({ dostep: { stan: 'aktywna', organizacja: 'Gmina Zapraszająca' } });
  });
});

it('log zmian ma typ i identyfikator, bez nazw, adresów i NIP-u', async () => {
  const o = await nowa({ nazwa: 'Gmina Tajna' });
  await wywolaj('POST', '/osoby', osoba(o, 'tajna@miasto.example', { imie_nazwisko: 'Tajna Osoba' }));
  await wywolaj('POST', `/organizacje/${o.id}/blokada`, { powod: 'Tajny powód' });
  const wpisy = log.map((w) => JSON.parse(w) as { zdarzenie: string; powod?: string; obiekt?: string });
  expect(wpisy).toContainEqual({ zdarzenie: 'admin.zmiana', id: expect.any(String), powod: 'organizacja', obiekt: o.id });
  expect(log.join()).not.toMatch(/tajn/i);
  expect(log.join()).not.toContain(o.nip);
});
