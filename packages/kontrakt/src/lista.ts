/**
 * Treść listy kontrolnej i umowy testowe (W-06, ADR-004). Ten sam schemat sprawdza formularz, serwer,
 * import i panel Worda.
 */
import { kluczFrazy } from '../../silnik/src/tekst.ts';

export type Waga = 'krytyczny' | 'istotny' | 'zalecany';
export const WAGI: readonly Waga[] = ['krytyczny', 'istotny', 'zalecany'];

/** `jest`: „Zapis jest, sprawdź treść”. `brak`: „Brakuje zapisu” (W-08/R2). */
export type StanPunktu = 'jest' | 'brak';

/** Punkt w kształcie dla panelu Worda. */
export interface RegulaPunktu {
  id: string;
  nazwa: string;
  pytanie: string;
  podstawa: string;
  waga: Waga;
  /** „*” na końcu słowa oznacza dowolną końcówkę (W-08/R8). */
  frazy: string[];
  zalecenie?: string;
}

/**
 * Rodzaj listy (W-19, ADR-011). To cecha listy, a nie pole treści: `bledyTresciListy` dostaje go osobno.
 * `ogolna` jest jedna i działa przy każdym dokumencie.
 */
export type RodzajListy = 'szczegolowa' | 'ogolna';
export const RODZAJE_LISTY: readonly RodzajListy[] = ['szczegolowa', 'ogolna'];

/** `informacja` trafia do wyniku, gdy jej nie znaleźliśmy, a `sygnal` („Zwróć uwagę”), gdy coś znaleźliśmy. */
export type RodzajPunktu = 'informacja' | 'sygnal';
export const RODZAJE_PUNKTU: readonly RodzajPunktu[] = ['informacja', 'sygnal'];

/** Sygnały z frazami. `zawsze` ich nie ma, więc nie jest zapisywany w `sygnaly`. */
export type SygnalZFrazami = 'dane' | 'przetwarzanie' | 'ai';
export const SYGNALY_Z_FRAZAMI: readonly SygnalZFrazami[] = ['dane', 'przetwarzanie', 'ai'];
/** Kiedy pokazywać punkt listy ogólnej. */
export type Sygnal = 'zawsze' | SygnalZFrazami;
export const SYGNALY: readonly Sygnal[] = ['zawsze', ...SYGNALY_Z_FRAZAMI];

/** Wagi w liście ogólnej: bez `krytyczny` (W-18/R7). */
export const WAGI_OGOLNEJ: readonly Waga[] = ['istotny', 'zalecany'];

export interface FrazySygnalu {
  /** Ile różnych fraz włącza sygnał: od 1 do liczby fraz. */
  minimum: number;
  frazy: string[];
}
export type SygnalyListy = Record<SygnalZFrazami, FrazySygnalu>;

/** Po czym poznać dokument listy szczegółowej. Lista bez tych fraz nie ma pola `rozpoznanie`. */
export interface FrazyRozpoznania {
  /** Co najmniej jedna, bez „*”. */
  tytul: string[];
  /** Pusta albo co najmniej 3, bo tyle różnych fraz daje podpowiedź. */
  tresc: string[];
}

interface PolaPunktuOgolnego {
  rodzaj: RodzajPunktu;
  sygnal: Sygnal;
}

/** `rodzaj` i `sygnal`: tylko w liście ogólnej i tam wymagane. */
export interface PunktListy extends RegulaPunktu, Partial<PolaPunktuOgolnego> {
  /**
   * Identyfikatory wersji przepisów z bazy (W-06/R1); ich daty mówią, od kiedy punkt działa. Szkic zapisany
   * w panelu ma co najmniej jeden, a lista przykładowa z repo nie ma ich wcale.
   */
  przepisy?: string[];
  /** Warunek spełnienia. Nie wychodzi z serwera do panelu Worda. */
  warunek: string;
  /** Proponowany zapis. Do panelu Worda wychodzi pojedynczo, po sprawdzeniu licencji. */
  wzor?: string;
}

interface Lista<P> {
  nazwa: string;
  /** RRRR-MM-DD */
  stan_prawny: string;
  punkty: P[];
}
interface PolaSzczegolowej {
  rozpoznanie?: FrazyRozpoznania;
  /** Identyfikatory punktów przeglądu ogólnego, które ta lista sprawdza dokładniej. */
  zastepuje?: string[];
}
export interface TrescListy extends Lista<PunktListy>, PolaSzczegolowej {
  /** Tylko w liście ogólnej i tam wymagane. */
  sygnaly?: SygnalyListy;
}
/** Dotychczasowy kształt, bez pól z W-19. */
export type RegulyListy = Lista<RegulaPunktu>;

export type RegulaPunktuOgolnego = RegulaPunktu & PolaPunktuOgolnego;
export interface RegulySzczegolowej extends Lista<RegulaPunktu>, PolaSzczegolowej {
  rodzaj: 'szczegolowa';
}
export interface RegulyOgolnej extends Lista<RegulaPunktuOgolnego> {
  rodzaj: 'ogolna';
  sygnaly: SygnalyListy;
}
/** Kształt dla panelu, który prosi o `wersja=2` (ADR-011). */
export type RegulyListyWersji2 = RegulySzczegolowej | RegulyOgolnej;

/** Oczekiwany albo rozpoznany rodzaj dokumentu; te same wartości zwraca silnik. */
export type PewnoscRodzaju = 'pewna' | 'mozliwa' | 'brak';
export const PEWNOSCI_RODZAJU: readonly PewnoscRodzaju[] = ['pewna', 'mozliwa', 'brak'];
/** Oczekiwany wynik punktu w dokumencie testowym listy ogólnej (W-19/R3). */
export type WidocznoscPunktu = 'pokazany' | 'ukryty';

/** Dokument testowy listy szczegółowej, a z `WidocznoscPunktu` listy ogólnej. */
export interface UmowaTestowa<Wynik extends StanPunktu | WidocznoscPunktu = StanPunktu> {
  nazwa: string;
  /** Oświadczenie „dane fikcyjne”. */
  fikcyjna: true;
  /** Każdy wiersz to osobny akapit. */
  tekst: string;
  /** Oczekiwany wynik według identyfikatora punktu. Pusty tylko z `oczekiwany_rodzaj`. */
  oczekiwane: Record<string, Wynik>;
  /** Tylko w liście szczegółowej; `null`: jeszcze niewpisany. */
  oczekiwany_rodzaj?: PewnoscRodzaju | null;
}

/** 60 stron (W-07). */
export const LIMIT_ZNAKOW_DOKUMENTU = 180_000;
export const LIMIT_FRAZ = 50;
export const LIMIT_PUNKTOW = 100;
export const LIMIT_PRZEPISOW_PUNKTU = 20;
export const LIMIT_ZASTAPIONYCH = 100;
export const MINIMUM_FRAZ_TRESCI = 3;

export type KodBleduPola = 'brak' | 'dlugosc' | 'format' | 'nieznane' | 'powtorzone';
export interface BladPola {
  /** Np. `punkty[0].frazy[2]`; pusty tekst oznacza całość. */
  pole: string;
  kod: KodBleduPola;
}

type Sprawdzenie = (wartosc: unknown) => KodBleduPola | undefined;
type Pola = Record<string, Sprawdzenie>;
type Obiekt = Record<string, unknown>;

const czyObiekt = (w: unknown): w is Obiekt => typeof w === 'object' && w !== null && !Array.isArray(w);

const tekst =
  (min: number, max: number): Sprawdzenie =>
  (w) => {
    if (typeof w !== 'string' || !w.trim()) return 'brak';
    const { length } = w.trim();
    return length < min || length > max ? 'dlugosc' : undefined;
  };

const opcjonalnie =
  (sprawdz: Sprawdzenie): Sprawdzenie =>
  (w) =>
    w === undefined ? undefined : sprawdz(w);

const tablica =
  (max: number): Sprawdzenie =>
  (w) => {
    if (!Array.isArray(w) || w.length === 0) return 'brak';
    return w.length > max ? 'dlugosc' : undefined;
  };

const data: Sprawdzenie = (w) => {
  if (typeof w !== 'string' || !w) return 'brak';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(w)) return 'format';
  const d = new Date(`${w}T00:00:00Z`);
  // 30 lutego przesuwa się na marzec, więc porównujemy z zapisem.
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== w ? 'format' : undefined;
};

/** 2–200 znaków; „*” tylko na końcu słowa, po co najmniej 3 literach (karta W-06). */
export const sprawdzFraze: Sprawdzenie = (w) => {
  const blad = tekst(2, 200)(w);
  if (blad) return blad;
  const fraza = (w as string).normalize('NFC');
  // Szukamy całych słów, więc sama interpunkcja nie jest frazą.
  if (!/[\p{L}\p{N}]/u.test(fraza)) return 'format';
  const bezGwiazdek = fraza.replace(/\p{L}{3}\*(?![\p{L}\p{N}\p{M}*])/gu, '');
  return bezGwiazdek.includes('*') ? 'format' : undefined;
};

const zListy =
  (wartosci: readonly string[]): Sprawdzenie =>
  (w) =>
    w === undefined ? 'brak' : wartosci.includes(w as string) ? undefined : 'format';
const obiekt: Sprawdzenie = (w) => (czyObiekt(w) ? undefined : 'brak');

const ID_PUNKTU = /^[a-z0-9_-]{1,64}$/;
const zastepuje: Sprawdzenie = (w) => {
  if (!Array.isArray(w)) return 'brak';
  if (w.length > LIMIT_ZASTAPIONYCH) return 'dlugosc';
  if (!w.every((id) => typeof id === 'string' && ID_PUNKTU.test(id))) return 'format';
  return new Set(w).size < w.length ? 'powtorzone' : undefined;
};

const POLA_REGULY: Pola = {
  id: (w) => (typeof w !== 'string' || !w ? 'brak' : ID_PUNKTU.test(w) ? undefined : 'format'),
  nazwa: tekst(2, 120),
  pytanie: tekst(10, 500),
  podstawa: tekst(2, 500),
  waga: (w) => (WAGI.includes(w as Waga) ? undefined : 'brak'),
  frazy: tablica(LIMIT_FRAZ),
  zalecenie: opcjonalnie(tekst(2, 4000)),
};
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const przepisy: Sprawdzenie = (w) => {
  const blad = tablica(LIMIT_PRZEPISOW_PUNKTU)(w);
  if (blad) return blad;
  const id = w as unknown[];
  if (!id.every((x) => typeof x === 'string' && UUID.test(x))) return 'format';
  return new Set(id).size < id.length ? 'powtorzone' : undefined;
};
const POLA_PUNKTU: Pola = {
  ...POLA_REGULY,
  przepisy: opcjonalnie(przepisy),
  warunek: tekst(10, 4000),
  wzor: opcjonalnie(tekst(1, 4000)),
};
const POLA_LISTY: Pola = {
  nazwa: tekst(2, 120),
  stan_prawny: data,
  punkty: tablica(LIMIT_PUNKTOW),
};
/** Pola, które ma tylko jeden rodzaj listy; w drugim są nieznane (W-19). */
const POLA_RODZAJU: Record<RodzajListy, { lista: Pola; punkt: Pola }> = {
  szczegolowa: { lista: { rozpoznanie: opcjonalnie(obiekt), zastepuje: opcjonalnie(zastepuje) }, punkt: {} },
  ogolna: {
    lista: { sygnaly: obiekt },
    punkt: { waga: zListy(WAGI_OGOLNEJ), rodzaj: zListy(RODZAJE_PUNKTU), sygnal: zListy(SYGNALY) },
  },
};
const POLA_UMOWY: Pola = {
  nazwa: tekst(2, 120),
  fikcyjna: (w) => (w === true ? undefined : 'brak'),
  tekst: tekst(1, LIMIT_ZNAKOW_DOKUMENTU),
  oczekiwane: (w) => (czyObiekt(w) && Object.keys(w).length > 0 ? undefined : 'brak'),
};
const oczekiwanyRodzaj: Sprawdzenie = (w) => (w === null ? undefined : zListy(PEWNOSCI_RODZAJU)(w));
const WYNIKI_PUNKTU: Record<RodzajListy, readonly string[]> = {
  szczegolowa: ['jest', 'brak'],
  ogolna: ['pokazany', 'ukryty'],
};

function bledyPol(dane: unknown, pola: Pola, przedrostek = ''): BladPola[] {
  if (!czyObiekt(dane)) return [{ pole: przedrostek.replace(/\.$/, ''), kod: 'brak' }];
  const bledy: BladPola[] = [];
  for (const [pole, sprawdz] of Object.entries(pola)) {
    const kod = sprawdz(dane[pole]);
    if (kod) bledy.push({ pole: przedrostek + pole, kod });
  }
  for (const pole of Object.keys(dane)) {
    if (!Object.hasOwn(pola, pole)) bledy.push({ pole: przedrostek + pole, kod: 'nieznane' });
  }
  return bledy;
}

/** Frazy sygnału i rozpoznania: zasady `sprawdzFraze`, a do tego bez powtórzeń, bo liczą się różne frazy. */
function bledyFraz(frazy: unknown, pole: string, { min = 1, gwiazdki = true } = {}): BladPola[] {
  if (!Array.isArray(frazy) || (frazy.length === 0 && min > 0)) return [{ pole, kod: 'brak' }];
  if (frazy.length > LIMIT_FRAZ) return [{ pole, kod: 'dlugosc' }];
  const znane = new Set<string>();
  return frazy.flatMap((fraza: unknown, i): BladPola[] => {
    const blad = (kod: KodBleduPola) => [{ pole: `${pole}[${i}]`, kod }];
    const kod = sprawdzFraze(fraza);
    if (kod) return blad(kod);
    if (!gwiazdki && (fraza as string).includes('*')) return blad('format');
    const klucz = kluczFrazy(fraza as string);
    if (znane.has(klucz)) return blad('powtorzone');
    znane.add(klucz);
    return [];
  });
}

const ZNANE: Sprawdzenie = () => undefined;

function bledySygnalow(sygnaly: Obiekt): BladPola[] {
  const bledy = bledyPol(sygnaly, Object.fromEntries(SYGNALY_Z_FRAZAMI.map((s) => [s, obiekt])), 'sygnaly.');
  for (const nazwa of SYGNALY_Z_FRAZAMI) {
    const sygnal = sygnaly[nazwa];
    if (!czyObiekt(sygnal)) continue;
    const { frazy } = sygnal;
    const ile = Array.isArray(frazy) && frazy.length > 0 ? frazy.length : LIMIT_FRAZ;
    const liczba: Sprawdzenie = (w) =>
      w === undefined ? 'brak' : Number.isInteger(w) && (w as number) >= 1 && (w as number) <= ile ? undefined : 'format';
    bledy.push(
      ...bledyPol(sygnal, { minimum: liczba, frazy: ZNANE }, `sygnaly.${nazwa}.`),
      ...bledyFraz(frazy, `sygnaly.${nazwa}.frazy`),
    );
  }
  return bledy;
}

function bledyRozpoznania(rozpoznanie: Obiekt): BladPola[] {
  const { tytul, tresc } = rozpoznanie;
  const zaMalo = Array.isArray(tresc) && tresc.length > 0 && tresc.length < MINIMUM_FRAZ_TRESCI;
  return [
    ...bledyPol(rozpoznanie, { tytul: ZNANE, tresc: () => (zaMalo ? 'dlugosc' : undefined) }, 'rozpoznanie.'),
    ...bledyFraz(tytul, 'rozpoznanie.tytul', { gwiazdki: false }),
    ...bledyFraz(tresc, 'rozpoznanie.tresc', { min: 0 }),
  ];
}

function bledyListy(dane: unknown, rodzaj: RodzajListy, polaPunktuListy: Pola): BladPola[] {
  const polaPunktu = { ...polaPunktuListy, ...POLA_RODZAJU[rodzaj].punkt };
  const bledy = bledyPol(dane, { ...POLA_LISTY, ...POLA_RODZAJU[rodzaj].lista });
  if (czyObiekt(dane)) {
    if (rodzaj === 'ogolna' && czyObiekt(dane.sygnaly)) bledy.push(...bledySygnalow(dane.sygnaly));
    if (rodzaj === 'szczegolowa' && czyObiekt(dane.rozpoznanie)) bledy.push(...bledyRozpoznania(dane.rozpoznanie));
  }
  // Za długiej tablicy nie przeglądamy, więc koszt sprawdzenia ma granicę.
  if (!czyObiekt(dane) || !Array.isArray(dane.punkty) || dane.punkty.length > LIMIT_PUNKTOW) return bledy;
  const identyfikatory = new Set<unknown>();
  dane.punkty.forEach((punkt: unknown, i) => {
    const przedrostek = `punkty[${i}].`;
    bledy.push(...bledyPol(punkt, polaPunktu, przedrostek));
    if (!czyObiekt(punkt)) return;
    if (identyfikatory.has(punkt.id)) bledy.push({ pole: `${przedrostek}id`, kod: 'powtorzone' });
    identyfikatory.add(punkt.id);
    if (!Array.isArray(punkt.frazy) || punkt.frazy.length > LIMIT_FRAZ) return;
    punkt.frazy.forEach((fraza: unknown, j) => {
      const kod = sprawdzFraze(fraza);
      if (kod) bledy.push({ pole: `${przedrostek}frazy[${j}]`, kod });
    });
  });
  return bledy;
}

/** Pełna treść listy: szkic, publikacja, import. Pusta tablica oznacza treść zgodną ze schematem. */
export const bledyTresciListy = (dane: unknown, rodzaj: RodzajListy = 'szczegolowa'): BladPola[] =>
  bledyListy(dane, rodzaj, POLA_PUNKTU);

/**
 * Reguły w dotychczasowym kształcie, odebrane przez panel Worda. Warunek spełnienia, wzór (W-06/K8) i pola z wersji 2
 * to błąd.
 */
export const czyRegulyListy = (dane: unknown): dane is RegulyListy =>
  bledyListy(dane, 'szczegolowa', POLA_REGULY).length === 0 &&
  Object.keys(dane as object).every((pole) => Object.hasOwn(POLA_LISTY, pole));

/** Reguły z odpowiedzi `wersja=2`. Warunek spełnienia albo wzór to błąd także tutaj (W-19/K5). */
export function czyRegulyListyWersji2(dane: unknown): dane is RegulyListyWersji2 {
  if (!czyObiekt(dane)) return false;
  const { rodzaj, ...tresc } = dane;
  return RODZAJE_LISTY.includes(rodzaj as RodzajListy) && bledyListy(tresc, rodzaj as RodzajListy, POLA_REGULY).length === 0;
}

/** Dokument testowy z samym oczekiwanym rodzajem sprawdza tylko rozpoznanie (W-19/R6). */
export function bledyUmowyTestowej(dane: unknown, rodzaj: RodzajListy = 'szczegolowa'): BladPola[] {
  const szczegolowa = rodzaj === 'szczegolowa';
  const bezWynikow = szczegolowa && czyObiekt(dane) && PEWNOSCI_RODZAJU.includes(dane.oczekiwany_rodzaj as PewnoscRodzaju);
  const bledy = bledyPol(dane, {
    ...POLA_UMOWY,
    ...(szczegolowa ? { oczekiwany_rodzaj: opcjonalnie(oczekiwanyRodzaj) } : {}),
    ...(bezWynikow ? { oczekiwane: obiekt } : {}),
  });
  if (!czyObiekt(dane) || !czyObiekt(dane.oczekiwane)) return bledy;
  for (const [id, wynik] of Object.entries(dane.oczekiwane)) {
    if (!WYNIKI_PUNKTU[rodzaj].includes(wynik as string)) bledy.push({ pole: `oczekiwane.${id}`, kod: 'format' });
  }
  return bledy;
}

const regulaPunktu = ({ id, nazwa, pytanie, podstawa, waga, frazy, zalecenie }: PunktListy): RegulaPunktu => ({
  id,
  nazwa,
  pytanie,
  podstawa,
  waga,
  frazy,
  ...(zalecenie === undefined ? {} : { zalecenie }),
});

/**
 * Dotychczasowy kształt dla panelu Worda, tylko z listy szczegółowej. Pola wymienione wprost, żeby nowe pole punktu
 * nie wyszło z serwera samo.
 */
export const regulyListy = ({ nazwa, stan_prawny, punkty }: TrescListy): RegulyListy => ({
  nazwa,
  stan_prawny,
  punkty: punkty.map(regulaPunktu),
});

/** Kształt dla `wersja=2`, także z polami wymienionymi wprost. Treść jest już zgodna ze schematem tego rodzaju. */
export function regulyListyWersji2(tresc: TrescListy, rodzaj: RodzajListy): RegulyListyWersji2 {
  const { nazwa, stan_prawny, punkty, rozpoznanie, zastepuje } = tresc;
  if (rodzaj === 'szczegolowa') {
    return {
      ...regulyListy(tresc),
      rodzaj,
      ...(rozpoznanie && { rozpoznanie: { tytul: rozpoznanie.tytul, tresc: rozpoznanie.tresc } }),
      ...(zastepuje && { zastepuje }),
    };
  }
  const sygnal = (s: SygnalZFrazami): FrazySygnalu => ({ minimum: tresc.sygnaly![s].minimum, frazy: tresc.sygnaly![s].frazy });
  return {
    nazwa,
    stan_prawny,
    rodzaj,
    sygnaly: { dane: sygnal('dane'), przetwarzanie: sygnal('przetwarzanie'), ai: sygnal('ai') },
    punkty: punkty.map((p) => ({ ...regulaPunktu(p), rodzaj: p.rodzaj!, sygnal: p.sygnal! })),
  };
}
