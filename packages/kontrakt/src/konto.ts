/** Konto w serwisie: umowa między API a serwisem Redacty (W-02). */
import type { PowodOdmowy, Uprawnienia } from './dostep.ts';

export const SCIEZKI_KONTA = {
  /** GET: dane konta i dostęp. DELETE: usunięcie konta. */
  konto: '/api/konto',
  rejestracja: '/api/konto/rejestracja',
  potwierdz: '/api/konto/potwierdz',
  kod: '/api/konto/kod',
  haslo: '/api/konto/haslo',
  noweHaslo: '/api/konto/haslo/nowe',
  zaproszenie: '/api/konto/zaproszenie',
} as const;

export const HASLO_MIN_ZNAKOW = 12;
/** Supabase Auth odrzuca dłuższe hasła. Polska litera zajmuje dwa bajty. */
export const HASLO_MAX_BAJTOW = 72;

export type BladHasla = 'haslo_za_krotkie' | 'haslo_za_dlugie';

export function sprawdzHaslo(haslo: string): BladHasla | undefined {
  if ([...haslo].length < HASLO_MIN_ZNAKOW) return 'haslo_za_krotkie';
  if (new TextEncoder().encode(haslo).length > HASLO_MAX_BAJTOW) return 'haslo_za_dlugie';
  return undefined;
}

export interface Rejestracja {
  imie_nazwisko: string;
  email: string;
  haslo: string;
  regulamin: boolean;
  /** Losowa wartość z tej przeglądarki. Ta sama przy potwierdzeniu dowodzi, że hasło ustawiła ta sama osoba. */
  klucz: string;
}

export interface DaneKonta {
  imie_nazwisko: string | null;
  email: string;
  dostep: Uprawnienia | { stan: PowodOdmowy };
}

export interface DaneZaproszenia {
  email: string;
  imie_nazwisko: string;
  organizacja: string;
}
