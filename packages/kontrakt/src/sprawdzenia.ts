/** Zapis sprawdzenia i wzór zapisu (W-04, W-08, ADR-003, ADR-006). Żadna trasa nie przyjmuje tekstu dokumentu. */
import { czyPostepDemo, type PostepDemo } from './dostep.ts';
import { LIMIT_PUNKTOW, type StanPunktu } from './lista.ts';
import { czyObiekt, czyZPolami, HEX_64, jednaZ, pasuje, UUID } from './straznicy.ts';

/** GET: sprawdzenia zalogowanej osoby w jej jednostce. POST: zapis statusów (`NoweSprawdzenie`). */
export const SCIEZKA_SPRAWDZEN = '/api/sprawdzenia';
/** GET: jak wyżej, z grupą i zapisami przeglądu ogólnego (`SprawdzenieZHistoriiWersji2`, ADR-012). */
export const SCIEZKA_SPRAWDZEN_WERSJI_2 = `${SCIEZKA_SPRAWDZEN}?wersja=2`;
/** GET: klucz organizacji do skrótu dokumentu. */
export const SCIEZKA_KLUCZA = '/api/sprawdzenia/klucz';
/** GET: wzór zapisu jednego punktu w wersji listy, na której zrobiono sprawdzenie. */
export const SCIEZKA_WZOROW = '/api/wzory';
export const sciezkaWzoru = (punkt: string, lista: string, wersja: string) =>
  `${SCIEZKA_WZOROW}/${encodeURIComponent(punkt)}?${new URLSearchParams({ lista, wersja }).toString()}`;

/** POST (T24): panel woła przed szukaniem fraz, z tym samym `id`, pod którym potem zapisze wynik (W-22/K4). */
export const SCIEZKA_STARTU = '/api/sprawdzenia/start';

export interface StartSprawdzenia {
  id: string;
  lista: string;
}

export interface WynikStartu {
  /** `null`: dostęp organizacji, bez limitu. */
  demo: PostepDemo | null;
}

export type ZakresSprawdzenia = 'dokument' | 'zaznaczenie';

export interface NoweSprawdzenie {
  /** UUID nadany przez panel. Ponowienie z tym samym `id` i treścią niczego nie dodaje. */
  id: string;
  lista: string;
  wersja: string;
  zakres: ZakresSprawdzenia;
  /** HMAC-SHA-256 ujednoliconego tekstu z kluczem organizacji, 64 znaki szesnastkowe. */
  skrot: string;
  /** Stan według identyfikatora punktu. */
  wyniki: Record<string, StanPunktu>;
}

/** Zapis jednej z list użytych przy jednym „Sprawdź” (ADR-012). */
export interface NoweSprawdzenieWersji2 extends NoweSprawdzenie {
  /** UUID nadany przez panel, wspólny dla zapisów jednego sprawdzenia. Bez niego zapis jest osobnym sprawdzeniem. */
  grupa?: string;
}

export interface ZapisaneSprawdzenie {
  id: string;
  /** Czas zapisu na serwerze, ISO 8601. */
  kiedy: string;
}

/** `sprawdzone`: osoba przeczytała znaleziony zapis i uznała, że treść wystarcza (W-11 Z3). */
export type Decyzja = 'wstawiono' | 'komentarz' | 'pominieto' | 'sprawdzone';
export const DECYZJE: readonly Decyzja[] = ['wstawiono', 'komentarz', 'pominieto', 'sprawdzone'];
/** Lista zamknięta, bez wolnego tekstu (W-11/R3). */
export type PowodPominiecia = 'inny_dokument' | 'nie_dotyczy' | 'uzgodnienie';
export const POWODY: readonly PowodPominiecia[] = ['inny_dokument', 'nie_dotyczy', 'uzgodnienie'];

export interface DecyzjaPunktu {
  decyzja: Decyzja;
  /** Wymagany przy pominięciu wyniku krytycznego. */
  powod: PowodPominiecia | null;
}

/** PUT: decyzja przy punkcie sprawdzenia albo jej cofnięcie (W-11). */
export const sciezkaDecyzji = (sprawdzenie: string, punkt: string) =>
  `${SCIEZKA_SPRAWDZEN}/${encodeURIComponent(sprawdzenie)}/decyzje/${encodeURIComponent(punkt)}`;

export interface ZapisDecyzji {
  /**
   * Numer operacji nadany przez panel, rosnący w jednym sprawdzeniu. Ponowienie z tym samym numerem niczego nie
   * zmienia, a spóźnione żądanie ze starszym numerem nie nadpisze nowszej decyzji.
   */
  numer: number;
  /** `null` cofa decyzję. */
  decyzja: Decyzja | null;
  powod?: PowodPominiecia;
  /** Skrót dokumentu po zmianie zrobionej przez Redactę (ADR-006). */
  skrot?: string;
}

export interface SprawdzenieZHistorii extends NoweSprawdzenie, ZapisaneSprawdzenie {
  /** Według identyfikatora punktu; punktu bez decyzji tu nie ma. */
  decyzje: Record<string, DecyzjaPunktu>;
}

export interface SprawdzenieZHistoriiWersji2 extends SprawdzenieZHistorii {
  /** Brak albo `null`: zapis sprzed zmiany lub ze starszego panelu. */
  grupa?: string | null;
}

export interface KluczSkrotu {
  /** 64 znaki szesnastkowe. */
  klucz: string;
}

export interface WzorPunktu {
  /** `null`: punkt nie ma wzoru. */
  wzor: string | null;
}

const SESJA = {
  401: ['brak_sesji', 'sesja_wygasla'],
  500: ['blad_serwera'],
  503: ['auth_niedostepne'],
} as const;
/** `brak_dostepu` ma `powod`, gdy dostęp jest cofnięty albo zablokowany, a nie ma go konto spoza listy osób. */
const DOSTEP = ['kod_wymagany', 'brak_dostepu', 'licencja_wygasla'] as const;

/** Kontrakt tras. Testy API sprawdzają nim każdą odpowiedź i to, że każdy kod ma swój test. */
export const KONTRAKT_ZAPISU = {
  sukces: [200],
  bledy: {
    ...SESJA,
    /** `limit_demo`: zapis bez startu, np. ze starszego panelu, gdy demo ma już komplet sprawdzeń. */
    403: [...DOSTEP, 'lista_spoza_licencji', 'limit_demo'],
    /**
     * `operacja_uzyta`: ta osoba zapisała już pod tym `id` coś innego albo grupa jest zajęta: należy do innej osoby lub
     * jednostki albo ma już listę tego samego rodzaju (ADR-012).
     */
    409: ['operacja_uzyta'],
    422: ['niepoprawne_dane'],
  },
} as const;
export const KONTRAKT_STARTU = {
  sukces: [200],
  bledy: {
    ...SESJA,
    /** `limit_demo`: demo ma już komplet sprawdzeń, a to jest nowe. */
    403: [...DOSTEP, 'lista_spoza_licencji', 'limit_demo'],
    422: ['niepoprawne_dane'],
  },
} as const;
export const KONTRAKT_HISTORII ={ sukces: [200], bledy: { ...SESJA, 403: DOSTEP } } as const;
export const KONTRAKT_DECYZJI = {
  sukces: [200],
  bledy: {
    ...SESJA,
    403: [...DOSTEP, 'lista_spoza_licencji'],
    404: ['nie_znaleziono'],
    /** Był już nowszy zapis tego punktu albo inny pod tym samym numerem. */
    409: ['operacja_uzyta'],
    422: ['niepoprawne_dane', 'brak_powodu'],
  },
} as const;
export const KONTRAKT_KLUCZA = KONTRAKT_HISTORII;
export const KONTRAKT_WZORU = {
  sukces: [200],
  bledy: {
    ...SESJA,
    403: [...DOSTEP, 'lista_spoza_licencji'],
    404: ['nie_znaleziono'],
    /** Wersję wycofano albo obowiązująca wersja nie ma już tego punktu. */
    409: ['punkt_wylaczony'],
  },
} as const;

const LISTA = /^[a-z][a-z0-9_]{1,59}$/;
const PUNKT = /^[a-z0-9_-]{1,64}$/;
const POLA = ['id', 'lista', 'wersja', 'zakres', 'skrot', 'wyniki'];

function czyWyniki(w: unknown): w is Record<string, StanPunktu> {
  if (!czyObiekt(w)) return false;
  const wpisy = Object.entries(w);
  return (
    wpisy.length > 0 && wpisy.length <= LIMIT_PUNKTOW &&
    wpisy.every(([id, stan]) => PUNKT.test(id) && (stan === 'jest' || stan === 'brak'))
  );
}

const poprawnePola = (d: Record<string, unknown>) =>
  pasuje(d.id, UUID) && pasuje(d.lista, LISTA) && pasuje(d.wersja, /^[1-9]\d{0,3}\.\d{1,4}$/) &&
  (d.zakres === 'dokument' || d.zakres === 'zaznaczenie') && pasuje(d.skrot, HEX_64) && czyWyniki(d.wyniki);

/** Nieznane pole to błąd, więc tekst ani nazwa pliku nie przejdą nawet przez pomyłkę w panelu (W-08/K3). */
export const czyNoweSprawdzenie = (dane: unknown): dane is NoweSprawdzenie =>
  czyZPolami(dane, POLA) && poprawnePola(dane);
/** Jedyne nowe pole to grupa, więc rozpoznany rodzaj i sygnały też nie przejdą (ADR-011). */
export const czyNoweSprawdzenieWersji2 = (dane: unknown): dane is NoweSprawdzenieWersji2 =>
  czyZPolami(dane, [...POLA, 'grupa']) && poprawnePola(dane) && (dane.grupa === undefined || pasuje(dane.grupa, UUID));

export const czyStartSprawdzenia = (dane: unknown): dane is StartSprawdzenia =>
  czyZPolami(dane, ['id', 'lista']) && pasuje(dane.id, UUID) && pasuje(dane.lista, LISTA);
export const czyWynikStartu = (dane: unknown): dane is WynikStartu =>
  czyObiekt(dane) && (dane.demo === null || czyPostepDemo(dane.demo));

/** Tu też nieznane pole to błąd. Czy powód jest wymagany, wie dopiero serwer, bo zna wagę punktu. */
export const czyZapisDecyzji = (d: unknown): d is ZapisDecyzji =>
  czyObiekt(d) && Object.keys(d).every((k) => ['numer', 'decyzja', 'powod', 'skrot'].includes(k)) &&
  Number.isInteger(d.numer) && (d.numer as number) > 0 && (d.numer as number) < 2 ** 31 &&
  (d.decyzja === null || jednaZ(d.decyzja, DECYZJE)) &&
  (d.powod === undefined || (d.decyzja === 'pominieto' && jednaZ(d.powod, POWODY))) &&
  (d.skrot === undefined || pasuje(d.skrot, HEX_64));

const czyDecyzje = (w: unknown, wyniki: Record<string, unknown>) =>
  czyObiekt(w) &&
  Object.entries(w).every(
    ([id, d]) =>
      Object.hasOwn(wyniki, id) && czyObiekt(d) && Object.keys(d).length === 2 && jednaZ(d.decyzja, DECYZJE) &&
      (d.powod === null || jednaZ(d.powod, POWODY)),
  );

const POLA_HISTORII = [...POLA, 'kiedy', 'decyzje'];
const czyWpisHistorii = (d: unknown, pola: readonly string[]): d is Record<string, unknown> =>
  czyZPolami(d, pola) && poprawnePola(d) && typeof d.kiedy === 'string' &&
  czyDecyzje(d.decyzje, d.wyniki as Record<string, unknown>);

export const czyHistoria = (dane: unknown): dane is SprawdzenieZHistorii[] =>
  Array.isArray(dane) && dane.every((d) => czyWpisHistorii(d, POLA_HISTORII));
export const czyHistoriaWersji2 = (dane: unknown): dane is SprawdzenieZHistoriiWersji2[] =>
  Array.isArray(dane) &&
  dane.every((d) => czyWpisHistorii(d, [...POLA_HISTORII, 'grupa']) && (d.grupa == null || pasuje(d.grupa, UUID)));

export const czyZapisane = (dane: unknown): dane is ZapisaneSprawdzenie =>
  czyObiekt(dane) && pasuje(dane.id, UUID) && typeof dane.kiedy === 'string';
export const czyKluczSkrotu = (dane: unknown): dane is KluczSkrotu => czyObiekt(dane) && pasuje(dane.klucz, HEX_64);
export const czyWzorPunktu = (dane: unknown): dane is WzorPunktu =>
  czyObiekt(dane) && (dane.wzor === null || typeof dane.wzor === 'string');
