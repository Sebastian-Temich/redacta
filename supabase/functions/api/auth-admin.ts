import { klientAuth, type WynikAuth } from './auth.ts';

export interface KontoAuth {
  id: string;
  email: string;
  email_confirmed_at?: string | null;
}

/** Operacje Supabase Auth z kluczem systemowym: konta ISKT. Klucz nie służy do niczego innego (ADR-003). */
export interface AuthAdmin {
  /** Zakłada konto i wysyła link do ustawienia hasła. Dla niepotwierdzonego konta wysyła go ponownie. */
  zapros(email: string): Promise<WynikAuth<KontoAuth>>;
  znajdz(email: string): Promise<KontoAuth | undefined>;
  konto(id: string): Promise<KontoAuth | undefined>;
  /** Konto z potwierdzonym adresem i hasłem, bez wiadomości. */
  utworz(email: string, haslo: string): Promise<WynikAuth<KontoAuth>>;
  usun(id: string): Promise<WynikAuth<unknown>>;
}

export function utworzAuthAdmin(adres: string, kluczSystemowy: string, pobierz: typeof fetch = fetch): AuthAdmin {
  const klient = klientAuth(adres, kluczSystemowy, pobierz);
  const wywolaj = <W>(metoda: string, sciezka: string, tresc?: object) =>
    klient<W>(metoda, sciezka, tresc, kluczSystemowy);
  return {
    zapros: (email) => wywolaj('POST', '/invite', { email }),
    async znajdz(email) {
      // Auth szuka fragmentu adresu, więc dokładne porównanie robimy tutaj.
      const w = await wywolaj<{ users: KontoAuth[] }>(
        'GET',
        `/admin/users?per_page=1000&filter=${encodeURIComponent(email)}`,
      );
      return w.ok ? w.dane.users.find((u) => u.email === email) : undefined;
    },
    async konto(id) {
      const w = await wywolaj<KontoAuth>('GET', `/admin/users/${encodeURIComponent(id)}`);
      return w.ok ? w.dane : undefined;
    },
    utworz: (email, password) => wywolaj('POST', '/admin/users', { email, password, email_confirm: true }),
    usun: (id) => wywolaj('DELETE', `/admin/users/${encodeURIComponent(id)}`),
  };
}
