/** Oczekujące na dostęp w panelu ISKT (W-23/K1–K4, K6–K8) na prawdziwych migracjach. */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import listaPrzykladowa from '../../../../packages/silnik/dane/lista-przykladowa.json';
import {
  czyOczekujacy, KONTRAKT_ODRZUCENIA, KONTRAKT_PRZYPISANIA, KONTRAKT_WIADOMOSCI, SCIEZKA_OCZEKUJACYCH, SCIEZKA_UPRAWNIEN,
  SCIEZKI_DOSTEPU, SCIEZKI_KONTA, sciezkaOdrzucenia, sciezkaPrzypisania, sciezkaWiadomosci, ZGODY_DEMO, type Oczekujacy,
  type OrganizacjaNaLiscie,
} from '../../../../packages/kontrakt/src/index.ts';
import { utworzApi } from '../app.ts';
import { CZAS_STARTU, JEDNOSTKA_A, ORGANIZACJA_A, utworzStanowisko, type Stanowisko } from '../testy/stanowisko.ts';

const IMIE = 'Maria Przykładna';
type Konto = Awaited<ReturnType<Stanowisko['zalogowany']>>;

let s: Stanowisko;
let api: ReturnType<typeof utworzApi>;
let admin: Konto;
const log: string[] = [];
const byly = { przypisz: new Set<string>(), odrzuc: new Set<string>(), wiadomosc: new Set<string>() };

beforeAll(async () => {
  s = await utworzStanowisko();
  api = utworzApi({ ...s.zaleznosci, kluczHmac: 'a1'.repeat(32) });
  admin = await s.kontoIskt(['administrator']);
}, CZAS_STARTU);
afterAll(() => s?.zamknij());
beforeEach(async () => {
  vi.restoreAllMocks();
  log.length = 0;
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void log.push(a.map(String).join(' ')));
  }
  s.awaria.poczta = false;
  s.skrzynka.length = 0;
  // Każdy test zaczyna z pustą listą oczekujących i jedną opublikowaną listą kontrolną.
  await s.sql("delete from auth.users where email like '%@gmina.example' and id <> $1", [admin.id]);
  await s.sql("update redacta.wersje_list set stan = 'wycofana' where stan = 'opublikowana'");
  await wydaj();
});

let wydan = 0;
const wydaj = () =>
  s.sql(
    `insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
     values ('umowa_powierzenia', $1, 'opublikowana', $2::text::jsonb, now() - interval '1 hour')`,
    [`9.${(wydan += 1)}`, JSON.stringify(listaPrzykladowa)],
  );

async function wywolaj<T = Record<string, unknown>>(metoda: string, sciezka: string, tresc?: unknown, kto: Partial<Konto> = admin) {
  const o = await api.request(sciezka, {
    method: metoda,
    headers: {
      ...(kto.token ? { authorization: `Bearer ${kto.token}` } : {}),
      ...(kto.urzadzenie ? { 'x-redacta-urzadzenie': kto.urzadzenie } : {}),
      ...(tresc === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(tresc === undefined ? {} : { body: JSON.stringify(tresc) }),
  });
  const tekst = await o.text();
  const dane = (tekst ? JSON.parse(tekst) : null) as T;
  const czynnosc = sciezka.split('/').at(-1)!;
  if (czynnosc in byly) {
    byly[czynnosc as keyof typeof byly].add(o.ok ? String(o.status) : `${o.status} ${(dane as { kod: string }).kod}`);
  }
  return { status: o.status, dane };
}

const lista = async () => {
  const { status, dane } = await wywolaj<Oczekujacy[]>('GET', SCIEZKA_OCZEKUJACYCH);
  expect(status).toBe(200);
  expect(czyOczekujacy(dane)).toBe(true);
  return dane;
};
const naLiscie = async () => (await lista()).map((o) => o.konto);

async function osoba(prosba?: object) {
  const k = await s.zalogowany({ jednostka: null });
  await s.sql('insert into redacta.konta (user_id, imie_nazwisko) values ($1, $2)', [k.id, IMIE]);
  if (prosba) expect((await wywolaj('POST', SCIEZKI_DOSTEPU.prosba, prosba, k)).status).toBe(200);
  return k;
}
const wlaczDemo = async (k: Konto) =>
  expect((await wywolaj('POST', SCIEZKI_DOSTEPU.demo, { zgody: ZGODY_DEMO }, k)).status).toBe(200);
const uprawnienia = async (k: Konto) => (await wywolaj('GET', SCIEZKA_UPRAWNIEN, undefined, k)).dane;
const moje = async (k: Konto) => (await wywolaj('GET', SCIEZKI_KONTA.konto, undefined, k)).dane;

let numer = 0;
/** Kolejny poprawny NIP. */
function nip(): string {
  for (;;) {
    const cyfry = String(526_000_000 + (numer += 1));
    const kontrolna = [6, 5, 7, 2, 3, 4, 5, 6, 7].reduce((suma, w, i) => suma + w * Number(cyfry[i]), 0) % 11;
    if (kontrolna < 10) return `${cyfry}${kontrolna}`;
  }
}
const PROSBA = { organizacja: 'Gmina Wzorcowa', rodzaj: 'samorzad', nip: null };
const nowa = (zmiany: object = {}) => ({
  rola: 'uzytkownik',
  nowa: { nazwa: 'Gmina Wzorcowa', typ: 'samorzad', nip: nip(), jednostka: 'Urząd Gminy', stanowiska: 3, ...zmiany },
});
const przypisz = (k: { id: string }, tresc: unknown) => wywolaj('POST', sciezkaPrzypisania(k.id), tresc);
const odrzuc = (k: { id: string }) => wywolaj('POST', sciezkaOdrzucenia(k.id));
const ponow = (k: { id: string }) => wywolaj('POST', sciezkaWiadomosci(k.id));

const dzien = async (dni: number) =>
  (await s.sql<{ d: string }>("select ((now() at time zone 'Europe/Warsaw')::date + $1::int)::text as d", [dni]))[0]!.d;
/** Wszystko, co zmienia przypisanie; do porównania przed i po. */
const migawka = async () => ({
  organizacje: await s.sql('select id, nazwa, wersja from redacta.organizacje order by id'),
  licencje: await s.sql('select * from redacta.licencje order by organizacja_id'),
  jednostki: await s.sql('select * from redacta.jednostki order by id'),
  osoby: await s.sql('select * from redacta.osoby order by id'),
  prosby: await s.sql('select * from redacta.prosby_o_dostep order by id'),
  dziennik: await s.sql('select id from redacta.dziennik order by id'),
});
const zdarzenia = () => log.map((w) => (JSON.parse(w) as { zdarzenie: string }).zdarzenie).filter((z) => /^(oczekujace|admin)\./.test(z));

describe('lista (W-23/K1, K8)', () => {
  it('dwa konta bez dostępu: dane, czas oczekiwania i najdłużej czekający pierwszy', async () => {
    const bezWyboru = await osoba();
    const zProsba = await osoba({ ...PROSBA, nip: '1234563218' });
    await s.sql("update redacta.prosby_o_dostep set zlozono = now() - interval '3 days' where user_id = $1", [zProsba.id]);
    // Tych nie ma na liście: konto ISKT, konto niepotwierdzone i osoba z dostępem.
    await s.kontoIskt(['ekspert']);
    const niepotwierdzone = await s.konto({ jednostka: null, potwierdzone: false });
    await s.sql('insert into redacta.konta (user_id, imie_nazwisko) values ($1, $2)', [niepotwierdzone.id, IMIE]);
    await s.zalogowany({ jednostka: JEDNOSTKA_A });

    const wynik = await lista();
    expect(wynik).toEqual([
      {
        konto: zProsba.id, imie_nazwisko: IMIE, email: zProsba.email, od: expect.any(String), ma_demo: false,
        prosba: { ...PROSBA, nip: '1234563218', organizacja_id: null },
      },
      { konto: bezWyboru.id, imie_nazwisko: IMIE, email: bezWyboru.email, od: expect.any(String), ma_demo: false, prosba: null },
    ]);
    expect(Math.round((Date.now() - Date.parse(wynik[0]!.od)) / 86_400_000)).toBe(3);
  });

  it('NIP istniejącego klienta wskazuje go w podpowiedzi', async () => {
    const zajety = nip();
    const pierwsza = await osoba(PROSBA);
    const { dane } = await przypisz(pierwsza, nowa({ nip: zajety }));
    await osoba({ ...PROSBA, nip: zajety });
    expect((await lista())[0]!.prosba!.organizacja_id).toBe(dane.organizacja_id);
  });

  it('demo bez prośby nie czeka, a z prośbą zostaje na liście jako „ma demo”', async () => {
    const [bezProsby, zProsba] = [await osoba(), await osoba(PROSBA)];
    await wlaczDemo(bezProsby);
    await wlaczDemo(zProsba);
    expect((await lista()).map((o) => [o.konto, o.ma_demo])).toEqual([[zProsba.id, true]]);
  });

  it('K7: prośba po 90 dniach znika, a odrzucona osoba wraca jako konto bez wyboru', async () => {
    const [czekala, odrzucona] = [await osoba(PROSBA), await osoba(PROSBA)];
    expect((await odrzuc(odrzucona)).status).toBe(204);
    expect(await naLiscie()).toEqual([czekala.id]);
    await s.sql(
      `update redacta.prosby_o_dostep set zlozono = now() - interval '91 days',
         rozpatrzono = case when stan = 'czeka' then null else now() - interval '91 days' end`,
    );
    const wynik = await lista();
    expect(wynik.map((o) => o.konto).sort()).toEqual([czekala.id, odrzucona.id].sort());
    expect(wynik.map((o) => o.prosba)).toEqual([null, null]);
    expect(await odrzuc(odrzucona), 'bez prośby nie ma czego odrzucić').toEqual({ status: 409, dane: { kod: 'juz_rozpatrzona' } });
  });
});

describe('przypisanie (W-23/K2, K3)', () => {
  it('nowa organizacja: demo na 14 dni ze wszystkimi listami, wpis w dzienniku, wiadomość i dostęp w Wordzie', async () => {
    const k = await osoba(PROSBA);
    const tresc = nowa();
    const { status, dane } = await przypisz(k, tresc);
    expect({ status, dane }).toEqual({
      status: 200,
      dane: { organizacja_id: expect.any(String), stan: 'probna', wazna_do: await dzien(14), wyslano: true },
    });
    expect(await naLiscie()).toEqual([]);

    const org = [dane.organizacja_id];
    expect(await s.sql('select nazwa, typ, nip from redacta.organizacje where id = $1', org)).toEqual([
      { nazwa: 'Gmina Wzorcowa', typ: 'samorzad', nip: tresc.nowa.nip },
    ]);
    expect(await s.sql('select nazwa, stanowiska from redacta.jednostki where organizacja_id = $1', org)).toEqual([
      { nazwa: 'Urząd Gminy', stanowiska: 3 },
    ]);
    expect(await s.sql('select rodzaj, wazna_od::text, wazna_do::text, listy from redacta.licencje where organizacja_id = $1', org)).toEqual([
      { rodzaj: 'pokazowa', wazna_od: await dzien(0), wazna_do: await dzien(14), listy: ['umowa_powierzenia'] },
    ]);
    expect(await s.sql('select user_id, rola, stan from redacta.osoby where organizacja_id = $1', org)).toEqual([
      { user_id: k.id, rola: 'uzytkownik', stan: 'aktywna' },
    ]);
    expect(await s.sql("select kto from redacta.dziennik where organizacja_id = $1 and zdarzenie = 'oczekujace.przypisanie'", org)).toEqual([
      { kto: admin.id },
    ]);

    // Te same trasy, z których korzysta panel w Wordzie na potwierdzonym komputerze.
    expect(await uprawnienia(k)).toMatchObject({ stan: 'probna', plan: 'pokazowy', organizacja: 'Gmina Wzorcowa', listy: ['umowa_powierzenia'] });
    expect((await wywolaj('GET', '/api/listy', undefined, k)).status).toBe(200);
    expect(s.skrzynka).toHaveLength(1);
    expect(s.skrzynka[0]).toMatchObject({ do: k.email, temat: 'Masz dostęp do Redacty' });
    expect(zdarzenia()).toEqual(['oczekujace.przypisano']);
  });

  it('bez wiadomości dostęp i tak działa, a ponowienie wysyła samą wiadomość', async () => {
    const k = await osoba(PROSBA);
    s.awaria.poczta = true;
    const { status, dane } = await przypisz(k, nowa());
    expect([status, dane.wyslano]).toEqual([200, false]);
    expect(await uprawnienia(k)).toMatchObject({ stan: 'probna', organizacja: 'Gmina Wzorcowa' });
    expect(zdarzenia()).toEqual(['oczekujace.poczta_blad']);

    const przed = await migawka();
    expect(await ponow(k)).toEqual({ status: 200, dane: { wyslano: false } });
    s.awaria.poczta = false;
    expect(await ponow(k)).toEqual({ status: 200, dane: { wyslano: true } });
    expect(s.skrzynka.map((w) => [w.do, w.temat])).toEqual([[k.email, 'Masz dostęp do Redacty']]);
    expect(await migawka()).toEqual(przed);
  });

  it('ponowienie nie wysyła do osób, które nie dostały dostępu z „Oczekujących” albo już go nie mają', async () => {
    const [czeka, demo, zListy, cofnieta] = [
      await osoba(PROSBA), await osoba(), await s.zalogowany({ jednostka: JEDNOSTKA_A }), await osoba(PROSBA),
    ];
    await wlaczDemo(demo);
    await przypisz(cofnieta, nowa());
    await s.sql("update redacta.osoby set stan = 'cofnieta' where user_id = $1", [cofnieta.id]);
    s.skrzynka.length = 0;
    for (const id of [czeka.id, demo.id, zListy.id, cofnieta.id, randomUUID(), 'x']) {
      expect(await ponow({ id })).toEqual({ status: 404, dane: { kod: 'nie_znaleziono' } });
    }
    expect(s.skrzynka).toEqual([]);
  });

  it('R4: istniejąca organizacja przyjmuje osobę bez zmiany licencji, a osoba ma wybraną rolę', async () => {
    const licencja = () => s.sql('select * from redacta.licencje where organizacja_id = $1', [ORGANIZACJA_A]);
    await s.sql('update redacta.jednostki set stanowiska = 1000 where id = $1', [JEDNOSTKA_A]);
    const przed = await licencja();
    const k = await osoba();
    const { status, dane } = await przypisz(k, { rola: 'iod', jednostka_id: JEDNOSTKA_A });
    expect(status).toBe(200);
    expect(dane).toMatchObject({ organizacja_id: ORGANIZACJA_A, stan: 'aktywna', wyslano: true });
    expect(await licencja()).toEqual(przed);
    expect(await s.sql('select rola, jednostka_id from redacta.osoby where user_id = $1', [k.id])).toEqual([
      { rola: 'iod', jednostka_id: JEDNOSTKA_A },
    ]);
  });

  it.each([
    ['szkic', "update redacta.licencje set wazna_od = wazna_od + 1 where organizacja_id = $1"],
    [
      'wygasla',
      'update redacta.licencje set wazna_od = wazna_od - 20, wazna_do = wazna_do - 20, pokaz_od = pokaz_od - 20 where organizacja_id = $1',
    ],
    ['zablokowana', "insert into redacta.blokady (organizacja_id, powod) values ($1, 'Powód testowy')"],
  ])('E-005: licencja „%s” nie daje dostępu, więc przypisanie i ponowienie nie wysyłają wiadomości', async (stan, zmiana) => {
    const [pierwsza, druga] = [await osoba(PROSBA), await osoba(PROSBA)];
    const organizacja_id = (await przypisz(pierwsza, nowa())).dane.organizacja_id;
    const [j] = await s.sql<{ id: string }>('select id from redacta.jednostki where organizacja_id = $1', [organizacja_id]);
    await s.sql(zmiana, [organizacja_id]);
    s.skrzynka.length = 0;
    log.length = 0;

    const { status, dane } = await przypisz(druga, { rola: 'uzytkownik', jednostka_id: j!.id });
    expect({ status, dane }).toMatchObject({ status: 200, dane: { organizacja_id, stan, wyslano: false } });
    expect(await s.sql('select stan, jednostka_id from redacta.osoby where user_id = $1', [druga.id])).toEqual([
      { stan: 'aktywna', jednostka_id: j!.id },
    ]);
    expect(await naLiscie()).toEqual([]);
    expect(zdarzenia(), 'to nie jest awaria poczty').toEqual(['oczekujace.przypisano']);
    // Także osoba przypisana, gdy licencja jeszcze działała.
    for (const k of [druga, pierwsza]) expect(await ponow(k)).toEqual({ status: 404, dane: { kod: 'nie_znaleziono' } });
    expect(s.skrzynka).toEqual([]);
  });

  it('E-005: zaległa płatność nadal daje dostęp, więc wiadomość wychodzi', async () => {
    const [pierwsza, druga] = [await osoba(PROSBA), await osoba(PROSBA)];
    const { dane } = await przypisz(pierwsza, nowa());
    const [j] = await s.sql<{ id: string }>('select id from redacta.jednostki where organizacja_id = $1', [dane.organizacja_id]);
    await s.sql(
      `update redacta.licencje set rodzaj = 'aktywna', umowa_data = wazna_od - 20, wazna_od = wazna_od - 20, wazna_do = wazna_do - 20
       where organizacja_id = $1`,
      [dane.organizacja_id],
    );
    s.skrzynka.length = 0;
    expect((await przypisz(druga, { rola: 'uzytkownik', jednostka_id: j!.id })).dane).toMatchObject({ stan: 'zalegla_platnosc', wyslano: true });
    expect(await ponow(druga)).toEqual({ status: 200, dane: { wyslano: true } });
    expect(s.skrzynka).toHaveLength(2);
  });

  it('K3: brak wolnego stanowiska daje 409, a osoba zostaje na liście', async () => {
    const [pierwsza, druga] = [await osoba(PROSBA), await osoba(PROSBA)];
    const { dane } = await przypisz(pierwsza, nowa({ stanowiska: 1 }));
    const [j] = await s.sql<{ id: string }>('select id from redacta.jednostki where organizacja_id = $1', [dane.organizacja_id]);
    s.skrzynka.length = 0;
    const przed = await migawka();
    expect(await przypisz(druga, { rola: 'uzytkownik', jednostka_id: j!.id })).toEqual({ status: 409, dane: { kod: 'brak_stanowisk' } });
    expect(await naLiscie()).toEqual([druga.id]);
    expect(await migawka()).toEqual(przed);
    expect(s.skrzynka).toEqual([]);
  });

  it.each([
    [{ rola: 'uzytkownik' }, 422, 'organizacja'],
    [{ ...nowa(), jednostka_id: JEDNOSTKA_A }, 422, 'organizacja'],
    [[], 422, 'niepoprawne_dane'],
    [{ ...nowa(), limit: 5 }, 422, 'niepoprawne_dane'],
    [nowa({ inne: 1 }), 422, 'niepoprawne_dane'],
    [{ rola: 'uzytkownik', nowa: null }, 422, 'niepoprawne_dane'],
    [nowa({ nazwa: '' }), 422, 'nazwa'],
    [nowa({ nazwa: 'Gmina\0' }), 422, 'nazwa'],
    [nowa({ typ: 'osoba' }), 422, 'typ'],
    [nowa({ nip: '' }), 422, 'nip'],
    [nowa({ nip: '1234563219' }), 422, 'nip'],
    [nowa({ jednostka: '' }), 422, 'jednostka'],
    [nowa({ stanowiska: null }), 422, 'stanowiska'],
    [nowa({ stanowiska: 0 }), 422, 'stanowiska'],
    [{ ...nowa(), rola: 'administrator' }, 422, 'rola'],
    [{ rola: 'uzytkownik', jednostka_id: 'x' }, 422, 'niepoprawne_dane'],
    [{ rola: 'uzytkownik', jednostka_id: randomUUID() }, 404, 'nie_znaleziono'],
  ])('%j daje %i %s i niczego nie zapisuje', async (tresc, status, kod) => {
    const k = await osoba(PROSBA);
    const przed = await migawka();
    expect(await przypisz(k, tresc)).toEqual({ status, dane: { kod } });
    expect(await migawka()).toEqual(przed);
    expect(await naLiscie()).toEqual([k.id]);
  });

  it('zajęty NIP, osoba indywidualna i brak opublikowanej listy dają 409 bez organizacji w połowie', async () => {
    const [pierwsza, druga, demo] = [await osoba(PROSBA), await osoba(PROSBA), await osoba()];
    const zajety = nip();
    await przypisz(pierwsza, nowa({ nip: zajety }));
    await wlaczDemo(demo);
    const [j] = await s.sql<{ jednostka_id: string }>('select jednostka_id from redacta.osoby where user_id = $1', [demo.id]);
    const przed = await migawka();
    expect((await przypisz(druga, nowa({ nip: zajety }))).dane).toEqual({ kod: 'nip_istnieje' });
    expect((await przypisz(druga, { rola: 'uzytkownik', jednostka_id: j!.jednostka_id })).dane).toEqual({ kod: 'osoba_indywidualna' });
    await s.sql("update redacta.wersje_list set stan = 'wycofana' where stan = 'opublikowana'");
    expect((await przypisz(druga, nowa())).dane).toEqual({ kod: 'brak_list' });
    expect(await migawka()).toEqual(przed);
  });

  it('dwóch administratorów: udaje się pierwszy, a usunięte konto niczego nie tworzy', async () => {
    const k = await osoba(PROSBA);
    expect((await przypisz(k, nowa())).status).toBe(200);
    const przed = await migawka();
    expect(await przypisz(k, nowa())).toEqual({ status: 409, dane: { kod: 'juz_rozpatrzona' } });
    expect(await odrzuc(k)).toEqual({ status: 409, dane: { kod: 'juz_rozpatrzona' } });
    for (const id of [randomUUID(), 'x']) {
      expect(await przypisz({ id }, nowa())).toEqual({ status: 404, dane: { kod: 'nie_znaleziono' } });
      expect(await odrzuc({ id })).toEqual({ status: 404, dane: { kod: 'nie_znaleziono' } });
    }
    expect(await migawka()).toEqual(przed);
  });
});

describe('odrzucenie i demo (W-23/K4, K8)', () => {
  it('odrzucona osoba znika z listy, widzi odmowę i może poprosić ponownie', async () => {
    const k = await osoba(PROSBA);
    expect(await odrzuc(k)).toEqual({ status: 204, dane: null });
    expect(await naLiscie()).toEqual([]);
    expect(await moje(k)).toMatchObject({ prosba: { stan: 'odrzucona' }, dostep: { stan: 'czeka' } });
    expect(s.skrzynka, 'odrzucenie bez wiadomości').toEqual([]);
    expect(await s.sql("select kto from redacta.dziennik where zdarzenie = 'oczekujace.odrzucenie' order by id desc limit 1")).toEqual([{ kto: admin.id }]);
    expect((await wywolaj('POST', SCIEZKI_DOSTEPU.prosba, PROSBA, k)).status).toBe(200);
    expect(await naLiscie()).toEqual([k.id]);
  });

  it('osoba z demo: po odrzuceniu zachowuje demo, a po przypisaniu ma dostęp organizacji', async () => {
    const k = await osoba(PROSBA);
    await wlaczDemo(k);
    expect((await odrzuc(k)).status).toBe(204);
    expect(await naLiscie()).toEqual([]);
    expect(await uprawnienia(k)).toMatchObject({ plan: 'demo' });

    await wywolaj('POST', SCIEZKI_DOSTEPU.prosba, PROSBA, k);
    expect((await przypisz(k, nowa())).status).toBe(200);
    expect(await naLiscie()).toEqual([]);
    expect(await uprawnienia(k)).toMatchObject({ plan: 'pokazowy', organizacja: 'Gmina Wzorcowa' });
  });
});

it('W-23/K5: klient indywidualny ma na liście nazwisko i postęp, a po przejściu do organizacji znika', async () => {
  const k = await osoba(PROSBA);
  await wlaczDemo(k);
  const [o] = await s.sql<{ id: string }>('select organizacja_id as id from redacta.osoby where user_id = $1', [k.id]);
  await s.sql('insert into redacta.uzycia_demo (organizacja_id, sprawdzenie_id) values ($1, gen_random_uuid())', [o!.id]);
  const klient = async () =>
    (await wywolaj<OrganizacjaNaLiscie[]>('GET', '/api/admin/organizacje')).dane.filter((x) => x.id === o!.id);
  expect(await klient()).toEqual([{
    id: o!.id, nazwa: IMIE, typ: 'osoba', jednostki: 1, stanowiska: 1, osoby: 1, stan: 'probna', wazna_do: null,
    demo: { wykorzystane: 1, limit: 5 },
  }]);
  expect((await wywolaj('GET', `/api/admin/organizacje/${o!.id}`)).dane).toMatchObject({
    nazwa: IMIE, typ: 'osoba', nip: null, demo: { wykorzystane: 1, limit: 5 }, licencja: { rodzaj: 'demo' }, osoby: [{ email: k.email }],
  });
  await przypisz(k, nowa());
  expect(await klient()).toEqual([]);
});

it('W-23/K6: ekspert, użytkownik, sesja bez kodu i brak sesji dostają odmowę bez danych', async () => {
  const k = await osoba(PROSBA);
  const przed = await migawka();
  const kto: [Partial<Konto>, number, string][] = [
    [await s.kontoIskt(['ekspert', 'zatwierdzajacy']), 403, 'brak_roli'],
    [await s.zalogowany({ jednostka: JEDNOSTKA_A }), 403, 'brak_drugiego_skladnika'],
    [await s.kontoIskt(['administrator'], false), 403, 'brak_drugiego_skladnika'],
    [{}, 401, 'brak_sesji'],
  ];
  const osoby = await s.sql('select id from redacta.osoby');
  for (const [konto, status, kod] of kto) {
    for (const [metoda, sciezka, tresc] of [
      ['GET', SCIEZKA_OCZEKUJACYCH, undefined], ['POST', sciezkaPrzypisania(k.id), nowa()],
      ['POST', sciezkaOdrzucenia(k.id), undefined], ['POST', sciezkaWiadomosci(k.id), undefined],
    ] as const) {
      expect(await wywolaj(metoda, sciezka, tresc, konto), `${kod} ${sciezka}`).toEqual({ status, dane: { kod } });
    }
  }
  expect(await s.sql('select id from redacta.osoby')).toEqual(osoby);
  expect((await migawka()).prosby).toEqual(przed.prosby);
  expect(s.skrzynka).toEqual([]);
});

it('awaria daje 5xx, a logi nie mają danych osobowych', async () => {
  const k = await osoba({ ...PROSBA, nip: '1234563218' });
  s.awaria.poczta = true;
  await przypisz(k, nowa({ stanowiska: 0 }));
  s.awaria.limit = true;
  for (const o of [await przypisz(k, nowa()), await odrzuc(k), await ponow(k)]) {
    expect(o).toEqual({ status: 503, dane: { kod: 'auth_niedostepne' } });
  }
  s.awaria.limit = false;
  await przypisz(k, nowa());
  await ponow(k);
  const baza = vi.spyOn(s.zaleznosci.baza, 'jakoOsoba').mockRejectedValue(new Error(`awaria ${k.email}`));
  for (const o of [await przypisz(k, nowa()), await odrzuc(k), await ponow(k)]) expect(o.dane.kod).toBe('blad_serwera');
  baza.mockRestore();
  expect(log.length).toBeGreaterThan(0);
  for (const t of [k.email, IMIE, 'Gmina Wzorcowa', '1234563218', k.token]) expect(log.join('\n')).not.toContain(t);
});

// Ostatni: korzysta z odpowiedzi zebranych przez wszystkie testy pliku. Wygaśnięcie sesji sprawdza sesja.test.ts.
it.each([
  ['przypisz', KONTRAKT_PRZYPISANIA], ['odrzuc', KONTRAKT_ODRZUCENIA], ['wiadomosc', KONTRAKT_WIADOMOSCI],
] as const)('%s: każdy sukces i każdy kod odmowy z kontraktu ma test', (czynnosc, kontrakt) => {
  const kody = Object.entries(kontrakt.bledy).flatMap(([status, k]) => k.map((kod: string) => `${status} ${kod}`));
  const oczekiwane = [...kontrakt.sukces.map(String), ...kody].filter((k) => k !== '401 sesja_wygasla');
  expect([...byly[czynnosc]].sort()).toEqual(oczekiwane.sort());
});
