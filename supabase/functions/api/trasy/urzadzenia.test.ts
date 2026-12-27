import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SCIEZKA_UPRAWNIEN, SCIEZKI_SESJI, SCIEZKI_URZADZEN, type OdpowiedzSesji,
} from '../../../../packages/kontrakt/src/index.ts';
import { skrot } from '../proby.ts';
import { CZAS_STARTU, HASLO, utworzStanowisko, type Stanowisko } from '../testy/stanowisko.ts';

let s: Stanowisko;
const log: string[] = [];

beforeAll(async () => {
  s = await utworzStanowisko();
}, CZAS_STARTU);
afterAll(() => s?.zamknij());
beforeEach(() => {
  vi.restoreAllMocks();
  log.length = 0;
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void log.push(a.map(String).join(' ')));
  }
  s.skrzynka.length = 0;
  s.awaria.poczta = false;
});

const odpowiedz = async (o: Response) => {
  const tekst = await o.text();
  return { status: o.status, tresc: (tekst ? JSON.parse(tekst) : null) as Record<string, unknown> | null };
};

interface Komputer {
  token: string;
  urzadzenie: string;
}

/** Osoba z dostępem zalogowana samym hasłem na komputerze, którego serwer nie zna. */
async function nowyKomputer(email?: string) {
  const adres = email ?? (await s.konto()).email;
  const urzadzenie = randomUUID();
  const o = await s.wyslij('POST', SCIEZKI_SESJI.zaloguj, { tresc: { email: adres, haslo: HASLO }, urzadzenie });
  const sesja = (await o.json()) as OdpowiedzSesji;
  expect(sesja.urzadzenie_potwierdzone).toBe(false);
  return { email: adres, urzadzenie, token: sesja.token };
}
const wyslijKod = async (k: Partial<Komputer>) => odpowiedz(await s.wyslij('POST', SCIEZKI_URZADZEN.kod, k));
const potwierdz = async (k: Partial<Komputer>, kod: unknown) =>
  odpowiedz(await s.wyslij('POST', SCIEZKI_URZADZEN.potwierdz, { ...k, tresc: { kod } }));
const uprawnienia = async (k: Partial<Komputer>) => odpowiedz(await s.wyslij('GET', SCIEZKA_UPRAWNIEN, k));
const kodZWiadomosci = () => /\b\d{6}\b/.exec(s.skrzynka.at(-1)!.tekst)![0];
/** Kod na pewno inny niż wysłany. */
const zlyKod = (kod: string) => (kod === '000000' ? '000001' : '000000');

describe('kod na nowym komputerze', () => {
  it('W-03/K1 i K7: samo hasło daje 403, a po kodzie z wiadomości API oddaje uprawnienia', async () => {
    const k = await nowyKomputer();
    expect(await uprawnienia(k)).toEqual({ status: 403, tresc: { kod: 'kod_wymagany' } });
    expect(await wyslijKod(k)).toEqual({ status: 200, tresc: { stan: 'kod_wyslany' } });
    expect(await uprawnienia(k), 'wysłanie kodu jeszcze nic nie daje').toMatchObject({ status: 403 });

    expect(s.skrzynka).toHaveLength(1);
    expect(s.skrzynka[0]).toMatchObject({ do: k.email, temat: 'Kod do Redacty' });
    const kod = kodZWiadomosci();
    expect(s.skrzynka[0]!.html).toContain(kod);
    expect(await potwierdz(k, `${kod.slice(0, 3)} ${kod.slice(3)}`)).toEqual({ status: 204, tresc: null });
    expect(await uprawnienia(k)).toMatchObject({ status: 200, tresc: { stan: 'aktywna', plan: 'organizacja' } });
  });

  it('potwierdzony komputer nie wymaga kodu przy kolejnym logowaniu, a inny wymaga', async () => {
    const k = await nowyKomputer();
    await wyslijKod(k);
    await potwierdz(k, kodZWiadomosci());
    const o = await s.wyslij('POST', SCIEZKI_SESJI.zaloguj, { tresc: { email: k.email, haslo: HASLO }, urzadzenie: k.urzadzenie });
    expect(await o.json()).toMatchObject({ urzadzenie_potwierdzone: true });
    expect(await wyslijKod(k)).toEqual({ status: 409, tresc: { kod: 'urzadzenie_potwierdzone' } });
    expect(await uprawnienia(await nowyKomputer(k.email))).toMatchObject({ status: 403 });
  });

  it('kod działa tylko na komputerze i koncie, dla których powstał', async () => {
    const k = await nowyKomputer();
    const drugi = await nowyKomputer(k.email);
    const obcy = await nowyKomputer();
    await wyslijKod(k);
    const kod = kodZWiadomosci();
    for (const inny of [drugi, obcy, { ...obcy, urzadzenie: k.urzadzenie }]) {
      expect(await potwierdz(inny, kod)).toEqual({ status: 400, tresc: { kod: 'bledny_kod' } });
      expect((await uprawnienia(inny)).status).toBe(403);
    }
  });

  it('zły, wygasły i zastąpiony kod dają 400', async () => {
    const k = await nowyKomputer();
    await wyslijKod(k);
    const stary = kodZWiadomosci();
    expect(await potwierdz(k, zlyKod(stary))).toEqual({ status: 400, tresc: { kod: 'bledny_kod' } });
    await wyslijKod(k);
    const nowy = kodZWiadomosci();
    if (nowy !== stary) expect((await potwierdz(k, stary)).status).toBe(400);
    await s.sql("update redacta.urzadzenia set kod_wazny_do = now() - interval '1 second' where znacznik_skrot = $1", [
      await skrot(k.urzadzenie),
    ]);
    expect(await potwierdz(k, nowy)).toEqual({ status: 400, tresc: { kod: 'bledny_kod' } });
  });

  it('po pięciu błędnych kodach nawet dobry kod i nowa wysyłka dają 429', async () => {
    const k = await nowyKomputer();
    await wyslijKod(k);
    const kod = kodZWiadomosci();
    for (let i = 0; i < 5; i += 1) expect((await potwierdz(k, zlyKod(kod))).status).toBe(400);
    expect(await potwierdz(k, kod)).toEqual({ status: 429, tresc: { kod: 'za_duzo_prob' } });
    expect(await wyslijKod(k)).toEqual({ status: 429, tresc: { kod: 'za_duzo_prob' } });
    expect((await uprawnienia(k)).status).toBe(403);
  });

  it('na jeden adres wychodzi najwyżej pięć kodów w 15 minut, a limit wysyłki nie blokuje logowania', async () => {
    const k = await nowyKomputer();
    for (let i = 0; i < 5; i += 1) expect((await wyslijKod(k)).status).toBe(200);
    expect(await wyslijKod(k)).toEqual({ status: 429, tresc: { kod: 'za_duzo_prob' } });
    expect(await wyslijKod(await nowyKomputer(k.email)), 'inny znacznik nie omija limitu').toMatchObject({ status: 429 });
    expect(s.skrzynka).toHaveLength(5);
    expect((await potwierdz(k, kodZWiadomosci())).status, 'ostatni kod nadal działa').toBe(204);
  });

  it('awaria poczty daje 503 i nie zużywa limitu', async () => {
    const k = await nowyKomputer();
    s.awaria.poczta = true;
    for (let i = 0; i < 6; i += 1) {
      expect(await wyslijKod(k)).toEqual({ status: 503, tresc: { kod: 'poczta_niedostepna' } });
    }
    expect(log.join('\n')).toContain('"zdarzenie":"poczta.blad"');
    s.awaria.poczta = false;
    expect((await wyslijKod(k)).status).toBe(200);
  });
});

describe('odmowy', () => {
  it('bez sesji 401, a bez poprawnego znacznika albo kodu 422', async () => {
    const k = await nowyKomputer();
    expect((await wyslijKod({ urzadzenie: k.urzadzenie })).status).toBe(401);
    expect((await potwierdz({ urzadzenie: k.urzadzenie }, '123456')).status).toBe(401);
    for (const urzadzenie of [undefined, 'krotki', 'x'.repeat(101)]) {
      const zly = { token: k.token, ...(urzadzenie ? { urzadzenie } : {}) };
      expect(await wyslijKod(zly)).toEqual({ status: 422, tresc: { kod: 'urzadzenie' } });
      expect(await potwierdz(zly, '123456')).toEqual({ status: 422, tresc: { kod: 'urzadzenie' } });
    }
    for (const kod of [undefined, 123456, '12345', '1234567', 'abcdef']) {
      expect(await potwierdz(k, kod)).toEqual({ status: 422, tresc: { kod: 'niepoprawne_dane' } });
    }
    expect(s.skrzynka).toEqual([]);
  });

  it('W-03/K3: sesja starsza niż 30 dni daje 401 także na potwierdzonym komputerze i przy odnowieniu', async () => {
    const k = await s.zalogowany();
    const wiek = (dni: string) =>
      s.sql('update auth.sessions set created_at = now() - $2::interval where user_id = $1', [k.id, dni]);
    await wiek('29 days');
    expect((await uprawnienia(k)).status).toBe(200);
    await wiek('30 days 1 minute');
    expect(await uprawnienia(k)).toEqual({ status: 401, tresc: { kod: 'sesja_wygasla' } });
    expect((await wyslijKod(k)).status).toBe(401);
    const o = await s.wyslij('POST', SCIEZKI_SESJI.odnow, { tresc: { token_odnowienia: k.tokenOdnowienia } });
    expect(o.status).toBe(401);
  });

  it('W-03/K4: po cofnięciu dostępu następne zapytanie z otwartego panelu dostaje odmowę z powodem', async () => {
    const k = await s.zalogowany();
    expect((await uprawnienia(k)).status).toBe(200);
    await s.sql("update redacta.osoby set stan = 'cofnieta' where user_id = $1", [k.id]);
    expect(await uprawnienia(k)).toEqual({ status: 403, tresc: { kod: 'brak_dostepu', powod: 'cofniety' } });
  });
});

it('logi mają zdarzenia, a nie mają adresu, kodu, znacznika ani tokenu', async () => {
  const k = await nowyKomputer();
  await uprawnienia(k);
  await wyslijKod(k);
  const kod = kodZWiadomosci();
  await potwierdz(k, zlyKod(kod));
  await potwierdz(k, kod);
  s.awaria.poczta = true;
  await wyslijKod(await nowyKomputer());
  const zdarzenia = log.map((w) => (JSON.parse(w) as { zdarzenie: string }).zdarzenie);
  expect(new Set(zdarzenia)).toEqual(
    new Set(['sesja.start', 'sesja.kod', 'urzadzenie.kod', 'sesja.odmowa', 'urzadzenie.potwierdzone', 'poczta.blad']),
  );
  const calosc = log.join('\n');
  for (const t of [k.email, kod, k.urzadzenie, await skrot(k.urzadzenie), k.token]) expect(calosc).not.toContain(t);
});
