/** Reguły list dla panelu Worda (W-06, W-07, W-04, ADR-004). */
import { czyRegulyListy, type RegulyListy } from './lista.ts';

/**
 * GET: listy z licencji osoby. Wymaga sesji i potwierdzonego komputera. Z nagłówkiem `If-None-Match` równym
 * `znacznik` w cudzysłowie API odpowiada 304 bez treści, gdy nic się nie zmieniło.
 */
export const SCIEZKA_LIST = '/api/listy';

export interface ListaPanelu {
  id: string;
  nazwa: string;
  /** Numer obowiązującej wersji; `null`: żadna wersja nie obowiązuje, np. po wycofaniu jedynej. */
  wersja: string | null;
  /** Bez warunków spełnienia i wzorów (W-06/K8); `null` razem z `wersja`. */
  reguly: RegulyListy | null;
  /**
   * Od kiedy obowiązuje przepis punktu: identyfikator punktu i data RRRR-MM-DD. Punkt z przyszłą datą pomija kod,
   * który wywołuje silnik, bo silnik nie zna czasu (W-06/R7).
   */
  od: Record<string, string>;
}

export interface PaczkaList {
  /** Skrót treści; ta sama wartość jest w nagłówku `ETag`. */
  znacznik: string;
  listy: ListaPanelu[];
}

/** Kontrakt trasy. Testy API sprawdzają nim każdą odpowiedź i to, że każdy kod ma swój test. */
export const KONTRAKT_LIST = {
  sukces: [200, 304],
  bledy: {
    401: ['brak_sesji', 'sesja_wygasla'],
    /** `brak_dostepu` ma `powod`, gdy dostęp jest cofnięty albo zablokowany, a nie ma go konto spoza listy osób. */
    403: ['kod_wymagany', 'brak_dostepu'],
    500: ['blad_serwera'],
    503: ['auth_niedostepne'],
  },
} as const;

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const czyObiekt = (w: unknown): w is Record<string, unknown> => typeof w === 'object' && w !== null && !Array.isArray(w);

function czyListaPanelu(dane: unknown): dane is ListaPanelu {
  if (!czyObiekt(dane) || typeof dane.id !== 'string' || typeof dane.nazwa !== 'string' || !czyObiekt(dane.od)) return false;
  if (!Object.values(dane.od).every((d) => typeof d === 'string' && DATA.test(d))) return false;
  if (dane.wersja === null) return dane.reguly === null;
  return typeof dane.wersja === 'string' && czyRegulyListy(dane.reguly);
}

export const czyPaczkaList = (dane: unknown): dane is PaczkaList =>
  czyObiekt(dane) && typeof dane.znacznik === 'string' && Array.isArray(dane.listy) && dane.listy.every(czyListaPanelu);
