import { BladApi } from './bledy.ts';

export interface TokenyAuth {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

export interface UzytkownikAuth {
  id: string;
  email: string;
  factors: { id: string; factor_type: string; status: string }[];
  email_confirmed_at?: string | null;
  /** Zmienia je tylko API kluczem serwisowym, nigdy sam użytkownik. */
  app_metadata?: { rejestracja?: string };
}

export type WynikAuth<W> = { ok: true; dane: W } | { ok: false; status: number; kod: string };

/** Supabase Auth widziane przez API. Aplikacje nigdy nie rozmawiają z nim same (ADR-002). */
export interface Auth {
  zaloguj(email: string, haslo: string): Promise<WynikAuth<TokenyAuth>>;
  odnow(tokenOdnowienia: string): Promise<WynikAuth<TokenyAuth>>;
  wyloguj(token: string): Promise<WynikAuth<unknown>>;
  /** Sprawdza podpis i ważność tokenu. */
  uzytkownik(token: string): Promise<WynikAuth<UzytkownikAuth>>;
  /**
   * Zakłada konto i wysyła kod. Niepotwierdzone konto dostaje tylko nowy kod, bez zmiany hasła, a dla
   * potwierdzonego Auth nic nie wysyła i zwraca zmyślony identyfikator.
   */
  zarejestruj(email: string, haslo: string): Promise<WynikAuth<{ id: string }>>;
  wyslijKod(email: string): Promise<WynikAuth<unknown>>;
  wyslijLink(email: string): Promise<WynikAuth<unknown>>;
  potwierdzRejestracje(email: string, kod: string): Promise<WynikAuth<TokenyAuth>>;
  potwierdzLink(rodzaj: 'recovery' | 'invite', token: string): Promise<WynikAuth<TokenyAuth>>;
  /** Kluczem serwisowym. `rejestracja` to skrót klucza przeglądarki, która podała to hasło. */
  ustawHaslo(id: string, haslo: string, rejestracja?: string): Promise<WynikAuth<UzytkownikAuth>>;
  dodajTotp(token: string): Promise<WynikAuth<{ id: string; totp: { qr_code: string; secret: string; uri: string } }>>;
  usunSkladnik(token: string, id: string): Promise<WynikAuth<unknown>>;
  potwierdzTotp(token: string, id: string, kod: string): Promise<WynikAuth<TokenyAuth>>;
}

const LIMIT_CZASU_MS = 10_000;

/** Klient REST: potrzebujemy kilku wywołań, więc bez pakietu supabase-js i jego pamięci sesji. */
export function utworzAuth(
  adres: string,
  klucz: string,
  kluczSerwisowy: string,
  pobierz: typeof fetch = fetch,
): Auth {
  async function wywolaj<W>(metoda: string, sciezka: string, tresc?: object, token?: string): Promise<WynikAuth<W>> {
    let odpowiedz: Response;
    let dane: unknown;
    try {
      odpowiedz = await pobierz(`${adres}/auth/v1${sciezka}`, {
        method: metoda,
        headers: {
          apikey: klucz,
          'content-type': 'application/json',
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        ...(tresc ? { body: JSON.stringify(tresc) } : {}),
        signal: AbortSignal.timeout(LIMIT_CZASU_MS),
      });
      const tekst = await odpowiedz.text();
      dane = tekst ? JSON.parse(tekst) : {};
    } catch {
      // Bez przyczyny: komunikat sieciowy może zawierać adres zapytania.
      throw new BladApi(503, 'auth_niedostepne');
    }
    if (odpowiedz.status >= 500) throw new BladApi(503, 'auth_niedostepne');
    if (!odpowiedz.ok) {
      const { error_code } = dane as { error_code?: unknown };
      return { ok: false, status: odpowiedz.status, kod: typeof error_code === 'string' ? error_code : '' };
    }
    return { ok: true, dane: dane as W };
  }

  return {
    zaloguj: (email, haslo) => wywolaj('POST', '/token?grant_type=password', { email, password: haslo }),
    odnow: (refresh_token) => wywolaj('POST', '/token?grant_type=refresh_token', { refresh_token }),
    wyloguj: (token) => wywolaj('POST', '/logout?scope=local', undefined, token),
    async uzytkownik(token) {
      const wynik = await wywolaj<UzytkownikAuth>('GET', '/user', undefined, token);
      // Auth pomija pole, gdy konto nie ma żadnego składnika.
      return wynik.ok ? { ok: true, dane: { ...wynik.dane, factors: wynik.dane.factors ?? [] } } : wynik;
    },
    zarejestruj: (email, haslo) => wywolaj('POST', '/signup', { email, password: haslo }),
    wyslijKod: (email) => wywolaj('POST', '/resend', { type: 'signup', email }),
    wyslijLink: (email) => wywolaj('POST', '/recover', { email }),
    potwierdzRejestracje: (email, kod) => wywolaj('POST', '/verify', { type: 'signup', email, token: kod }),
    potwierdzLink: (type, token_hash) => wywolaj('POST', '/verify', { type, token_hash }),
    ustawHaslo: (id, haslo, rejestracja) =>
      wywolaj(
        'PUT',
        `/admin/users/${encodeURIComponent(id)}`,
        { password: haslo, ...(rejestracja ? { app_metadata: { rejestracja } } : {}) },
        kluczSerwisowy,
      ),
    dodajTotp: (token) =>
      wywolaj('POST', '/factors', { factor_type: 'totp', friendly_name: 'Redacta', issuer: 'Redacta' }, token),
    usunSkladnik: (token, id) => wywolaj('DELETE', `/factors/${encodeURIComponent(id)}`, undefined, token),
    async potwierdzTotp(token, id, kod) {
      const sciezka = `/factors/${encodeURIComponent(id)}`;
      const wyzwanie = await wywolaj<{ id: string }>('POST', `${sciezka}/challenge`, {}, token);
      if (!wyzwanie.ok) return wyzwanie;
      return wywolaj('POST', `${sciezka}/verify`, { challenge_id: wyzwanie.dane.id, code: kod }, token);
    },
  };
}
