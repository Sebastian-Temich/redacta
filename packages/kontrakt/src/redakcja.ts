/**
 * Panel ISKT: przepisy, listy, umowy testowe i publikacja (W-06). Trasy /api/redakcja wymagają kodu TOTP i roli
 * eksperta albo zatwierdzającego; administrator ma w /api/admin tylko nazwy list i ustawienie.
 */
import type { RolaIskt } from './dostep.ts';
import type { PewnoscRodzaju, RodzajListy, StanPunktu, TrescListy, UmowaTestowa } from './lista.ts';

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

/** GET /api/admin/listy: listy, które można dać w licencji. Przeglądu ogólnego tu nie ma, bo dostaje go każdy (W-19/R1). */
export interface NazwaListy {
  id: string;
  nazwa: string;
}

/** GET /api/redakcja/listy: przegląd ogólny pierwszy, reszta według nazwy. */
export interface ListaKontrolna {
  id: string;
  nazwa: string;
  /** API oddaje zawsze. Brak oznacza `szczegolowa`. */
  rodzaj?: RodzajListy;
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
  /** Dokumenty bez oczekiwanego rodzaju. Tylko gdy lista ma frazy rozpoznania (W-19/R5). */
  bez_rodzaju?: number;
  /** Sprawdzone dokumenty z rozpoznanym rodzajem innym niż oczekiwany. Tylko gdy lista ma frazy rozpoznania. */
  inny_rodzaj?: number;
  zaliczone: boolean;
}

/** W przeglądzie ogólnym wartości to `WidocznoscPunktu`: `pokazany` albo `ukryty`. */
export type WynikiPunktow = Record<string, StanPunktu>;

export interface DokumentTestu {
  id: string;
  nazwa: string;
  oczekiwane: WynikiPunktow;
  /** `null`: brak wyniku dla aktualnej treści szkicu i tekstu umowy. */
  wyniki: WynikiPunktow | null;
  /** Wynik wersji, na której powstał szkic. */
  poprzednie: WynikiPunktow | null;
  /** `null`: ekspert go jeszcze nie wpisał. */
  oczekiwany_rodzaj?: PewnoscRodzaju | null;
  /** `null`: brak wyniku albo lista bez fraz rozpoznania. */
  rozpoznany_rodzaj?: PewnoscRodzaju | null;
}

/** GET /api/redakcja/listy/:id/wersje/:numer */
export interface WersjaListy {
  lista: { id: string; nazwa: string; rodzaj?: RodzajListy };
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

/**
 * Dodanie, które można ponowić po utracie odpowiedzi. Panel nadaje UUID raz na formularz: ta sama operacja z tą samą
 * treścią zwraca istniejący obiekt, a z inną daje 409 `operacja_uzyta`.
 */
export interface Operacja {
  operacja: string;
}
export interface ZapisanyObiekt {
  id: string;
}

/** Wejście (ciało JSON) i odpowiedź każdej trasy. `null`: trasa nie czyta ciała. */
export interface OperacjeRedakcji {
  'GET /api/redakcja/regulacje': { wejscie: null; wyjscie: Regulacja[] };
  'POST /api/redakcja/regulacje': { wejscie: RegulacjaDane & Operacja; wyjscie: ZapisanyObiekt };
  'PUT /api/redakcja/regulacje/:id': { wejscie: RegulacjaDane & { wersja: number }; wyjscie: ZapisanyObiekt };
  'POST /api/redakcja/regulacje/:id/przepisy': { wejscie: PrzepisDane; wyjscie: ZapisanyObiekt };
  'PUT /api/redakcja/przepisy/:id': { wejscie: PrzepisDane & { wersja: number }; wyjscie: ZapisanyObiekt };
  'GET /api/redakcja/listy': { wejscie: null; wyjscie: ListaKontrolna[] };
  'POST /api/redakcja/listy': { wejscie: { nazwa: string; rodzaj?: RodzajListy }; wyjscie: NowySzkic };
  'POST /api/redakcja/listy/:id/szkic': { wejscie: null; wyjscie: NowySzkic };
  'GET /api/redakcja/listy/:id/wersje/:numer': { wejscie: null; wyjscie: WersjaListy };
  'PUT /api/redakcja/listy/:id/wersje/:numer': { wejscie: SzkicDane; wyjscie: { rewizja: number } };
  /** Uruchamia silnik na jednym dokumencie. */
  'POST /api/redakcja/listy/:id/wersje/:numer/testy': {
    wejscie: { umowa: string };
    wyjscie: { wyniki: WynikiPunktow; rozpoznany_rodzaj: PewnoscRodzaju | null };
  };
  'POST /api/redakcja/listy/:id/wersje/:numer/publikacja': { wejscie: PublikacjaDane; wyjscie: { obowiazuje_od: string } };
  'POST /api/redakcja/listy/:id/wersje/:numer/wycofanie': { wejscie: null; wyjscie: { numer: string } };
  'GET /api/redakcja/umowy-testowe': { wejscie: null; wyjscie: UmowaTestowaNaLiscie[] };
  'POST /api/redakcja/umowy-testowe': { wejscie: UmowaTestowa & { lista: string } & Operacja; wyjscie: ZapisanyObiekt };
  'GET /api/redakcja/umowy-testowe/:id': { wejscie: null; wyjscie: UmowaTestowaSzczegoly };
  'PUT /api/redakcja/umowy-testowe/:id': { wejscie: UmowaTestowa & { rewizja: number }; wyjscie: ZapisanyObiekt };
  'GET /api/admin/listy': { wejscie: null; wyjscie: NazwaListy[] };
  'GET /api/admin/ustawienia': { wejscie: null; wyjscie: UstawieniaPublikacji };
  'PUT /api/admin/ustawienia': { wejscie: UstawieniaPublikacji; wyjscie: UstawieniaPublikacji };
}
export type TrasaRedakcji = keyof OperacjeRedakcji;

type RodzajPola = 'string' | 'number' | 'boolean' | 'object' | 'array';
type Element<T> = T extends readonly (infer E)[] ? E : T;
/**
 * Każde wymagane pole typu musi mieć tu rodzaj, a `?` oznacza, że może być `null`. Pole opcjonalne dostaje rodzaj
 * dopiero wtedy, gdy API zaczyna je oddawać.
 */
export type Ksztalt<T> = { readonly [K in keyof T]: RodzajPola | `${RodzajPola}?` };

export interface OpisTrasy<Wejscie, Wyjscie> {
  /** Wystarczy jedna z ról. */
  role: readonly RolaIskt[];
  wejscie: Wejscie extends null ? null : Ksztalt<Wejscie>;
  sukces: 200 | 201;
  /** Pola odpowiedzi, a dla listy pola jej elementu. */
  wyjscie: Ksztalt<Element<Wyjscie>>;
  lista: Wyjscie extends readonly unknown[] ? true : false;
  /** Kody odmów (`OdpowiedzBledu.kod`) tej trasy według statusu; wspólne są w `BLEDY_WSPOLNE`. */
  bledy: Readonly<Record<number, readonly string[]>>;
}

/** Odmowy możliwe na każdej trasie. `blad_serwera` ma też `id` do odszukania w logu. */
export const BLEDY_WSPOLNE = {
  401: ['brak_sesji', 'sesja_wygasla'],
  403: ['brak_drugiego_skladnika', 'brak_roli'],
  500: ['blad_serwera'],
  503: ['auth_niedostepne'],
} as const;

const REDAKCJA = ['ekspert', 'zatwierdzajacy'] as const;
const EKSPERT = ['ekspert'] as const;
const ZATWIERDZAJACY = ['zatwierdzajacy'] as const;
const ADMINISTRATOR = ['administrator'] as const;
const NIE_ZNALEZIONO = ['nie_znaleziono'] as const;
const REGULACJA = { nazwa: 'string', numer: 'string', zrodlo: 'string' } as const;
const PRZEPIS = { oznaczenie: 'string', tresc: 'string', od: 'string', do: 'string?' } as const;
// PUT bez pola `oczekiwany_rodzaj` zostawia zapisany rodzaj, a `null` go usuwa.
const UMOWA = {
  nazwa: 'string', fikcyjna: 'boolean', tekst: 'string', oczekiwane: 'object', oczekiwany_rodzaj: 'string?',
} as const;
const NOWY_SZKIC = { lista: 'string', numer: 'string' } as const;
// Kod równy nazwie pola: zły typ, znak zerowy albo ponad limit znaków.
const BLEDY_REGULACJI = ['niepoprawne_dane', 'nazwa', 'numer', 'zrodlo', 'regulacja'] as const;
const BLEDY_PRZEPISU = ['niepoprawne_dane', 'oznaczenie', 'tresc', 'od', 'do', 'daty', 'daty_nachodza', 'przepis'] as const;
const BLEDY_UMOWY = ['niepoprawne_dane', 'fikcyjna', 'nazwa_umowy', 'tekst_umowy', 'oczekiwane'] as const;

/** Kontrakt tras W-06. Testy API sprawdzają nim każdą odpowiedź i to, że każdy kod ma swój test. */
export const KONTRAKT_REDAKCJI: {
  readonly [T in TrasaRedakcji]: OpisTrasy<OperacjeRedakcji[T]['wejscie'], OperacjeRedakcji[T]['wyjscie']>;
} = {
  'GET /api/redakcja/regulacje': {
    role: REDAKCJA, wejscie: null, sukces: 200, lista: true,
    wyjscie: { id: 'string', ...REGULACJA, wersja: 'number', przepisy: 'array' }, bledy: {},
  },
  'POST /api/redakcja/regulacje': {
    role: EKSPERT, wejscie: { ...REGULACJA, operacja: 'string' }, sukces: 201, lista: false, wyjscie: { id: 'string' },
    bledy: { 409: ['operacja_uzyta'], 422: BLEDY_REGULACJI },
  },
  'PUT /api/redakcja/regulacje/:id': {
    role: EKSPERT, wejscie: { ...REGULACJA, wersja: 'number' }, sukces: 200, lista: false, wyjscie: { id: 'string' },
    bledy: { 404: NIE_ZNALEZIONO, 409: ['konflikt_wersji'], 422: BLEDY_REGULACJI },
  },
  'POST /api/redakcja/regulacje/:id/przepisy': {
    role: EKSPERT, wejscie: PRZEPIS, sukces: 201, lista: false, wyjscie: { id: 'string' },
    bledy: { 404: NIE_ZNALEZIONO, 422: BLEDY_PRZEPISU },
  },
  'PUT /api/redakcja/przepisy/:id': {
    role: EKSPERT, wejscie: { ...PRZEPIS, wersja: 'number' }, sukces: 200, lista: false, wyjscie: { id: 'string' },
    bledy: { 404: NIE_ZNALEZIONO, 409: ['konflikt_wersji', 'przepis_uzyty'], 422: BLEDY_PRZEPISU },
  },
  'GET /api/redakcja/listy': {
    role: REDAKCJA, wejscie: null, sukces: 200, lista: true,
    wyjscie: { id: 'string', nazwa: 'string', rodzaj: 'string', obowiazujaca: 'string?', wersje: 'array' }, bledy: {},
  },
  'POST /api/redakcja/listy': {
    role: EKSPERT, wejscie: { nazwa: 'string', rodzaj: 'string' }, sukces: 201, lista: false, wyjscie: NOWY_SZKIC,
    bledy: { 409: ['lista_istnieje', 'przeglad_istnieje'], 422: ['niepoprawne_dane', 'nazwa', 'nazwa_listy'] },
  },
  'POST /api/redakcja/listy/:id/szkic': {
    role: EKSPERT, wejscie: null, sukces: 201, lista: false, wyjscie: NOWY_SZKIC,
    bledy: { 404: NIE_ZNALEZIONO, 409: ['szkic_istnieje'] },
  },
  'GET /api/redakcja/listy/:id/wersje/:numer': {
    role: REDAKCJA, wejscie: null, sukces: 200, lista: false,
    wyjscie: {
      lista: 'object', numer: 'string', stan: 'string', rewizja: 'number', powod: 'string?', obowiazuje_od: 'string?',
      tresc: 'object', poprzednia: 'object?', obowiazujaca: 'string?', po_wycofaniu: 'string?', wlasny: 'boolean',
      wlasne_szkice: 'boolean', ocena: 'object', dokumenty: 'array',
    },
    bledy: { 404: NIE_ZNALEZIONO },
  },
  // Przy `niepelny_punkt` pole `szczegoly` wskazuje miejsce w treści, np. `punkty[2].warunek`.
  // `zastapiony_punkt`: punktu z `zastepuje` nie ma w najnowszej wersji przeglądu ogólnego.
  'PUT /api/redakcja/listy/:id/wersje/:numer': {
    role: EKSPERT, wejscie: { rewizja: 'number', powod: 'string', tresc: 'object' }, sukces: 200, lista: false,
    wyjscie: { rewizja: 'number' },
    bledy: {
      404: NIE_ZNALEZIONO, 409: ['konflikt_wersji', 'wersja_niezmienna'],
      422: ['niepoprawne_dane', 'powod', 'powod_zmiany', 'niepelny_punkt', 'zastapiony_punkt'],
    },
  },
  // `konflikt_wersji`: szkic albo umowa zmieniły się w trakcie testu, więc wynik nie jest zapisany.
  'POST /api/redakcja/listy/:id/wersje/:numer/testy': {
    role: EKSPERT, wejscie: { umowa: 'string' }, sukces: 200, lista: false,
    wyjscie: { wyniki: 'object', rozpoznany_rodzaj: 'string?' },
    bledy: { 404: NIE_ZNALEZIONO, 409: ['konflikt_wersji', 'wersja_niezmienna'], 422: ['niepoprawne_dane'] },
  },
  'POST /api/redakcja/listy/:id/wersje/:numer/publikacja': {
    role: ZATWIERDZAJACY, wejscie: { rewizja: 'number', od: 'string?', uzasadnienie: 'string?' }, sukces: 200, lista: false,
    wyjscie: { obowiazuje_od: 'string' },
    bledy: {
      403: ['wlasny_szkic'], 404: NIE_ZNALEZIONO,
      409: ['konflikt_wersji', 'wersja_niezmienna', 'brak_testow', 'zaplanowana_wersja'],
      422: ['niepoprawne_dane', 'od', 'daty', 'uzasadnienie', 'data_publikacji'],
    },
  },
  'POST /api/redakcja/listy/:id/wersje/:numer/wycofanie': {
    role: ZATWIERDZAJACY, wejscie: null, sukces: 200, lista: false, wyjscie: { numer: 'string' },
    bledy: { 404: NIE_ZNALEZIONO, 409: ['nie_opublikowana'] },
  },
  'GET /api/redakcja/umowy-testowe': {
    role: REDAKCJA, wejscie: null, sukces: 200, lista: true,
    wyjscie: { id: 'string', lista: 'string', nazwa: 'string', punkty: 'number' }, bledy: {},
  },
  'POST /api/redakcja/umowy-testowe': {
    role: EKSPERT, wejscie: { ...UMOWA, lista: 'string', operacja: 'string' }, sukces: 201, lista: false,
    wyjscie: { id: 'string' }, bledy: { 404: NIE_ZNALEZIONO, 409: ['operacja_uzyta'], 422: BLEDY_UMOWY },
  },
  'GET /api/redakcja/umowy-testowe/:id': {
    role: REDAKCJA, wejscie: null, sukces: 200, lista: false,
    wyjscie: { id: 'string', lista: 'string', ...UMOWA, rewizja: 'number' }, bledy: { 404: NIE_ZNALEZIONO },
  },
  'PUT /api/redakcja/umowy-testowe/:id': {
    role: EKSPERT, wejscie: { ...UMOWA, rewizja: 'number' }, sukces: 200, lista: false, wyjscie: { id: 'string' },
    bledy: { 404: NIE_ZNALEZIONO, 409: ['konflikt_wersji'], 422: BLEDY_UMOWY },
  },
  'GET /api/admin/listy': {
    role: ADMINISTRATOR, wejscie: null, sukces: 200, lista: true, wyjscie: { id: 'string', nazwa: 'string' }, bledy: {},
  },
  'GET /api/admin/ustawienia': {
    role: ADMINISTRATOR, wejscie: null, sukces: 200, lista: false, wyjscie: { wlasne_szkice: 'boolean' }, bledy: {},
  },
  'PUT /api/admin/ustawienia': {
    role: ADMINISTRATOR, wejscie: { wlasne_szkice: 'boolean' }, sukces: 200, lista: false,
    wyjscie: { wlasne_szkice: 'boolean' }, bledy: { 422: ['niepoprawne_dane'] },
  },
};
