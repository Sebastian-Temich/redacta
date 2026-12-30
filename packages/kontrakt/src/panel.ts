/** Reguły list dla panelu Worda (W-06, W-07, W-04, ADR-004). */
import { czyRegulyListy, czyRegulyListyWersji2, type RegulyListy, type RegulyListyWersji2, type RodzajListy } from './lista.ts';

/**
 * GET: listy z licencji osoby. Wymaga sesji i potwierdzonego komputera. Z nagłówkiem `If-None-Match` równym
 * `znacznik` w cudzysłowie API odpowiada 304 bez treści, gdy nic się nie zmieniło.
 */
export const SCIEZKA_LIST = '/api/listy';
/** Listy razem z przeglądem ogólnym (`PaczkaListWersji2`). Bez parametru zostaje dotychczasowy kształt (ADR-011). */
export const SCIEZKA_LIST_WERSJI_2 = `${SCIEZKA_LIST}?wersja=2`;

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

export interface ListaPaneluWersji2 extends Omit<ListaPanelu, 'reguly'> {
  /** Ten sam co w `reguly`; jest też tutaj, bo lista bez obowiązującej wersji nie ma reguł. */
  rodzaj: RodzajListy;
  reguly: RegulyListyWersji2 | null;
}

export interface PaczkaListWersji2 extends Omit<PaczkaList, 'listy'> {
  listy: ListaPaneluWersji2[];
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

function czyWpis(dane: unknown, czyReguly: (reguly: unknown) => boolean): dane is Record<string, unknown> {
  if (!czyObiekt(dane) || typeof dane.id !== 'string' || typeof dane.nazwa !== 'string' || !czyObiekt(dane.od)) return false;
  if (!Object.values(dane.od).every((d) => typeof d === 'string' && DATA.test(d))) return false;
  if (dane.wersja === null) return dane.reguly === null;
  return typeof dane.wersja === 'string' && czyReguly(dane.reguly);
}
const czyWpisWersji2 = (dane: unknown) =>
  czyObiekt(dane) && (dane.rodzaj === 'szczegolowa' || dane.rodzaj === 'ogolna') &&
  czyWpis(dane, (reguly) => czyRegulyListyWersji2(reguly) && reguly.rodzaj === dane.rodzaj);

const czyPaczka = (dane: unknown, czyLista: (lista: unknown) => boolean) =>
  czyObiekt(dane) && typeof dane.znacznik === 'string' && Array.isArray(dane.listy) && dane.listy.every((l) => czyLista(l));

export const czyPaczkaList = (dane: unknown): dane is PaczkaList => czyPaczka(dane, (l) => czyWpis(l, czyRegulyListy));
export const czyPaczkaListWersji2 = (dane: unknown): dane is PaczkaListWersji2 => czyPaczka(dane, czyWpisWersji2);
