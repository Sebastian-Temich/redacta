/** Treść poradnika z plansz www-*.png. Tekst prawny potwierdza właściciel, więc nie zmieniaj go przy okazji. */
export interface Zrodlo {
  tekst: string;
  adres: string;
}

export interface Tabela {
  /** Nazwa obszaru przewijania dla czytników ekranu. */
  nazwa: string;
  /** Pusta pierwsza kolumna oznacza tabelę porównawczą. */
  kolumny: string[];
  wiersze: string[][];
}

export interface Uwagi {
  uwagi: { tytul: string; tekst: string }[];
  dopisek?: { przed: string; odnosnik: Zrodlo; po: string };
}

export type Sekcja = { naglowek: string } & ({ tabela: Tabela } | Uwagi);

export interface TrescPoradnika {
  /** Tytuł i opis w wynikach wyszukiwania, z planszy www-SEO.png. */
  tytul: string;
  opis: string;
  /** Nazwa strony w ścieżce nad nagłówkiem. */
  sciezka: string;
  naglowek: string;
  /** Krótka odpowiedź pod nagłówkiem. */
  odpowiedz: string;
  stanPrawny: string;
  sekcje: Sekcja[];
  pytania: { pytanie: string; odpowiedz: string }[];
  zrodla: Zrodlo[];
}
