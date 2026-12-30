import type { Context } from 'hono';
import type { Auth, UzytkownikAuth } from './auth.ts';
import type { AuthAdmin } from './auth-admin.ts';
import type { Baza, Tozsamosc } from './baza.ts';
import type { Poczta } from './poczta.ts';
import type { RolaIskt } from '../../../packages/kontrakt/src/index.ts';

export interface Zaleznosci {
  auth: Auth;
  baza: Baza;
  authAdmin: AuthAdmin;
  poczta: Poczta;
  /** Początek odnośników w wiadomościach, np. https://localhost:3443. */
  adresAplikacji: string;
  /** Praca po wysłaniu odpowiedzi. Sama obsługuje swoje błędy. */
  wTle(praca: Promise<void>): void;
  /** Najkrótszy czas odpowiedzi rejestracji w ms, żeby nie zdradzał, czy adres ma konto (W-02 R5). */
  czasRejestracji: number;
  /**
   * Klucz HMAC śladu demo i tokenu wypisania (ADR-008, ADR-009). Do bazy idzie tylko gotowy skrót, więc kopia bazy
   * nie pozwala go odtworzyć. Brak: trasy, które go potrzebują, odmawiają.
   */
  kluczHmac?: string;
}

/** 32 bajty szesnastkowo. Nieustawiona zmienna może dojść z config.toml jako dosłowne `env(NAZWA)`, więc to nie klucz. */
export const kluczHmac = (wartosc: string | undefined) => (/^[0-9a-f]{64}$/.test(wartosc ?? '') ? { kluczHmac: wartosc! } : {});

export interface Sesja {
  token: string;
  kto: Tozsamosc;
  uzytkownik: UzytkownikAuth;
  role: RolaIskt[];
  drugiSkladnik: boolean;
  urzadzeniePotwierdzone: boolean;
}

/** Zmienne żądania; `sesja` jest dostępna za `wymagajSesji`. */
export interface Srodowisko {
  Variables: { id: string; sesja: Sesja };
}

export type Kontekst = Context<Srodowisko>;
