import { Hono } from 'hono';
import type { OdpowiedzSesji, OdpowiedzTotp, StanSesji } from '../../../../packages/kontrakt/src/index.ts';
import type { TokenyAuth, WynikAuth } from '../auth.ts';
import { BladApi } from '../bledy.ts';
import { zapiszLog } from '../log.ts';
import { zLimitemProb } from '../proby.ts';
import { sprawdzSesje, tokenZadania, wymagajSesji, znacznikUrzadzenia } from '../sesja.ts';
import type { Kontekst, Sesja, Srodowisko, Zaleznosci } from '../srodowisko.ts';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function adresEmail(wartosc: unknown): string {
  const email = tekst(wartosc, 254).trim().toLowerCase();
  if (!EMAIL.test(email)) throw new BladApi(422, 'niepoprawne_dane');
  return email;
}

/** Kody Supabase Auth, po których sesji nie ma albo nie da się jej już użyć. */
const BRAK_SESJI_AUTH = ['session_not_found', 'session_expired', 'refresh_token_not_found'];

export async function polaZadania(c: Kontekst): Promise<Record<string, unknown>> {
  const dane: unknown = await c.req.json().catch(() => undefined);
  if (typeof dane !== 'object' || dane === null) throw new BladApi(422, 'niepoprawne_dane');
  return dane as Record<string, unknown>;
}

export function tekst(wartosc: unknown, limit: number): string {
  if (typeof wartosc !== 'string' || wartosc.length < 1 || wartosc.length > limit) {
    throw new BladApi(422, 'niepoprawne_dane');
  }
  return wartosc;
}

const czynnyTotp = (sesja: Sesja) =>
  sesja.uzytkownik.factors.find((f) => f.factor_type === 'totp' && f.status === 'verified');

const stanSesji = (sesja: Sesja): StanSesji => ({
  role: sesja.role,
  drugi_skladnik: sesja.drugiSkladnik,
  totp: czynnyTotp(sesja) !== undefined,
  urzadzenie_potwierdzone: sesja.urzadzeniePotwierdzone,
});

/** Nowe tokeny przechodzą tę samą kontrolę co zapytania, więc odnowienie nie przedłuży sesji ponad 30 dni. */
export async function odpowiedzSesji(z: Zaleznosci, c: Kontekst, tokeny: TokenyAuth): Promise<OdpowiedzSesji> {
  const sesja = await sprawdzSesje(z, tokeny.access_token, znacznikUrzadzenia(c));
  if (typeof sesja === 'string') {
    await z.auth.wyloguj(tokeny.access_token);
    zapiszLog(c, 'dostep.sesja', sesja);
    throw new BladApi(401, sesja === 'wygasla' ? 'sesja_wygasla' : 'brak_sesji');
  }
  return {
    token: tokeny.access_token,
    token_odnowienia: tokeny.refresh_token,
    wazny_przez: tokeny.expires_in,
    ...stanSesji(sesja),
  };
}

/** Wspólne logowanie serwisu, panelu ISKT i panelu Worda. */
export function trasySesji(z: Zaleznosci) {
  const { auth, baza } = z;
  const trasy = new Hono<Srodowisko>();
  const sesjaWymagana = wymagajSesji(z);

  trasy.post('/zaloguj', async (c) => {
    const pola = await polaZadania(c);
    const email = adresEmail(pola.email);
    const haslo = tekst(pola.haslo, 128);

    const wynik = await zLimitemProb(baza, email, 'haslo', async () => {
      const w = await auth.zaloguj(email, haslo);
      if (w.ok) return { ok: true as const, tokeny: w.dane };
      if (w.status === 429) throw new BladApi(503, 'auth_niedostepne');
      // Auth zwraca ten kod dopiero po poprawnym haśle, więc odpowiedź nie zdradza, czy adres ma konto.
      if (w.kod === 'email_not_confirmed') return { ok: true as const, tokeny: undefined };
      return { ok: false as const };
    }).catch((blad: unknown) => {
      if (blad instanceof BladApi && blad.status === 429) zapiszLog(c, 'sesja.limit_prob');
      throw blad;
    });
    if (!wynik.ok) {
      zapiszLog(c, 'sesja.odmowa', 'zle_dane');
      throw new BladApi(400, 'zle_dane');
    }
    if (!wynik.tokeny) {
      zapiszLog(c, 'sesja.odmowa', 'adres_niepotwierdzony');
      throw new BladApi(403, 'adres_niepotwierdzony');
    }
    const odpowiedz = await odpowiedzSesji(z, c, wynik.tokeny);
    zapiszLog(c, 'sesja.start');
    return c.json(odpowiedz);
  });

  trasy.post('/odnow', async (c) => {
    const wynik = await auth.odnow(tekst((await polaZadania(c)).token_odnowienia, 4096));
    if (!wynik.ok) {
      if (wynik.status === 429) throw new BladApi(503, 'auth_niedostepne');
      zapiszLog(c, 'dostep.sesja', 'odnowienie');
      throw new BladApi(401, 'brak_sesji');
    }
    const odpowiedz = await odpowiedzSesji(z, c, wynik.dane);
    zapiszLog(c, 'sesja.odnowienie');
    return c.json(odpowiedz);
  });

  /** Czy sesji już nie ma. Limit Auth to awaria, bo sesja mogła zostać. */
  function zakonczona(wynik: WynikAuth<unknown>): boolean {
    if (wynik.ok) return true;
    if (wynik.status === 429) throw new BladApi(503, 'auth_niedostepne');
    return BRAK_SESJI_AUTH.includes(wynik.kod);
  }

  // Auth nie wyloguje tokenem po terminie (godzina), więc wtedy sesję kończy token odnowienia: nowy token i wylogowanie.
  trasy.post('/wyloguj', async (c) => {
    const pola = (await c.req.json().catch(() => null)) as { token_odnowienia?: unknown } | null;
    const odnowienie = pola?.token_odnowienia === undefined ? undefined : tekst(pola.token_odnowienia, 4096);
    const token = tokenZadania(c);

    let koniec = token !== undefined && zakonczona(await auth.wyloguj(token));
    if (!koniec && odnowienie) {
      const nowe = await auth.odnow(odnowienie);
      koniec = zakonczona(nowe.ok ? await auth.wyloguj(nowe.dane.access_token) : nowe);
    }
    if (!koniec) {
      zapiszLog(c, 'dostep.sesja', 'wylogowanie');
      throw new BladApi(401, 'brak_sesji');
    }
    zapiszLog(c, 'sesja.koniec');
    return c.body(null, 204);
  });

  trasy.get('/', sesjaWymagana, (c) => c.json(stanSesji(c.get('sesja'))));

  trasy.post('/totp/rozpocznij', sesjaWymagana, async (c) => {
    const sesja = c.get('sesja');
    if (czynnyTotp(sesja)) throw new BladApi(409, 'totp_istnieje');
    // Przerwana konfiguracja zostawia niepotwierdzony składnik, a Auth nie przyjmie drugiego o tej samej nazwie.
    for (const f of sesja.uzytkownik.factors) await auth.usunSkladnik(sesja.token, f.id);
    const wynik = await auth.dodajTotp(sesja.token);
    if (!wynik.ok) throw new BladApi(409, 'totp_odrzucone');
    const { id, totp } = wynik.dane;
    return c.json({ id, qr: totp.qr_code, sekret: totp.secret, uri: totp.uri } satisfies OdpowiedzTotp);
  });

  /** Pierwszy kod po konfiguracji (z `id`) i kod przy kolejnym logowaniu (bez `id`). */
  trasy.post('/totp/potwierdz', sesjaWymagana, async (c) => {
    const sesja = c.get('sesja');
    const pola = await polaZadania(c);
    const kod = tekst(pola.kod, 20).replace(/\s/g, '');
    if (!/^\d{6}$/.test(kod)) throw new BladApi(422, 'niepoprawne_dane');
    const id = czynnyTotp(sesja)?.id ?? sesja.uzytkownik.factors.find((f) => f.id === pola.id)?.id;
    if (!id) throw new BladApi(409, 'totp_brak');

    const wynik = await zLimitemProb(baza, sesja.uzytkownik.email, 'kod', () =>
      auth.potwierdzTotp(sesja.token, id, kod),
    ).catch((blad: unknown) => {
      if (blad instanceof BladApi && blad.status === 429) zapiszLog(c, 'sesja.limit_prob');
      throw blad;
    });
    if (!wynik.ok) {
      zapiszLog(c, 'sesja.odmowa', 'bledny_kod');
      throw new BladApi(400, 'bledny_kod');
    }
    const odpowiedz = await odpowiedzSesji(z, c, wynik.dane);
    zapiszLog(c, 'sesja.totp');
    return c.json(odpowiedz);
  });

  return trasy;
}
