/** Zapisy na start (W-24/K2–K4, K6–K8) na prawdziwych migracjach. */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  czyListaZapisow, KONTRAKT_LISTY_ZAPISOW, KONTRAKT_MOJEGO_ZAPISU, KONTRAKT_TOKENU_ZAPISU, KONTRAKT_USUNIECIA_ZAPISU,
  KONTRAKT_ZAPISU_NA_START, SCIEZKA_LISTY_ZAPISOW, SCIEZKA_PLIKU_ZAPISOW, SCIEZKI_DOSTEPU, SCIEZKI_KONTA, SCIEZKI_ZAPISOW,
  sciezkaZapisu, ZGODY_DEMO, type ZapisNaStart,
} from '../../../../packages/kontrakt/src/index.ts';
import { utworzApi } from '../app.ts';
import { CZAS_STARTU, JEDNOSTKA_A, utworzStanowisko, type Stanowisko } from '../testy/stanowisko.ts';
import { plikCsv } from './zapisy.ts';

type Konto = Awaited<ReturnType<Stanowisko['zalogowany']>>;

let s: Stanowisko;
let api: ReturnType<typeof utworzApi>;
let admin: Konto;
const log: string[] = [];
const byly: Record<string, Set<string>> = {};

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
  Object.assign(s.awaria, { poczta: false, limit: false });
  s.skrzynka.length = 0;
  await s.sql('delete from redacta.zapisy_na_start');
  await s.sql('delete from redacta.proby_logowania');
});

async function wywolaj<T = Record<string, unknown>>(
  metoda: string, sciezka: string, tresc?: unknown, kto: Partial<Konto> = {}, przez = api,
) {
  const o = await przez.request(sciezka, {
    method: metoda,
    headers: {
      ...(kto.token ? { authorization: `Bearer ${kto.token}` } : {}),
      ...(tresc === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(tresc === undefined ? {} : { body: JSON.stringify(tresc) }),
  });
  const surowe = await o.text();
  const dane = (surowe && !o.headers.get('content-type')?.startsWith('text/csv') ? JSON.parse(surowe) : null) as T;
  const trasa = `${metoda} ${sciezka.replace(/zapisy\/[^/]*-.*$/, 'zapisy/:id')}`;
  (byly[trasa] ??= new Set()).add(o.ok ? String(o.status) : `${o.status} ${(dane as { kod: string }).kod}`);
  return { status: o.status, dane, surowe, naglowki: o.headers };
}

const nowyAdres = () => `zapis-${randomUUID()}@zapis.example`;
const formularz = (email: string, zmiany: object = {}) => ({
  email, organizacja: 'Gmina Wzorcowa', miejsce: 'urzad', prezentacja: true, strona: '/umowa-powierzenia-rodo', ...zmiany,
});
const zapisz = (email: string, zmiany?: object) => wywolaj('POST', SCIEZKI_ZAPISOW.zapis, formularz(email, zmiany));
const potwierdz = (token: unknown) => wywolaj('POST', SCIEZKI_ZAPISOW.potwierdz, { token });
const wypisz = (dane: object) => wywolaj('POST', SCIEZKI_ZAPISOW.wypisz, dane);
const lista = async () => (await wywolaj<ZapisNaStart[]>('GET', SCIEZKA_LISTY_ZAPISOW, undefined, admin)).dane;
const wBazie = () => s.sql<{ email: string; potwierdzono: Date | null }>('select * from redacta.zapisy_na_start order by email');
const zdarzenia = () => log.map((w) => (JSON.parse(w) as { zdarzenie: string }).zdarzenie).filter((z) => z.startsWith('zapis.'));

/** Tokeny z ostatniej wiadomości, tak jak dostaje je osoba. */
function linki() {
  const { tekst } = s.skrzynka.at(-1)!;
  const [, id, token] = /\/zapis\/wypisz#id=([\w-]+)&token=(\w+)/.exec(tekst)!;
  return { potwierdzenie: /\/zapis\/potwierdz#token=(\w+)/.exec(tekst)?.[1], wypisanie: { id: id!, token: token! } };
}
async function potwierdzony(email = nowyAdres()) {
  await zapisz(email);
  const l = linki();
  expect((await potwierdz(l.potwierdzenie)).status).toBe(200);
  return { email, ...l };
}
async function osobaZDemo() {
  const k = await s.zalogowany({ jednostka: null });
  await s.sql("insert into redacta.konta (user_id, imie_nazwisko) values ($1, 'Maria Przykładna')", [k.id]);
  expect((await wywolaj('POST', SCIEZKI_DOSTEPU.demo, { zgody: ZGODY_DEMO }, k)).status).toBe(200);
  return k;
}
const moje = (metoda: 'GET' | 'POST' | 'DELETE', k: Partial<Konto>, tresc: unknown = metoda === 'POST' ? { strona: 'konto' } : undefined) =>
  wywolaj(metoda, SCIEZKI_ZAPISOW.moje, tresc, k);

describe('zapis gościa', () => {
  it('po potwierdzeniu administrator widzi dane, stronę i wersję zgody', async () => {
    const email = nowyAdres();
    expect(await zapisz(` ${email.toUpperCase()} `)).toMatchObject({ status: 200, dane: { stan: 'link_wyslany' } });
    expect(await lista(), 'R1: bez potwierdzenia się nie liczy').toEqual([]);
    expect(s.skrzynka.map((w) => [w.do, w.temat])).toEqual([[email, 'Potwierdź zapis na listę oczekujących']]);
    const { potwierdzenie } = linki();
    // Drugie kliknięcie daje ten sam wynik.
    for (let i = 0; i < 2; i += 1) expect((await potwierdz(potwierdzenie)).status).toBe(200);
    const wynik = await lista();
    expect(czyListaZapisow(wynik)).toBe(true);
    expect(wynik).toEqual([{
      ...formularz(email), id: expect.any(String), zgoda_wersja: expect.any(String), zgoda_kiedy: expect.any(String),
      potwierdzono: expect.any(String),
    }]);
    expect(zdarzenia()).toEqual(['zapis.przyjety', 'zapis.potwierdzony', 'zapis.potwierdzony']);
  });

  it('K2: odpowiedź dla adresu z listy, niepotwierdzonego i nowego jest identyczna, a różni się tylko wiadomość', async () => {
    const { email: naLiscie } = await potwierdzony();
    const czeka = nowyAdres();
    await zapisz(czeka);
    const przed = await lista();
    s.skrzynka.length = 0;
    const odpowiedzi = [];
    for (const email of [naLiscie, czeka, nowyAdres()]) {
      const { status, surowe, naglowki } = await zapisz(email, { organizacja: 'Inna' });
      odpowiedzi.push({ status, surowe, naglowki: [...naglowki] });
    }
    expect(odpowiedzi[1]).toEqual(odpowiedzi[0]);
    expect(odpowiedzi[2]).toEqual(odpowiedzi[0]);
    expect(s.skrzynka.map((w) => w.temat)).toEqual([
      'Jesteś już na liście', 'Potwierdź zapis na listę oczekujących', 'Potwierdź zapis na listę oczekujących',
    ]);
    expect(await lista(), 'potwierdzony zapis bez zmian').toEqual(przed);
  });

  it('K2: awaria poczty też daje tę samą odpowiedź i nie zużywa próby', async () => {
    const { email } = await potwierdzony();
    s.awaria.poczta = true;
    for (const adres of [email, nowyAdres()]) {
      for (let i = 0; i < 6; i += 1) {
        expect(await zapisz(adres)).toMatchObject({ status: 500, dane: { kod: 'blad_serwera' } });
      }
    }
    expect(new Set(zdarzenia().slice(2))).toEqual(new Set(['zapis.blad']));
  });

  it('K2: szósty zapis w 15 minut daje 429, tak samo dla adresu z listy i spoza niej', async () => {
    const { email } = await potwierdzony();
    const nowy = nowyAdres();
    for (let i = 0; i < 4; i += 1) expect((await zapisz(email)).status).toBe(200);
    for (let i = 0; i < 5; i += 1) expect((await zapisz(nowy)).status).toBe(200);
    s.skrzynka.length = 0;
    for (const adres of [email, nowy]) expect(await zapisz(adres)).toMatchObject({ status: 429, dane: { kod: 'za_duzo_prob' } });
    expect(s.skrzynka).toEqual([]);
    expect(zdarzenia().slice(-2)).toEqual(['zapis.limit', 'zapis.limit']);
    expect((await zapisz(nowyAdres())).status, 'inny adres').toBe(200);
  });

  it('ponowny zapis przed potwierdzeniem unieważnia poprzedni link', async () => {
    const email = nowyAdres();
    await zapisz(email);
    const { potwierdzenie: stary } = linki();
    await zapisz(email);
    expect(await potwierdz(stary)).toMatchObject({ status: 400, dane: { kod: 'zly_token' } });
    expect((await potwierdz(linki().potwierdzenie)).status).toBe(200);
  });

  it('link starszy niż 7 dni nie działa', async () => {
    await zapisz(nowyAdres());
    await s.sql("update redacta.zapisy_na_start set utworzono = now() - interval '7 days'");
    expect((await potwierdz(linki().potwierdzenie)).status).toBe(400);
    expect(zdarzenia().at(-1)).toBe('zapis.token');
  });

  it.each([
    [{ email: 'bez-malpy' }, 'email'],
    [{ email: `${'x'.repeat(250)}@a.example` }, 'email'],
    [{ email: 'x\0@zapis.example' }, 'email'],
    [{ miejsce: '' }, 'miejsce'],
    [{ miejsce: 'dom' }, 'miejsce'],
    [{ organizacja: 'x'.repeat(201) }, 'organizacja'],
    [{ organizacja: 'x\0' }, 'organizacja'],
    [{ strona: 'https://obca.example/' }, 'niepoprawne_dane'],
    [{ strona: '/a?b=c' }, 'niepoprawne_dane'],
    [{ strona: 'konto' }, 'niepoprawne_dane'],
    [{ strona: '/\0' }, 'niepoprawne_dane'],
    [{ prezentacja: 'tak' }, 'niepoprawne_dane'],
    [{ potwierdzono: '2026-12-30' }, 'niepoprawne_dane'],
  ])('%j daje 422 %s i niczego nie zapisuje', async (zmiany, kod) => {
    expect(await zapisz(nowyAdres(), zmiany)).toMatchObject({ status: 422, dane: { kod } });
    expect(await wBazie()).toEqual([]);
    expect(s.skrzynka).toEqual([]);
  });
});

describe('linki z wiadomości', () => {
  it('K3: otwarcie samego adresu niczego nie zmienia, bo trasy przyjmują tylko POST', async () => {
    await zapisz(nowyAdres());
    const { potwierdzenie, wypisanie } = linki();
    const przed = await wBazie();
    for (const sciezka of [SCIEZKI_ZAPISOW.potwierdz, SCIEZKI_ZAPISOW.wypisz]) {
      for (const metoda of ['GET', 'HEAD']) {
        const adres = `${sciezka}?token=${sciezka === SCIEZKI_ZAPISOW.potwierdz ? potwierdzenie : wypisanie.token}&id=${wypisanie.id}`;
        expect((await api.request(adres, { method: metoda })).status).toBe(404);
      }
    }
    expect(await wBazie()).toEqual(przed);
    expect(przed[0]!.potwierdzono).toBeNull();
  });

  it('K4: po wypisaniu w bazie nie ma adresu ani organizacji, a ponowne kliknięcie daje ten sam wynik', async () => {
    const { wypisanie } = await potwierdzony();
    const { email: inny } = await potwierdzony();
    for (let i = 0; i < 7; i += 1) expect(await wypisz(wypisanie)).toMatchObject({ status: 200, dane: { stan: 'wypisany' } });
    expect((await wBazie()).map((w) => w.email)).toEqual([inny]);
  });

  it('K8: zły token i token innego zapisu niczego nie usuwają, a seria prób daje 429', async () => {
    const [a, b] = [await potwierdzony(), await potwierdzony()];
    const zle = [
      { ...a.wypisanie, token: b.wypisanie.token }, { ...a.wypisanie, token: '0'.repeat(64) }, { ...a.wypisanie, token: a.potwierdzenie },
    ];
    for (const dane of zle) expect(await wypisz(dane)).toMatchObject({ status: 400, dane: { kod: 'zly_token' } });
    for (const dane of [{}, { id: a.wypisanie.id }, { id: 'x', token: a.wypisanie.token }, { ...a.wypisanie, token: 'x' }]) {
      expect((await wypisz(dane)).status).toBe(400);
    }
    for (let i = 0; i < 2; i += 1) expect((await wypisz(zle[1]!)).status).toBe(400);
    expect(await wypisz(zle[1]!)).toMatchObject({ status: 429, dane: { kod: 'za_duzo_prob' } });
    expect(await wBazie()).toHaveLength(2);
    expect(zdarzenia().at(-1)).toBe('zapis.limit');
  });

  it('zły token potwierdzenia daje 400, a powtarzany 429', async () => {
    for (const token of ['x', null, 'A'.repeat(64)]) expect((await potwierdz(token)).status).toBe(400);
    for (let i = 0; i < 5; i += 1) expect((await potwierdz('0'.repeat(64))).status).toBe(400);
    expect((await potwierdz('0'.repeat(64))).status).toBe(429);
  });

  it('bez klucza HMAC nic się nie zapisuje ani nie usuwa', async () => {
    const { wypisanie } = await potwierdzony();
    const bez = utworzApi(s.zaleznosci);
    expect((await wywolaj('POST', SCIEZKI_ZAPISOW.zapis, formularz(nowyAdres()), {}, bez)).status).toBe(500);
    expect((await wywolaj('POST', SCIEZKI_ZAPISOW.wypisz, wypisanie, {}, bez)).status).toBe(500);
    expect(await wBazie()).toHaveLength(1);
  });
});

describe('„Powiadom mnie” (K6, K8)', () => {
  it.each(['konto', 'word'])('zapis z „%s” jest od razu na liście, a wiadomość wychodzi raz', async (strona) => {
    const k = await osobaZDemo();
    expect((await moje('GET', k)).dane).toEqual({ zapisany: false });
    for (let i = 0; i < 2; i += 1) expect(await moje('POST', k, { strona })).toMatchObject({ status: 200, dane: { zapisany: true } });
    expect((await moje('GET', k)).dane).toEqual({ zapisany: true });
    expect(await lista()).toMatchObject([{ email: k.email, strona, miejsce: 'samodzielnie', organizacja: null, prezentacja: false }]);
    expect(s.skrzynka.map((w) => [w.do, w.temat])).toEqual([[k.email, 'Jesteś na liście']]);
  });

  it('przejmuje niepotwierdzony zapis tego adresu bez danych z cudzego formularza', async () => {
    const k = await osobaZDemo();
    await zapisz(k.email, { miejsce: 'firma' });
    const { potwierdzenie } = linki();
    await moje('POST', k);
    expect(await lista()).toMatchObject([{ email: k.email, organizacja: null, miejsce: 'samodzielnie', prezentacja: false, strona: 'konto' }]);
    expect((await potwierdz(potwierdzenie)).status, 'stary link').toBe(400);
  });

  it('wypisanie z konta usuwa tylko własny zapis', async () => {
    const [a, b] = [await osobaZDemo(), await osobaZDemo()];
    await moje('POST', a);
    expect(await moje('DELETE', b)).toMatchObject({ status: 200, dane: { zapisany: false } });
    expect((await wBazie()).map((w) => w.email)).toEqual([a.email]);
    expect((await moje('DELETE', a)).status).toBe(200);
    expect(await wBazie()).toEqual([]);
  });

  it('link z wiadomości działa także po usunięciu konta', async () => {
    const k = await osobaZDemo();
    await moje('POST', k);
    const { wypisanie } = linki();
    expect((await wywolaj('DELETE', SCIEZKI_KONTA.konto, undefined, k)).status).toBe(204);
    expect((await wBazie()).map((w) => w.email), 'usunięcie konta zostawia zapis').toEqual([k.email]);
    expect((await wypisz(wypisanie)).status).toBe(200);
    expect(await wBazie()).toEqual([]);
  });

  it('bez wiadomości z linkiem wypisania nie ma zapisu', async () => {
    const k = await osobaZDemo();
    s.awaria.poczta = true;
    expect((await moje('POST', k)).status).toBe(500);
    expect(await wBazie()).toEqual([]);
    s.awaria.poczta = false;
    expect((await moje('POST', k)).status).toBe(200);
    expect(s.skrzynka).toHaveLength(1);
  });

  it('nieudana wysyłka zostawia wcześniejszy zapis tej osoby bez zmian, a ponowienie go przejmuje', async () => {
    const k = await osobaZDemo();
    await zapisz(k.email);
    const { potwierdzenie, wypisanie } = linki();
    const przed = await wBazie();
    s.awaria.poczta = true;
    expect((await moje('POST', k)).status).toBe(500);
    expect(await wBazie()).toEqual(przed);
    s.awaria.poczta = false;
    expect((await moje('POST', k)).status).toBe(200);
    expect((await moje('GET', k)).dane).toEqual({ zapisany: true });
    expect(linki().wypisanie, 'ten sam link wypisania').toEqual(wypisanie);
    expect((await potwierdz(potwierdzenie)).status, 'stary link').toBe(400);

    const potwierdzony = await wBazie();
    s.awaria.poczta = true;
    expect((await moje('POST', k)).status, 'bez wiadomości nie ma czego wysyłać').toBe(200);
    expect(await wBazie()).toEqual(potwierdzony);
  });

  it('w czasie wysyłki baza jest wolna, a zapis się jeszcze nie liczy', async () => {
    const k = await osobaZDemo();
    const wyslij = s.zaleznosci.poczta.wyslij;
    let wTrakcie: unknown;
    vi.spyOn(s.zaleznosci.poczta, 'wyslij').mockImplementation(async (w) => {
      // Baza testowa ma jedno połączenie, więc otwarta transakcja zatrzymałaby to zapytanie.
      wTrakcie = (await moje('GET', k)).dane;
      await wyslij(w);
    });
    expect((await moje('POST', k)).status).toBe(200);
    expect(wTrakcie).toEqual({ zapisany: false });
    expect((await moje('GET', k)).dane).toEqual({ zapisany: true });
  });

  describe('wypisanie zawsze wygrywa z trwającą wysyłką', () => {
    /** Wykonuje `praca` w trakcie pierwszej wysyłki, a potem ją kończy albo odrzuca. Następne wysyłki działają zwykle. */
    const wTrakcieWysylki = (praca: () => Promise<unknown>, udana = true) => {
      const wyslij = s.zaleznosci.poczta.wyslij;
      vi.spyOn(s.zaleznosci.poczta, 'wyslij').mockImplementation(wyslij).mockImplementationOnce(async (w) => {
        if (udana) await wyslij(w);
        await praca();
        if (!udana) throw new Error('awaria');
      });
    };

    it.each([
      ['linkiem', () => wypisz(linki().wypisanie)],
      ['z konta', (k: Konto) => moje('DELETE', k)],
    ])('wypisanie %s: zapis nie wraca, a odpowiedź to „niezapisany”', async (_, wypisanie) => {
      const k = await osobaZDemo();
      wTrakcieWysylki(async () => expect((await wypisanie(k)).status).toBe(200));
      expect(await moje('POST', k)).toMatchObject({ status: 200, dane: { zapisany: false } });
      expect(await wBazie()).toEqual([]);
      expect(await moje('POST', k), 'można zapisać się znowu').toMatchObject({ status: 200, dane: { zapisany: true } });
    });

    it.each([true, false])('usunięcie konta (wiadomość wyszła: %s): zapis zostaje tylko z działającym linkiem', async (udana) => {
      const k = await osobaZDemo();
      wTrakcieWysylki(async () => expect((await wywolaj('DELETE', SCIEZKI_KONTA.konto, undefined, k)).status).toBe(204), udana);
      expect((await moje('POST', k)).status).toBe(udana ? 200 : 500);
      expect((await wBazie()).map((w) => [w.email, w.potwierdzono !== null])).toEqual(udana ? [[k.email, true]] : []);
      if (udana) await wypisz(linki().wypisanie);
      expect(await wBazie()).toEqual([]);
    });

    it('usunięcie konta z wypisaniem nie zostawia zapisu', async () => {
      const k = await osobaZDemo();
      wTrakcieWysylki(async () => {
        await moje('DELETE', k);
        await wywolaj('DELETE', SCIEZKI_KONTA.konto, undefined, k);
      });
      expect(await moje('POST', k)).toMatchObject({ status: 200, dane: { zapisany: false } });
      expect(await wBazie()).toEqual([]);
    });

    it.each([true, false])('wypisanie i ponowny zapis (pierwsza wiadomość wyszła: %s): zostaje tylko nowy zapis', async (udana) => {
      const k = await osobaZDemo();
      let nowy: unknown;
      wTrakcieWysylki(async () => {
        await moje('DELETE', k);
        expect((await moje('POST', k, { strona: 'word' })).dane).toEqual({ zapisany: true });
        nowy = await wBazie();
      }, udana);
      expect(await moje('POST', k)).toMatchObject(udana ? { status: 200, dane: { zapisany: true } } : { status: 500 });
      expect(await wBazie()).toEqual(nowy);
      await wypisz(linki().wypisanie);
      expect(await wBazie(), 'link z drugiej wiadomości').toEqual([]);
    });

    it('dwa kliknięcia: nieudana wysyłka nie kasuje zapisu, na który wyszła druga wiadomość', async () => {
      // Pierwsze kliknięcie pada, gdy drugie jest już potwierdzone.
      const a = await osobaZDemo();
      wTrakcieWysylki(async () => expect((await moje('POST', a)).dane).toEqual({ zapisany: true }), false);
      expect((await moje('POST', a)).status).toBe(500);
      expect((await moje('GET', a)).dane).toEqual({ zapisany: true });
      vi.mocked(s.zaleznosci.poczta.wyslij).mockRestore();

      // Drugie pada w trakcie pierwszego, które wychodzi.
      const b = await osobaZDemo();
      wTrakcieWysylki(async () => {
        s.awaria.poczta = true;
        expect((await moje('POST', b)).status).toBe(500);
        s.awaria.poczta = false;
      });
      expect(await moje('POST', b)).toMatchObject({ status: 200, dane: { zapisany: true } });
      vi.mocked(s.zaleznosci.poczta.wyslij).mockRestore();

      // Oba padają: nic nie zostaje.
      const c = await osobaZDemo();
      s.awaria.poczta = true;
      wTrakcieWysylki(async () => expect((await moje('POST', c)).status).toBe(500), false);
      expect((await moje('POST', c)).status).toBe(500);
      expect((await wBazie()).map((w) => w.email).sort()).toEqual([a.email, b.email].sort());
    });

    it('formularz wypełniony w trakcie nieudanej wysyłki zostaje', async () => {
      const k = await osobaZDemo();
      wTrakcieWysylki(() => zapisz(k.email), false);
      expect((await moje('POST', k)).status).toBe(500);
      expect(await wBazie()).toMatchObject([{ email: k.email, organizacja: 'Gmina Wzorcowa', potwierdzono: null }]);
      expect((await potwierdz(linki().potwierdzenie)).status).toBe(200);
    });
  });

  it('bez demo, bez sesji i z cudzym adresem w treści nie zapisuje', async () => {
    const k = await osobaZDemo();
    expect(await moje('POST', await s.zalogowany({ jednostka: JEDNOSTKA_A }))).toMatchObject({ status: 403, dane: { kod: 'brak_dostepu' } });
    for (const metoda of ['GET', 'POST', 'DELETE'] as const) expect(await moje(metoda, {})).toMatchObject({ status: 401, dane: { kod: 'brak_sesji' } });
    expect(await moje('POST', k, { strona: 'konto', email: 'inny@zapis.example' })).toMatchObject({ status: 422, dane: { kod: 'niepoprawne_dane' } });
    s.awaria.limit = true;
    expect((await moje('POST', k)).status).toBe(503);
    expect(await wBazie()).toEqual([]);
  });
});

describe('panel ISKT (K7)', () => {
  it('plik ma znacznik UTF-8, polskie znaki i bezpieczne komórki, a dziennik samą liczbę', async () => {
    const email = `+${nowyAdres()}`;
    await zapisz(email, { organizacja: '=HYPERLINK("https://obca.example";"Żółć")' });
    await potwierdz(linki().potwierdzenie);
    const { status, surowe, naglowki } = await wywolaj('GET', SCIEZKA_PLIKU_ZAPISOW, undefined, admin);
    expect(status).toBe(200);
    expect(naglowki.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(naglowki.get('content-disposition')).toBe('attachment; filename="zapisy-na-start.csv"');
    // `text()` pomija znacznik, więc sam znacznik sprawdza test plikCsv.
    const wiersze = surowe.split('\r\n');
    expect(wiersze).toHaveLength(3);
    expect(wiersze[1]).toContain(`"'${email}";"'=HYPERLINK(""https://obca.example"";""Żółć"")";"Urząd lub samorząd";"tak"`);
    const [wpis] = await s.sql("select kto, przed, po from redacta.dziennik where zdarzenie = 'zapisy.pobranie' order by id desc limit 1");
    expect(wpis).toEqual({ kto: admin.id, przed: null, po: { liczba: 1 } });
  });

  it('każdy znak, od którego arkusz zaczyna formułę, dostaje apostrof', () => {
    const wiersz = (organizacja: string): ZapisNaStart => ({
      id: 'x', email: 'a@zapis.example', organizacja, miejsce: 'iod', prezentacja: false, strona: '/', zgoda_wersja: '1',
      zgoda_kiedy: '2026-12-30T23:30:00Z', potwierdzono: '2026-12-30T23:35:00Z',
    });
    const plik = plikCsv(['=1', '+1', '-1', '@A', '\t=1', ' =1', 'Gmina - A'].map(wiersz));
    expect(plik.charCodeAt(0)).toBe(0xfeff);
    const komorki = plik.trimEnd().split('\r\n').slice(1).map((w) => w.split(';')[1]);
    expect(komorki).toEqual([`"'=1"`, `"'+1"`, `"'-1"`, `"'@A"`, `"'\t=1"`, `"' =1"`, '"Gmina - A"']);
    expect(plik, 'czas w Polsce').toContain('"2026-12-31 00:30";"2026-12-31 00:35"');
  });

  it('usunięcie wpisu zostawia w dzienniku ślad bez adresu, a drugi raz daje 404', async () => {
    const { email } = await potwierdzony();
    const [w] = await lista();
    const usun = (id: string) => wywolaj('DELETE', sciezkaZapisu(id), undefined, admin);
    expect(await usun(w!.id)).toMatchObject({ status: 204 });
    expect(await wBazie()).toEqual([]);
    for (const id of [w!.id, 'nie-uuid']) expect(await usun(id)).toMatchObject({ status: 404, dane: { kod: 'nie_znaleziono' } });
    const dziennik = JSON.stringify(await s.sql("select * from redacta.dziennik where zdarzenie like 'zapisy.%'"));
    expect(dziennik).toContain('zapisy.usuniecie');
    expect(dziennik).not.toContain(email);
  });

  it('inne role dostają odmowę bez danych i bez wpisu w dzienniku', async () => {
    const { email } = await potwierdzony();
    const [w] = await lista();
    const wpisy = () => s.sql("select id from redacta.dziennik where zdarzenie like 'zapisy.%'");
    const przed = await wpisy();
    const kto: [Partial<Konto>, number, string][] = [
      [await s.kontoIskt(['ekspert', 'zatwierdzajacy']), 403, 'brak_roli'],
      [await s.zalogowany({ jednostka: JEDNOSTKA_A }), 403, 'brak_drugiego_skladnika'],
      [await s.kontoIskt(['administrator'], false), 403, 'brak_drugiego_skladnika'],
      [{}, 401, 'brak_sesji'],
    ];
    const trasy = [['GET', SCIEZKA_LISTY_ZAPISOW], ['GET', SCIEZKA_PLIKU_ZAPISOW], ['DELETE', sciezkaZapisu(w!.id)]] as const;
    for (const [konto, status, kod] of kto) {
      for (const [metoda, sciezka] of trasy) {
        const o = await wywolaj(metoda, sciezka, undefined, konto);
        expect([o.status, o.dane], `${kod} ${metoda} ${sciezka}`).toEqual([status, { kod }]);
      }
    }
    expect((await wBazie()).map((z) => z.email)).toEqual([email]);
    expect(await wpisy()).toEqual(przed);
  });

  it('awaria daje 5xx bez treści błędu', async () => {
    const trasy = [['GET', SCIEZKA_LISTY_ZAPISOW], ['GET', SCIEZKA_PLIKU_ZAPISOW], ['DELETE', sciezkaZapisu(randomUUID())]] as const;
    s.awaria.limit = true;
    for (const [metoda, sciezka] of trasy) expect((await wywolaj(metoda, sciezka, undefined, admin)).status).toBe(503);
  });
});

it('K2: logi nie mają adresów, organizacji ani tokenów', async () => {
  const { email, potwierdzenie, wypisanie } = await potwierdzony();
  const k = await osobaZDemo();
  await moje('POST', k);
  const zKonta = linki().wypisanie;
  await zapisz('zly-adres');
  await wypisz({ ...wypisanie, token: zKonta.token });
  await wywolaj('GET', SCIEZKA_PLIKU_ZAPISOW, undefined, admin);
  s.awaria.poczta = true;
  await zapisz(email);
  await moje('DELETE', k);
  await moje('POST', k);
  vi.spyOn(s.zaleznosci.baza, 'jakoSystem').mockRejectedValue(new Error(`awaria ${email} ${potwierdzenie}`));
  for (const o of [await zapisz(email), await potwierdz(potwierdzenie), await wypisz(wypisanie)]) expect(o.status).toBe(500);
  vi.spyOn(s.zaleznosci.baza, 'jakoOsoba').mockRejectedValue(new Error(`awaria ${k.email}`));
  await moje('POST', k);
  const wszystko = log.join('\n');
  expect(zdarzenia()).toContain('zapis.blad');
  for (const t of [email, k.email, 'zly-adres', 'Gmina Wzorcowa', potwierdzenie!, wypisanie.token, zKonta.token, k.token]) {
    expect(wszystko).not.toContain(t);
  }
});

// Ostatni: korzysta z odpowiedzi zebranych przez wszystkie testy pliku. Wygaśnięcie sesji sprawdza sesja.test.ts.
it.each([
  [KONTRAKT_ZAPISU_NA_START, [`POST ${SCIEZKI_ZAPISOW.zapis}`]],
  [KONTRAKT_TOKENU_ZAPISU, [`POST ${SCIEZKI_ZAPISOW.potwierdz}`, `POST ${SCIEZKI_ZAPISOW.wypisz}`]],
  [KONTRAKT_MOJEGO_ZAPISU, [`GET ${SCIEZKI_ZAPISOW.moje}`, `POST ${SCIEZKI_ZAPISOW.moje}`, `DELETE ${SCIEZKI_ZAPISOW.moje}`]],
  [KONTRAKT_LISTY_ZAPISOW, [`GET ${SCIEZKA_LISTY_ZAPISOW}`, `GET ${SCIEZKA_PLIKU_ZAPISOW}`]],
  [KONTRAKT_USUNIECIA_ZAPISU, [`DELETE ${SCIEZKA_LISTY_ZAPISOW}/:id`]],
])('odpowiedzi są zgodne z kontraktem %#', (kontrakt, trasy) => {
  const zebrane = new Set(trasy.flatMap((t) => [...(byly[t] ?? [])]));
  const kody = Object.entries(kontrakt.bledy).flatMap(([status, k]) => k.map((kod: string) => `${status} ${kod}`));
  const dozwolone = [...kontrakt.sukces.map(String), ...kody];
  for (const o of zebrane) expect(dozwolone).toContain(o);
  // Trasy panelu ISKT oddają 500 przez wspólną obsługę błędów, sprawdzoną w app.test.ts.
  for (const k of dozwolone.filter((x) => x !== '401 sesja_wygasla' && x !== '500 blad_serwera')) expect([...zebrane]).toContain(k);
});
