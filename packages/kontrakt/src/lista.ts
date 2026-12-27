/**
 * Treść listy kontrolnej i umowy testowe (W-06, ADR-004). Ten sam schemat sprawdza formularz, serwer,
 * import i panel Worda.
 */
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

export interface PunktListy extends RegulaPunktu {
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
export type TrescListy = Lista<PunktListy>;
export type RegulyListy = Lista<RegulaPunktu>;

export interface UmowaTestowa {
  nazwa: string;
  /** Oświadczenie „dane fikcyjne”. */
  fikcyjna: true;
  /** Każdy wiersz to osobny akapit. */
  tekst: string;
  /** Oczekiwany stan według identyfikatora punktu. */
  oczekiwane: Record<string, StanPunktu>;
}

/** 60 stron (W-07). */
export const LIMIT_ZNAKOW_DOKUMENTU = 180_000;
export const LIMIT_FRAZ = 50;
export const LIMIT_PUNKTOW = 100;
export const LIMIT_PRZEPISOW_PUNKTU = 20;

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

const POLA_REGULY: Pola = {
  id: (w) => (typeof w !== 'string' || !w ? 'brak' : /^[a-z0-9_-]{1,64}$/.test(w) ? undefined : 'format'),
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
const POLA_UMOWY: Pola = {
  nazwa: tekst(2, 120),
  fikcyjna: (w) => (w === true ? undefined : 'brak'),
  tekst: tekst(1, LIMIT_ZNAKOW_DOKUMENTU),
  oczekiwane: (w) => (czyObiekt(w) && Object.keys(w).length > 0 ? undefined : 'brak'),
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

function bledyListy(dane: unknown, polaPunktu: Pola): BladPola[] {
  const bledy = bledyPol(dane, POLA_LISTY);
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
export const bledyTresciListy = (dane: unknown): BladPola[] => bledyListy(dane, POLA_PUNKTU);

/** Reguły odebrane przez panel Worda. Warunek spełnienia albo wzór w regułach to błąd (W-06/K8). */
export const czyRegulyListy = (dane: unknown): dane is RegulyListy => bledyListy(dane, POLA_REGULY).length === 0;

export function bledyUmowyTestowej(dane: unknown): BladPola[] {
  const bledy = bledyPol(dane, POLA_UMOWY);
  if (!czyObiekt(dane) || !czyObiekt(dane.oczekiwane)) return bledy;
  for (const [id, stan] of Object.entries(dane.oczekiwane)) {
    if (stan !== 'jest' && stan !== 'brak') bledy.push({ pole: `oczekiwane.${id}`, kod: 'format' });
  }
  return bledy;
}

/** Kształt dla panelu Worda. Pola wymienione wprost, żeby nowe pole punktu nie wyszło z serwera samo. */
export function regulyListy({ nazwa, stan_prawny, punkty }: TrescListy): RegulyListy {
  return {
    nazwa,
    stan_prawny,
    punkty: punkty.map(({ id, nazwa, pytanie, podstawa, waga, frazy, zalecenie }) => ({
      id,
      nazwa,
      pytanie,
      podstawa,
      waga,
      frazy,
      ...(zalecenie === undefined ? {} : { zalecenie }),
    })),
  };
}
