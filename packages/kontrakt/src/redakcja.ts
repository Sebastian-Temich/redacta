/**
 * Panel ISKT: przepisy, listy, umowy testowe i publikacja (W-06). Trasy /api/redakcja wymagają kodu TOTP i roli
 * eksperta albo zatwierdzającego; administrator ma w /api/admin tylko nazwy list i ustawienie.
 */
import type { StanPunktu, TrescListy, UmowaTestowa } from './lista.ts';

/** Wersja jednostki przepisu w okresie obowiązywania. */
export interface PrzepisDane {
  /** Np. „art. 28 ust. 3 lit. a”. */
  oznaczenie: string;
  tresc: string;
  /** RRRR-MM-DD */
  od: string;
  /** Ostatni dzień obowiązywania; `null`: bez końca. */
  do: string | null;
}
export interface RegulacjaDane {
  nazwa: string;
  numer: string;
  /** Adres źródła, https. */
  zrodlo: string;
}

/** GET /api/redakcja/regulacje */
export interface Regulacja extends RegulacjaDane {
  id: string;
  wersja: number;
  przepisy: (PrzepisDane & { id: string; wersja: number })[];
}

export type StanWersji = 'szkic' | 'opublikowana' | 'wycofana';

/** GET /api/admin/listy: listy, które można dać w licencji. */
export interface NazwaListy {
  id: string;
  nazwa: string;
}

/** GET /api/redakcja/listy */
export interface ListaKontrolna {
  id: string;
  nazwa: string;
  /** Numer wersji, na której pracują klienci. */
  obowiazujaca: string | null;
  /** Od najnowszej. */
  wersje: { numer: string; stan: StanWersji; obowiazuje_od: string | null }[];
}

/** POST /api/redakcja/listy i POST /api/redakcja/listy/:id/szkic */
export interface NowySzkic {
  lista: string;
  numer: string;
}

/** PUT /api/redakcja/listy/:id/wersje/:numer */
export interface SzkicDane {
  /** Rewizja, którą widział ekspert. Inna w bazie daje 409 `konflikt_wersji`. */
  rewizja: number;
  powod: string;
  tresc: TrescListy;
}

/** Ocena testów liczona przez bazę dla aktualnej treści szkicu (W-06/R4). */
export interface OcenaTestow {
  dokumenty: number;
  /** Dokumenty z wynikiem dla tej treści. */
  sprawdzone: number;
  /** Wyniki punktów inne niż oczekiwane. */
  rozne: number;
  zaliczone: boolean;
}

export type WynikiPunktow = Record<string, StanPunktu>;

export interface DokumentTestu {
  id: string;
  nazwa: string;
  oczekiwane: WynikiPunktow;
  /** `null`: brak wyniku dla aktualnej treści szkicu i tekstu umowy. */
  wyniki: WynikiPunktow | null;
  /** Wynik wersji, na której powstał szkic. */
  poprzednie: WynikiPunktow | null;
}

/** GET /api/redakcja/listy/:id/wersje/:numer */
export interface WersjaListy {
  lista: { id: string; nazwa: string };
  numer: string;
  stan: StanWersji;
  rewizja: number;
  powod: string | null;
  obowiazuje_od: string | null;
  tresc: TrescListy;
  /** Wersja, na której powstał szkic. */
  poprzednia: { numer: string; tresc: TrescListy } | null;
  /** Numer wersji, na której teraz pracują klienci. */
  obowiazujaca: string | null;
  /** Numer wersji, na której klienci będą pracować bez tej wersji; `null`: lista zniknie z Worda. */
  po_wycofaniu: string | null;
  /** Osoba zalogowana zapisywała ten szkic, więc publikacja wymaga uzasadnienia (R5). */
  wlasny: boolean;
  /** Czy wolno zatwierdzić własny szkic. */
  wlasne_szkice: boolean;
  ocena: OcenaTestow;
  dokumenty: DokumentTestu[];
}

/** POST /api/redakcja/listy/:id/wersje/:numer/publikacja */
export interface PublikacjaDane {
  rewizja: number;
  /** RRRR-MM-DD, od północy w Warszawie; `null`: od razu. */
  od: string | null;
  uzasadnienie: string | null;
}

/** GET /api/redakcja/umowy-testowe; tekst jest dopiero w szczegółach. */
export interface UmowaTestowaNaLiscie {
  id: string;
  lista: string;
  nazwa: string;
  punkty: number;
}
/** GET /api/redakcja/umowy-testowe/:id */
export interface UmowaTestowaSzczegoly extends UmowaTestowa {
  id: string;
  lista: string;
  rewizja: number;
}

/** GET i PUT /api/admin/ustawienia */
export interface UstawieniaPublikacji {
  wlasne_szkice: boolean;
}
