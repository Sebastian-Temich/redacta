/** Konto w serwisie: umowa między API a serwisem Redacty (W-02). */
import { czyUprawnienia, type PowodOdmowy, type StanProsby, type Uprawnienia } from './dostep.ts';

export const SCIEZKI_KONTA = {
  /** GET: dane konta i dostęp. DELETE: usunięcie konta. */
  konto: '/api/konto',
  /** GET: „Moje konto” w panelu Worda (`KontoPanelu`). Wymaga sesji i potwierdzonego komputera. */
  panel: '/api/konto/panel',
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
  /** Osoba może włączyć demo: nie ma go i nie jest na liście żadnej organizacji (W-22). Brak pola: starsze API. */
  wybor_dostepu?: boolean;
  /** Prośba o dostęp przez organizację; `null`, gdy jej nie ma. Brak pola: starsze API. */
  prosba?: StanProsby | null;
}

/** Lista,której obowiązująca wersja różni się od tej z ostatniego sprawdzenia osoby (W-13/K2, W-08/R6). */
export interface ZmianaListy {
  lista: string;
  nazwa: string;
  /** Wersja z ostatniego sprawdzenia osoby. */
  wersja: string;
  /** Ile punktów zmieniono, dodano albo usunięto. */
  punkty: number;
}

export interface KontoPanelu {
  dostep: Uprawnienia;
  /** Bieżący miesiąc w Warszawie, RRRR-MM. */
  miesiac: string;
  /** Sprawdzenia całej jednostki w tym miesiącu: sama liczba, bez limitu i bez osób (W-13 Z1). */
  sprawdzenia: number;
  zmiany: ZmianaListy[];
}

/** Kontrakt trasy `SCIEZKI_KONTA.panel`. Test API pilnuje, że każdy kod ma swój test. */
export const KONTRAKT_KONTA_PANELU = {
  sukces: [200],
  bledy: {
    401: ['brak_sesji', 'sesja_wygasla'],
    /** `brak_dostepu` ma `powod`, gdy dostęp jest cofnięty albo zablokowany, a nie ma go konto spoza listy osób. */
    403: ['kod_wymagany', 'brak_dostepu'],
    500: ['blad_serwera'],
    503: ['auth_niedostepne'],
  },
} as const;

const czyLiczba = (w: unknown) => Number.isInteger(w) && (w as number) >= 0;

export function czyKontoPanelu(dane: unknown): dane is KontoPanelu {
  if (typeof dane !== 'object' || dane === null) return false;
  const d = dane as Record<string, unknown>;
  return (
    czyUprawnienia(d.dostep) &&
    typeof d.miesiac === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(d.miesiac) &&
    czyLiczba(d.sprawdzenia) &&
    Array.isArray(d.zmiany) &&
    d.zmiany.every((z: Partial<ZmianaListy> | null) =>
      typeof z === 'object' && z !== null && [z.lista, z.nazwa, z.wersja].every((w) => typeof w === 'string') && czyLiczba(z.punkty),
    )
  );
}

export interface DaneZaproszenia {
  email: string;
  imie_nazwisko: string;
  organizacja: string;
}
