import { klientAuth, type WynikAuth } from './auth.ts';
import { BladApi } from './bledy.ts';

export interface KontoAuth {
  id: string;
  email: string;
  email_confirmed_at?: string | null;
  /** Ustawia go Auth przy wysyłce zaproszenia. */
  invited_at?: string | null;
  user_metadata?: { zaproszenie_iskt?: boolean };
}

export interface ZmianaKonta {
  password?: string;
  email?: string;
  /** Skrót klucza przeglądarki, która podała hasło przy rejestracji. */
  app_metadata?: { rejestracja: string };
  /**
   * Konto ISKT, którego rejestracja nie może zmienić. Osobno od `app_metadata`, bo Auth zapisuje cały obiekt
   * i równoczesna rejestracja mogłaby skasować znacznik. `null` usuwa pole.
   */
  user_metadata?: { zaproszenie_iskt: true | null };
}

export interface NoweKonto extends ZmianaKonta {
  email: string;
  password: string;
  email_confirm?: boolean;
}

/** Operacje Supabase Auth z kluczem systemowym: konta ISKT (ADR-003) i hasło niepotwierdzonego konta. */
export interface AuthAdmin {
  /** Wysyła link do ustawienia hasła. Wcześniej wysłany kod albo link przestaje działać. */
  zapros(email: string): Promise<WynikAuth<KontoAuth>>;
  znajdz(email: string): Promise<KontoAuth | undefined>;
  konto(id: string): Promise<KontoAuth | undefined>;
  /** Zakłada konto bez żadnej wiadomości. Zajęty adres daje kod `email_exists`. */
  utworz(konto: NoweKonto): Promise<WynikAuth<KontoAuth>>;
  /**
   * Zmiana hasła unieważnia wysłane kody i linki oraz kończy sesje. Samo `email`, także bez zmiany adresu,
   * też unieważnia kody. Metadane ich nie ruszają.
   */
  zmien(id: string, zmiana: ZmianaKonta): Promise<WynikAuth<KontoAuth>>;
  usun(id: string): Promise<WynikAuth<unknown>>;
}

export const losoweHaslo = () => `${crypto.randomUUID()}${crypto.randomUUID()}`;

/** Hasło takiego konta ustawia tylko właściciel adresu, linkiem. */
export const zaproszoneDoIskt = (konto: KontoAuth) =>
  Boolean(konto.invited_at || konto.user_metadata?.zaproszenie_iskt);

export function utworzAuthAdmin(adres: string, kluczSystemowy: string, pobierz: typeof fetch = fetch): AuthAdmin {
  const klient = klientAuth(adres, kluczSystemowy, pobierz);
  const wywolaj = <W>(metoda: string, sciezka: string, tresc?: object) =>
    klient<W>(metoda, sciezka, tresc, kluczSystemowy);
  return {
    zapros: (email) => wywolaj('POST', '/invite', { email }),
    async znajdz(email) {
      // `filter` to LIKE '%…%', więc znaki specjalne są poprzedzone ukośnikiem, a adres porównujemy jeszcze raz.
      const filtr = encodeURIComponent(email.replace(/[\\%_]/g, '\\$&'));
      const w = await wywolaj<{ users: KontoAuth[] }>('GET', `/admin/users?page=1&per_page=1000&filter=${filtr}`);
      if (!w.ok) throw new BladApi(503, 'auth_niedostepne');
      return w.dane.users.find((u) => u.email === email);
    },
    async konto(id) {
      const w = await wywolaj<KontoAuth>('GET', `/admin/users/${encodeURIComponent(id)}`);
      return w.ok ? w.dane : undefined;
    },
    utworz: (konto) => wywolaj('POST', '/admin/users', konto),
    zmien: (id, zmiana) => wywolaj('PUT', `/admin/users/${encodeURIComponent(id)}`, zmiana),
    usun: (id) => wywolaj('DELETE', `/admin/users/${encodeURIComponent(id)}`),
  };
}
