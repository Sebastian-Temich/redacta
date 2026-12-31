/** Rodzaje danych, które Redacta ukrywa (karta W-09, R1). E-mail i telefon liczymy razem z numerami. */
export type Kategoria = 'OSOBA' | 'FIRMA' | 'ADRES' | 'NUMER';
export const KATEGORIE: readonly Kategoria[] = ['OSOBA', 'FIRMA', 'ADRES', 'NUMER'];

export interface Zakres {
  start: number;
  end: number;
}

/** Miejsce wskazane przez wariant wykrywania. */
export interface Span extends Zakres {
  typ: Kategoria;
}

/** Miejsce oznaczone przez autora tekstu. NIE: ukryć nie wolno. POZA: nie szukamy (data urodzenia, Z9). */
export interface Zloty extends Zakres {
  typ: string;
  kategoria: Kategoria | 'NIE' | 'POZA';
}

export interface Dokument {
  tekst: string;
  zlote: Zloty[];
  /** Osoby sprawdzone ręcznie: dla każdej numery jej wystąpień wśród oznaczeń OSOBA. Bez tego grupuje je `osoby.ts`. */
  osoby?: number[][];
}

export const nachodza = (a: Zakres, b: Zakres) => a.start < b.end && b.start < a.end;
