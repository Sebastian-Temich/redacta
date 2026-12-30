/** Logowanie i uprawnienia: umowa między API a serwisem, panelem ISKT i panelem Worda (W-03, W-04). */
import { czyLiczbaOdZera, czyObiekt, czyTekst, czyTekstAlboNull, czyZPolami, jednaZ } from './straznicy.ts';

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

/** Sprawdzenia w demo osoby; liczy je wyłącznie serwer (W-22). */
export interface PostepDemo {
  wykorzystane: number;
  limit: number;
}

export interface Uprawnienia {
  stan: StanDostepu;
  /** `demo`: osoba indywidualna, bez organizacji i bez daty końca. `pokazowy`: demo organizacji. */
  plan: 'pokazowy' | 'organizacja' | 'demo' | null;
  /** Tylko w planie `demo`. Wykorzystany limit nie zmienia stanu: historia i wzory działają dalej (W-22 R6). */
  demo?: PostepDemo;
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

export const czyPostepDemo = (dane: unknown): dane is PostepDemo =>
  czyObiekt(dane) && czyLiczbaOdZera(dane.wykorzystane) && czyLiczbaOdZera(dane.limit);

export function czyUprawnienia(d: unknown): d is Uprawnienia {
  return (
    czyObiekt(d) &&
    jednaZ(d.stan, STANY) &&
    (d.plan === null || jednaZ(d.plan, ['pokazowy', 'organizacja', 'demo'])) &&
    (d.plan === 'demo' ? czyPostepDemo(d.demo) : d.demo === undefined) &&
    Array.isArray(d.listy) &&
    d.listy.every(czyTekst) &&
    [d.wazna_do, d.pelny_dostep_do, d.organizacja, d.jednostka].every(czyTekstAlboNull)
  );
}

/** Wybór dostępu po rejestracji (W-22). Obie trasy to POST i wymagają sesji. */
export const SCIEZKI_DOSTEPU = {
  /** `WlaczenieDemo`; odpowiedź to `Uprawnienia`. Ponowienie daje to samo demo. */
  demo: '/api/dostep/demo',
  /** `ProsbaODostep`; odpowiedź to `StanProsby`. Ponowna prośba nadpisuje dane poprzedniej. */
  prosba: '/api/dostep/prosba',
} as const;

export type ZgodaDemo = 'praca_zawodowa' | 'regulamin_demo' | 'dokumenty_fikcyjne';
export const ZGODY_DEMO: readonly ZgodaDemo[] = ['praca_zawodowa', 'regulamin_demo', 'dokumenty_fikcyjne'];

export interface WlaczenieDemo {
  /** Zaznaczone zgody; potrzebne są wszystkie. Wersję tekstu i czas zapisuje serwer. */
  zgody: ZgodaDemo[];
}

export type RodzajOrganizacji = 'samorzad' | 'firma';

export interface ProsbaODostep {
  organizacja: string;
  rodzaj: RodzajOrganizacji;
  nip: string | null;
}

export interface StanProsby extends ProsbaODostep {
  stan: 'czeka' | 'przypisana' | 'odrzucona';
  /** Od kiedy osoba czeka, ISO 8601. */
  zlozono: string;
}

const SESJA_DOSTEPU = {
  401: ['brak_sesji', 'sesja_wygasla'],
  500: ['blad_serwera'],
  503: ['auth_niedostepne'],
} as const;
export const KONTRAKT_DEMO = {
  sukces: [200],
  bledy: {
    ...SESJA_DOSTEPU,
    403: ['brak_dostepu'],
    /** `demo_wykorzystane`: ten adres miał demo na koncie usuniętym w ciągu 12 miesięcy. */
    409: ['dostep_organizacji', 'demo_wykorzystane'],
    422: ['niepoprawne_dane', 'zgody', 'imie_nazwisko'],
  },
} as const;
export const KONTRAKT_PROSBY = {
  sukces: [200],
  bledy: {
    ...SESJA_DOSTEPU,
    403: ['brak_dostepu'],
    409: ['dostep_organizacji'],
    422: ['niepoprawne_dane', 'organizacja', 'rodzaj', 'nip'],
  },
} as const;

/** Żądania: kształt i nieznane pola. Wartości pól sprawdza baza, bo błąd ma wskazać pole. */
export const czyWlaczenieDemo = (dane: unknown): dane is WlaczenieDemo =>
  czyZPolami(dane, ['zgody']) && Array.isArray(dane.zgody) && dane.zgody.every((z) => jednaZ(z, ZGODY_DEMO));
export const czyProsbaODostep = (dane: unknown): dane is ProsbaODostep =>
  czyZPolami(dane, ['organizacja', 'rodzaj', 'nip']) && czyTekst(dane.organizacja) && czyTekst(dane.rodzaj) &&
  czyTekstAlboNull(dane.nip);
export const czyStanProsby = (dane: unknown): dane is StanProsby =>
  czyObiekt(dane) && czyTekst(dane.organizacja) && jednaZ(dane.rodzaj, ['samorzad', 'firma']) && czyTekstAlboNull(dane.nip) &&
  jednaZ(dane.stan, ['czeka', 'przypisana', 'odrzucona']) && czyTekst(dane.zlozono);
