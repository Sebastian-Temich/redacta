import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SCIEZKA_UPRAWNIEN, SCIEZKI_SESJI } from '../../../../packages/kontrakt/src/index.ts';
import { potwierdzKodKonta } from '../kody.ts';
import { skrotAdresu } from '../proby.ts';
import { CZAS_STARTU, HASLO,KOD_REJESTRACJI, KOD_TOTP, utworzStanowisko, type Stanowisko } from '../testy/stanowisko.ts';

let s: Stanowisko;
const log: string[] = [];

beforeAll(async () => {
  s = await utworzStanowisko();
}, CZAS_STARTU);
afterAll(() => s?.zamknij());
beforeEach(() => {
  log.length = 0;
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void log.push(a.map(String).join(' ')));
  }
  s.awaria.wlaczona = false;
  s.awaria.limit = false;
});

const zaloguj = (email: string, haslo = HASLO) =>
  s.wyslij('POST', SCIEZKI_SESJI.zaloguj, { tresc: { email, haslo } });
const uprawnienia = (k: { token?: string; urzadzenie?: string }) => s.wyslij('GET', SCIEZKA_UPRAWNIEN, k);
const odpowiedz = async (o: Response) => ({ status: o.status, tresc: (await o.json()) as Record<string, unknown> });
const minelo = (email: string, czas: string) =>
  skrotAdresu(email).then((adres) =>
    s.sql(
      `update redacta.proby_logowania
       set ostatnia = ostatnia - $2::interval, wstrzymane_do = wstrzymane_do - $2::interval where adres_skrot = $1`,
      [adres, czas],
    ),
  );

describe('logowanie i sesja', () => {
  it('poprawne hasło daje tokeny i stan sesji, a wielkość liter w adresie nie ma znaczenia', async () => {
    const { email } = await s.konto();
    const o = await odpowiedz(await zaloguj(` ${email.toUpperCase()} `));
    expect(o).toMatchObject({
      status: 200,
      tresc: { wazny_przez: 3600, role: [], drugi_skladnik: false, totp: false, urzadzenie_potwierdzone: false },
    });
    expect(o.tresc.token).toEqual(expect.any(String));
    expect(o.tresc.token_odnowienia).toEqual(expect.any(String));
  });

  it('złe hasło i nieznany adres dają tę samą odpowiedź', async () => {
    const { email } = await s.konto();
    const zle = await odpowiedz(await zaloguj(email, 'zle-haslo-przyklad'));
    expect(zle).toEqual({ status: 400, tresc: { kod: 'zle_dane' } });
    expect(await odpowiedz(await zaloguj('nieznany@example.com'))).toEqual(zle);
  });

  it('niepotwierdzony adres nie loguje, a informację dostaje tylko osoba z poprawnym hasłem', async () => {
    const { email } = await s.konto({ potwierdzone: false });
    expect(await odpowiedz(await zaloguj(email))).toEqual({ status: 403, tresc: { kod: 'adres_niepotwierdzony' } });
    expect((await zaloguj(email, 'zle-haslo-przyklad')).status).toBe(400);
  });

  it.each([{}, { email: 'bez-malpy', haslo: 'x' }, { email: 'a@example.com' }, { email: 'a@example.com', haslo: '' }, [], 5])(
    'niepoprawne pola %j dają 422',
    async (tresc) => {
      expect((await s.wyslij('POST', SCIEZKI_SESJI.zaloguj, { tresc })).status).toBe(422);
    },
  );

  it('odnowienie daje nowy token tej samej sesji, a stary token odnowienia nie działa', async () => {
    const k = await s.zalogowany();
    const tresc = { token_odnowienia: k.tokenOdnowienia };
    const o = await odpowiedz(await s.wyslij('POST', SCIEZKI_SESJI.odnow, { tresc, urzadzenie: k.urzadzenie }));
    expect(o).toMatchObject({ status: 200, tresc: { urzadzenie_potwierdzone: true } });
    expect((await uprawnienia({ ...k, token: o.tresc.token as string })).status).toBe(200);
    expect((await s.wyslij('POST', SCIEZKI_SESJI.odnow, { tresc })).status).toBe(401);
  });

  it('GET /api/sesja mówi, kto jest zalogowany', async () => {
    const k = await s.zalogowany();
    await s.sql("insert into redacta.role_iskt (user_id, rola) values ($1, 'ekspert')", [k.id]);
    expect(await odpowiedz(await s.wyslij('GET', SCIEZKI_SESJI.stan, k))).toEqual({
      status: 200,
      tresc: { role: ['ekspert'], drugi_skladnik: false, totp: false, urzadzenie_potwierdzone: true },
    });
  });

  it('awaria Supabase Auth daje 503 i nie liczy się jako błędna próba', async () => {
    const { email } = await s.konto();
    s.awaria.wlaczona = true;
    for (let i = 0; i < 6; i += 1) expect((await zaloguj(email)).status).toBe(503);
    s.awaria.wlaczona = false;
    expect((await zaloguj(email)).status).toBe(200);
  });
});

describe('odrzucanie zapytań', () => {
  it('bez tokenu, ze złym podpisem i z niepoprawnym nagłówkiem: 401', async () => {
    const k = await s.zalogowany();
    const zlyPodpis = k.token.replace(/podpis$/, 'obcy');
    for (const token of [undefined, zlyPodpis, 'abc']) {
      expect(await odpowiedz(await uprawnienia({ ...k, token }))).toEqual({ status: 401, tresc: { kod: 'brak_sesji' } });
    }
  });

  it('bez znacznika, z nieznanym i z niepotwierdzonym urządzeniem: 403 kod_wymagany', async () => {
    const k = await s.zalogowany();
    const obcy = await s.zalogowany();
    const niepotwierdzone = 'nowy-komputer';
    await s.baza.jakoOsoba({ sub: k.id, ...sesjaZTokenu(k.token) }, (q) =>
      q('select redacta.urzadzenie_zapisz(encode(sha256(convert_to($1, $2)), $3))', [niepotwierdzone, 'UTF8', 'hex']),
    );
    for (const urzadzenie of [undefined, 'nieznane', niepotwierdzone, obcy.urzadzenie]) {
      const o = await odpowiedz(await uprawnienia({ token: k.token, urzadzenie }));
      expect(o, urzadzenie).toEqual({ status: 403, tresc: { kod: 'kod_wymagany' } });
    }
    expect((await uprawnienia(k)).status).toBe(200);
  });

  it('sesja sprzed 30 dni nie działa ani w zapytaniu, ani przy odnowieniu; 29 dni działa', async () => {
    const k = await s.zalogowany();
    const cofnij = (czas: string) =>
      s.sql('update auth.sessions set created_at = now() - $2::interval where user_id = $1', [k.id, czas]);
    await cofnij('29 days 23 hours');
    expect((await uprawnienia(k)).status).toBe(200);
    await cofnij('30 days 1 minute');
    expect(await odpowiedz(await uprawnienia(k))).toEqual({ status: 401, tresc: { kod: 'sesja_wygasla' } });
    const tresc = { token_odnowienia: k.tokenOdnowienia };
    expect((await s.wyslij('POST', SCIEZKI_SESJI.odnow, { tresc })).status).toBe(401);
  });

  it('po wylogowaniu token nie działa, a druga sesja tej osoby działa', async () => {
    const k = await s.zalogowany();
    const druga = (await odpowiedz(await zaloguj(k.email))).tresc.token as string;
    expect((await s.wyslij('POST', SCIEZKI_SESJI.wyloguj, k)).status).toBe(204);
    expect((await uprawnienia(k)).status).toBe(401);
    expect((await uprawnienia({ ...k, token: druga })).status).toBe(200);
    expect((await s.wyslij('POST', SCIEZKI_SESJI.wyloguj, k)).status, 'sesji już nie ma').toBe(204);
  });

  it('wylogowanie z wygasłym tokenem kończy sesję przez token odnowienia', async () => {
    const k = await s.zalogowany();
    s.wygas(k.token);
    const wyloguj = (tresc?: object) => s.wyslij('POST', SCIEZKI_SESJI.wyloguj, { ...k, tresc });
    const odnow = (token_odnowienia: unknown) =>
      s.wyslij('POST', SCIEZKI_SESJI.odnow, { tresc: { token_odnowienia } });

    expect(await odpowiedz(await wyloguj()), 'bez tokenu odnowienia nie wiadomo, którą sesję zakończyć').toEqual({
      status: 401,
      tresc: { kod: 'brak_sesji' },
    });
    const { token_odnowienia } = (await odpowiedz(await odnow(k.tokenOdnowienia))).tresc;
    expect((await wyloguj({ token_odnowienia })).status).toBe(204);
    expect((await odnow(token_odnowienia)).status).toBe(401);
    expect(await s.sql('select id from auth.sessions where user_id = $1', [k.id])).toEqual([]);
    expect((await wyloguj({ token_odnowienia })).status, 'sesji już nie ma').toBe(204);
  });

  it('wylogowanie bez żadnego tokenu i z niepoprawnym polem nie udaje sukcesu', async () => {
    expect((await s.wyslij('POST', SCIEZKI_SESJI.wyloguj)).status).toBe(401);
    expect((await s.wyslij('POST', SCIEZKI_SESJI.wyloguj, { tresc: { token_odnowienia: 5 } })).status).toBe(422);
  });

  it('limit albo awaria Supabase Auth przy wylogowaniu daje 503, a sesja działa dalej', async () => {
    const k = await s.zalogowany();
    const tresc = { token_odnowienia: k.tokenOdnowienia };
    for (const rodzaj of ['limit', 'wlaczona'] as const) {
      s.awaria[rodzaj] = true;
      expect((await s.wyslij('POST', SCIEZKI_SESJI.wyloguj, { ...k, tresc })).status).toBe(503);
      expect((await s.wyslij('POST', SCIEZKI_SESJI.wyloguj, { tresc })).status).toBe(503);
      s.awaria[rodzaj] = false;
    }
    expect((await uprawnienia(k)).status).toBe(200);
  });

  it('zmiana hasła kończy wszystkie sesje osoby, a innych nie', async () => {
    const k = await s.zalogowany();
    const inny = await s.zalogowany();
    const druga = (await odpowiedz(await zaloguj(k.email))).tresc.token as string;
    await s.sql("update auth.users set encrypted_password = 'nowe-przykladowe-haslo' where id = $1", [k.id]);
    expect((await uprawnienia(k)).status).toBe(401);
    expect((await uprawnienia({ ...k, token: druga })).status).toBe(401);
    expect((await uprawnienia(inny)).status).toBe(200);
    expect((await zaloguj(k.email, 'nowe-przykladowe-haslo')).status).toBe(200);
  });
});

describe('limit prób', () => {
  it('pięć błędnych haseł wstrzymuje logowanie na 15 minut, także poprawnym hasłem', async () => {
    const { email } = await s.konto();
    for (let i = 0; i < 5; i += 1) expect((await zaloguj(email, 'zle-haslo-przyklad')).status).toBe(400);
    const przed = s.wywolaniaAuth();
    expect(await odpowiedz(await zaloguj(email))).toEqual({ status: 429, tresc: { kod: 'za_duzo_prob' } });
    expect(s.wywolaniaAuth(), 'wstrzymana próba nie dochodzi do Supabase Auth').toBe(przed);
    await minelo(email, '14 minutes');
    expect((await zaloguj(email)).status).toBe(429);
    await minelo(email, '2 minutes');
    expect((await zaloguj(email)).status).toBe(200);
  });

  it('adres bez konta ma ten sam limit', async () => {
    const wyniki = [];
    for (let i = 0; i < 6; i += 1) wyniki.push((await zaloguj('brak-konta@example.com')).status);
    expect(wyniki).toEqual([400, 400, 400, 400, 400, 429]);
  });

  it('dziesięć równoczesnych błędnych prób: tylko pięć dochodzi do sprawdzenia hasła', async () => {
    const { email } = await s.konto();
    const wyniki = await Promise.all(Array.from({ length: 10 }, () => zaloguj(email, 'zle-haslo-przyklad')));
    expect(wyniki.filter((o) => o.status === 400)).toHaveLength(5);
    expect(wyniki.filter((o) => o.status === 429)).toHaveLength(5);
  });

  it('udane logowanie zeruje licznik haseł', async () => {
    const { email } = await s.konto();
    for (let runda = 0; runda < 2; runda += 1) {
      for (let i = 0; i < 4; i += 1) await zaloguj(email, 'zle-haslo-przyklad');
      expect((await zaloguj(email)).status).toBe(200);
    }
  });

  it('ponowne logowanie hasłem nie zeruje licznika błędnych kodów', async () => {
    const k = await s.zalogowany();
    const { id } = (await odpowiedz(await s.wyslij('POST', SCIEZKI_SESJI.totpRozpocznij, k))).tresc;
    const kod = () => s.wyslij('POST', SCIEZKI_SESJI.totpPotwierdz, { ...k, tresc: { id, kod: '000000' } });
    for (let i = 0; i < 4; i += 1) expect((await kod()).status).toBe(400);
    expect((await zaloguj(k.email)).status).toBe(200);
    expect((await kod()).status).toBe(400);
    expect((await kod()).status).toBe(429);
  });
});

describe('drugi składnik', () => {
  it('konfiguracja i kod dają sesję z drugim składnikiem, także przy kolejnym logowaniu', async () => {
    const k = await s.zalogowany();
    const start = await odpowiedz(await s.wyslij('POST', SCIEZKI_SESJI.totpRozpocznij, k));
    expect(start).toMatchObject({ status: 200, tresc: { qr: '<svg></svg>', sekret: 'SEKRET' } });

    const tresc = { id: start.tresc.id, kod: `${KOD_TOTP.slice(0, 3)} ${KOD_TOTP.slice(3)}` };
    const potwierdzenie = await odpowiedz(await s.wyslij('POST', SCIEZKI_SESJI.totpPotwierdz, { ...k, tresc }));
    expect(potwierdzenie).toMatchObject({ status: 200, tresc: { drugi_skladnik: true, totp: true } });
    expect(await odpowiedz(await s.wyslij('POST', SCIEZKI_SESJI.totpRozpocznij, k))).toEqual({
      status: 409,
      tresc: { kod: 'totp_istnieje' },
    });

    const kolejne = await odpowiedz(await zaloguj(k.email));
    expect(kolejne.tresc).toMatchObject({ drugi_skladnik: false, totp: true });
    const o = await s.wyslij('POST', SCIEZKI_SESJI.totpPotwierdz, {
      token: kolejne.tresc.token as string,
      tresc: { kod: KOD_TOTP },
    });
    expect(await odpowiedz(o)).toMatchObject({ status: 200, tresc: { drugi_skladnik: true } });
  });

  it('przerwaną konfigurację można zacząć od nowa', async () => {
    const k = await s.zalogowany();
    const pierwszy = await odpowiedz(await s.wyslij('POST', SCIEZKI_SESJI.totpRozpocznij, k));
    const drugi = await odpowiedz(await s.wyslij('POST', SCIEZKI_SESJI.totpRozpocznij, k));
    expect(drugi.status).toBe(200);
    expect(drugi.tresc.id).not.toBe(pierwszy.tresc.id);
  });

  it('bez sesji, bez konfiguracji i z niepoprawnym kodem nie ma drugiego składnika', async () => {
    const k = await s.zalogowany();
    const potwierdz = (tresc: object, token?: string) =>
      s.wyslij('POST', SCIEZKI_SESJI.totpPotwierdz, { tresc, ...(token ? { token } : {}) });
    expect((await potwierdz({ kod: KOD_TOTP })).status).toBe(401);
    expect((await s.wyslij('POST', SCIEZKI_SESJI.totpRozpocznij)).status).toBe(401);
    expect((await potwierdz({ kod: KOD_TOTP }, k.token)).status).toBe(409);
    expect((await potwierdz({ kod: '12345' }, k.token)).status).toBe(422);
  });
});

describe('kod z rejestracji', () => {
  const wyslanyTemu = (email: string, czas: string) =>
    s.sql('update auth.users set confirmation_sent_at = now() - $2::interval where email = $1', [email, czas]);

  it('po 14 minutach działa i daje dostęp osobie z listy', async () => {
    const { email } = await s.konto({ potwierdzone: false });
    await wyslanyTemu(email, '14 minutes 50 seconds');
    expect(await potwierdzKodKonta(s, email, `${KOD_REJESTRACJI.slice(0, 3)} ${KOD_REJESTRACJI.slice(3)}`)).toMatchObject({
      access_token: expect.any(String),
    });
    expect(await s.sql('select stan from redacta.osoby where email = $1', [email])).toEqual([{ stan: 'aktywna' }]);
  });

  it('po 15 minutach nie działa, choć Supabase Auth trzyma go przez godzinę', async () => {
    const { email } = await s.konto({ potwierdzone: false });
    await wyslanyTemu(email, '15 minutes 1 second');
    await expect(potwierdzKodKonta(s, email, KOD_REJESTRACJI)).rejects.toMatchObject({ status: 400, message: 'bledny_kod' });
  });

  it('pięć błędnych kodów wstrzymuje kolejne', async () => {
    const { email } = await s.konto({ potwierdzone: false });
    for (let i = 0; i < 5; i += 1) {
      await expect(potwierdzKodKonta(s, email, '000000')).rejects.toMatchObject({ status: 400 });
    }
    await expect(potwierdzKodKonta(s, email, KOD_REJESTRACJI)).rejects.toMatchObject({ status: 429 });
  });
});

it('logi mają zdarzenia, a nie mają adresu, hasła, kodu ani tokenów', async () => {
  const k = await s.zalogowany();
  await zaloguj(k.email, 'zle-haslo-przyklad');
  const { id } = (await odpowiedz(await s.wyslij('POST', SCIEZKI_SESJI.totpRozpocznij, k))).tresc;
  await s.wyslij('POST', SCIEZKI_SESJI.totpPotwierdz, { ...k, tresc: { id, kod: '135790' } });
  await s.wyslij('POST', SCIEZKI_SESJI.totpPotwierdz, { ...k, tresc: { id, kod: KOD_TOTP } });
  await uprawnienia(k);
  await uprawnienia({ token: k.token });
  await s.wyslij('POST', SCIEZKI_SESJI.odnow, { tresc: { token_odnowienia: k.tokenOdnowienia } });
  for (let i = 0; i < 5; i += 1) await zaloguj(k.email, 'zle-haslo-przyklad');
  await s.wyslij('POST', SCIEZKI_SESJI.wyloguj, k);
  await uprawnienia(k);
  s.awaria.wlaczona = true;
  await uprawnienia(k);

  const zdarzenia = log.map((w) => (JSON.parse(w) as { zdarzenie: string }).zdarzenie);
  expect(new Set(zdarzenia)).toEqual(
    new Set([
      'sesja.start', 'sesja.odmowa', 'sesja.totp', 'dostep.ok', 'sesja.kod', 'sesja.odnowienie', 'sesja.limit_prob',
      'sesja.koniec', 'dostep.sesja',
    ]),
  );
  const calosc = log.join('\n');
  const tajne = [
    k.email, k.email.split('@')[0]!, await skrotAdresu(k.email), HASLO, 'zle-haslo-przyklad', '135790', KOD_TOTP,
    k.token, k.tokenOdnowienia, k.urzadzenie, k.id,
  ];
  for (const t of tajne) expect(calosc).not.toContain(t);
});

function sesjaZTokenu(token: string) {
  const pola = JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()) as { session_id: string; aal: string };
  return { session_id: pola.session_id, aal: pola.aal };
}
