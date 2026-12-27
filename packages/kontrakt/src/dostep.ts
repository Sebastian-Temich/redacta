/** Logowanie i uprawnienia: umowa między API a serwisem, panelem ISKT i panelem Worda (W-03, W-04). */

/** Nagłówek z losowym znacznikiem urządzenia; serwer trzyma tylko jego skrót. */
export const NAGLOWEK_URZADZENIA = 'x-redacta-urzadzenie';

export const SCIEZKI_SESJI = {
  zaloguj: '/api/sesja/zaloguj',
  odnow: '/api/sesja/odnow',
  /**
   * Wysyłaj też `{ token_odnowienia }`: bez niego nie da się wylogować tokenem po terminie (401).
   * Sesja jest zakończona tylko po odpowiedzi 204.
   */
  wyloguj: '/api/sesja/wyloguj',
  totpRozpocznij: '/api/sesja/totp/rozpocznij',
  totpPotwierdz: '/api/sesja/totp/potwierdz',
  /** GET: kto jest zalogowany. */
  stan: '/api/sesja',
} as const;

export const SCIEZKA_UPRAWNIEN = '/api/uprawnienia';

/** Kod na nowym komputerze. Oba zapytania wymagają sesji i nagłówka NAGLOWEK_URZADZENIA. */
export const SCIEZKI_URZADZEN = {
  /** Wysyła kod na adres konta. Nowy kod unieważnia poprzedni. */
  kod: '/api/urzadzenia/kod',
  /** `{ kod }`; 204 oznacza potwierdzony komputer. */
  potwierdz: '/api/urzadzenia/potwierdz',
} as const;

export type RolaIskt = 'administrator' | 'ekspert' | 'zatwierdzajacy';

export interface StanSesji {
  /** Role w panelu ISKT; użytkownik organizacji ma pustą listę. */
  role: RolaIskt[];
  /** Sesja potwierdzona kodem z aplikacji. Bez tego API odrzuca operacje panelu ISKT. */
  drugi_skladnik: boolean;
  /** Konto ma już aplikację z kodami, więc wystarczy podać kod. */
  totp: boolean;
  /** Bez znacznika urządzenia w zapytaniu zawsze `false`. */
  urzadzenie_potwierdzone: boolean;
}

export interface OdpowiedzSesji extends StanSesji {
  token: string;
  token_odnowienia: string;
  /** Sekundy do końca ważności tokenu. */
  wazny_przez: number;
}

export interface OdpowiedzTotp {
  id: string;
  /** Kod QR jako SVG. */
  qr: string;
  sekret: string;
  uri: string;
}

/** `czeka`: konto bez dostępu od organizacji. Dostęp cofnięty i zablokowany to odpowiedź 403 z powodem. */
export type StanDostepu = 'czeka' | 'probna' | 'aktywna' | 'zalegla_platnosc' | 'wygasla';
export type PowodOdmowy = 'cofniety' | 'zablokowana';

export interface Uprawnienia {
  stan: StanDostepu;
  plan: 'pokazowy' | 'organizacja' | null;
  /** Identyfikatory list w licencji. */
  listy: string[];
  /** Ostatni dzień licencji, RRRR-MM-DD. */
  wazna_do: string | null;
  /** Ostatni dzień pełnego dostępu, razem z 14 dniami po terminie. */
  pelny_dostep_do: string | null;
  organizacja: string | null;
  jednostka: string | null;
}

export interface OdpowiedzBledu {
  kod: string;
  powod?: PowodOdmowy;
  szczegoly?: string;
  /** Identyfikator żądania z logu, przy awarii. */
  id?: string;
}

const STANY: readonly StanDostepu[] = ['czeka', 'probna', 'aktywna', 'zalegla_platnosc', 'wygasla'];

export function czyUprawnienia(dane: unknown): dane is Uprawnienia {
  if (typeof dane !== 'object' || dane === null) return false;
  const d = dane as Record<string, unknown>;
  const tekstAlboNull = (w: unknown) => w === null || typeof w === 'string';
  return (
    STANY.includes(d.stan as StanDostepu) &&
    (d.plan === null || d.plan === 'pokazowy' || d.plan === 'organizacja') &&
    Array.isArray(d.listy) &&
    d.listy.every((l) => typeof l === 'string') &&
    [d.wazna_do, d.pelny_dostep_do, d.organizacja, d.jednostka].every(tekstAlboNull)
  );
}
