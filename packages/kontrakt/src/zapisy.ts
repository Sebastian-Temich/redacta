/** Zapisy na start (W-24, ADR-009). */
import { czyObiekt, czyTekst, czyTekstAlboNull, czyZPolami, HEX_64, jednaZ, pasuje, UUID } from './straznicy.ts';

export const SCIEZKI_ZAPISOW = {
  /** POST bez logowania: `NowyZapis`. Odpowiedź jest taka sama dla adresu z listy i spoza niej (R2). */
  zapis: '/api/zapisy',
  /** POST bez logowania: `PotwierdzenieZapisu`. */
  potwierdz: '/api/zapisy/potwierdz',
  /** POST bez logowania: `WypisanieZapisu`. */
  wypisz: '/api/zapisy/wypisz',
  /** GET, POST (`NowyMojZapis`) i DELETE osoby zalogowanej; odpowiedź: `MojZapis`. Adres pochodzi wyłącznie z sesji. */
  moje: '/api/zapisy/moje',
} as const;
/** Panel ISKT. GET: `ZapisNaStart[]`. */
export const SCIEZKA_LISTY_ZAPISOW = '/api/admin/zapisy';
/** GET: lista jako plik CSV. */
export const SCIEZKA_PLIKU_ZAPISOW = '/api/admin/zapisy.csv';
/** DELETE */
export const sciezkaZapisu = (id: string) => `${SCIEZKA_LISTY_ZAPISOW}/${encodeURIComponent(id)}`;

export type MiejsceUzycia = 'urzad' | 'firma' | 'iod' | 'samodzielnie';
export const MIEJSCA_UZYCIA: readonly MiejsceUzycia[] = ['urzad', 'firma', 'iod', 'samodzielnie'];

export interface NowyZapis {
  email: string;
  organizacja: string | null;
  miejsce: MiejsceUzycia;
  prezentacja: boolean;
  /** Ścieżka strony z formularzem, np. `/`. */
  strona: string;
}

export interface PotwierdzenieZapisu {
  /** Z linku w wiadomości, 64 znaki szesnastkowe. */
  token: string;
}

export interface WypisanieZapisu {
  id: string;
  /** HMAC identyfikatora zapisu z kluczem serwera, 64 znaki szesnastkowe. */
  token: string;
}

/** „Powiadom mnie”: na koncie w serwisie albo w panelu Worda. */
export interface NowyMojZapis {
  strona: 'konto' | 'word';
}

export interface MojZapis {
  zapisany: boolean;
}

export interface ZapisNaStart extends NowyZapis {
  id: string;
  zgoda_wersja: string;
  /** ISO 8601. */
  zgoda_kiedy: string;
  potwierdzono: string;
}

const AWARIA = { 500: ['blad_serwera'] } as const;
const SESJA = { ...AWARIA, 401: ['brak_sesji', 'sesja_wygasla'], 503: ['auth_niedostepne'] } as const;
const ADMIN = { ...SESJA, 403: ['brak_roli', 'brak_drugiego_skladnika'] } as const;

export const KONTRAKT_ZAPISU_NA_START = {
  sukces: [200],
  bledy: { ...AWARIA, 422: ['niepoprawne_dane', 'email', 'organizacja', 'miejsce'], 429: ['za_duzo_prob'] },
} as const;
/** Potwierdzenie i wypisanie. */
export const KONTRAKT_TOKENU_ZAPISU = { sukces: [200], bledy: { ...AWARIA, 400: ['zly_token'], 429: ['za_duzo_prob'] } } as const;
/** 403 i 422 tylko przy dodaniu: zapisać się z konta może osoba w demo. */
export const KONTRAKT_MOJEGO_ZAPISU = {
  sukces: [200],
  bledy: { ...SESJA, 403: ['brak_dostepu'], 422: ['niepoprawne_dane'] },
} as const;
export const KONTRAKT_LISTY_ZAPISOW = { sukces: [200], bledy: ADMIN } as const;
export const KONTRAKT_USUNIECIA_ZAPISU = { sukces: [204], bledy: { ...ADMIN, 404: ['nie_znaleziono'] } } as const;

const POLA_ZAPISU = ['email', 'organizacja', 'miejsce', 'prezentacja', 'strona'];

/** Kształt żądania; adres, miejsce i długości sprawdza baza, bo błąd ma wskazać pole. */
export const czyNowyZapis = (d: unknown): d is NowyZapis =>
  czyZPolami(d, POLA_ZAPISU) && [d.email, d.miejsce, d.strona].every(czyTekst) && czyTekstAlboNull(d.organizacja) &&
  typeof d.prezentacja === 'boolean';
export const czyPotwierdzenieZapisu = (d: unknown): d is PotwierdzenieZapisu =>
  czyZPolami(d, ['token']) && pasuje(d.token, HEX_64);
export const czyWypisanieZapisu = (d: unknown): d is WypisanieZapisu =>
  czyZPolami(d, ['id', 'token']) && pasuje(d.id, UUID) && pasuje(d.token, HEX_64);
export const czyNowyMojZapis = (d: unknown): d is NowyMojZapis => czyZPolami(d, ['strona']) && jednaZ(d.strona, ['konto', 'word']);
export const czyMojZapis = (d: unknown): d is MojZapis => czyObiekt(d) && typeof d.zapisany === 'boolean';
export const czyListaZapisow = (dane: unknown): dane is ZapisNaStart[] =>
  Array.isArray(dane) &&
  dane.every(
    (z) =>
      czyZPolami(z, [...POLA_ZAPISU, 'id', 'zgoda_wersja', 'zgoda_kiedy', 'potwierdzono']) &&
      [z.id, z.email, z.strona, z.zgoda_wersja, z.zgoda_kiedy, z.potwierdzono].every(czyTekst) &&
      jednaZ(z.miejsce, MIEJSCA_UZYCIA) && czyTekstAlboNull(z.organizacja) && typeof z.prezentacja === 'boolean',
  );
