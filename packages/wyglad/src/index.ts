/**
 * Wspólny wygląd trzech aplikacji (ADR-007). Te same wartości są w zmienne.css jako `--kolor-tekst-drugi` itd.;
 * zgodność obu plików i kontrast par kolorów sprawdza wyglad.test.ts.
 */
export const kolory = {
  /** Treść ciągła. */
  tekst: '#142217',
  /** Opisy i podpisy. */
  tekstDrugi: '#46574A',
  /** Nagłówki, etykiety, odnośniki i główny przycisk. */
  akcent: '#163B1D',
  akcentHover: '#2F6239',
  /** Zieleń znaku. Nie jest kolorem tekstu na białym: ma za mały kontrast. */
  zielen: '#86AA79',
  tlo: '#FFFFFF',
  tloJasne: '#E9F0E5',
  linia: '#C9D5C4',
  obramowaniePola: '#163B1D',
  /** Fokus ma dwie obwódki: żółtą przy elemencie i ciemną na zewnątrz, bo sama żółta ginie na białym. */
  fokus: '#E9B824',
  fokusObrys: '#163B1D',
  blad: '#A3271F',
  tloBledu: '#FFE1D9',
  sukces: '#2F6239',
  tloSukcesu: '#DDE8D7',
  uwaga: '#7A5B00',
  tloUwagi: '#FFE58A',
  /** Stan „Nie znaleźliśmy informacji” w przeglądzie ogólnym (W-18): ani błąd, ani uwaga. */
  informacja: '#1D4F91',
} as const;

export const pismo = {
  naglowek: "'Wix Madefor Display', 'Segoe UI', system-ui, sans-serif",
  tekst: "'Wix Madefor Text', 'Segoe UI', system-ui, sans-serif",
} as const;

export const odstepy = { xs: '4px', s: '8px', m: '12px', l: '16px', xl: '24px' } as const;

export const promienie = { pole: '6px', przycisk: '8px', ramka: '14px' } as const;
