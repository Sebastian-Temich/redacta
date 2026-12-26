import type { ComponentType } from 'react';

export interface Strona {
  /** Adres względem /iskt, np. /klienci. */
  sciezka: string;
  /** Pozycja w menu; strona bez etykiety (np. szczegóły) ma tylko adres. */
  etykieta?: string;
  Widok: ComponentType;
}

function Start() {
  return (
    <>
      <h1>Panel ISKT</h1>
      <p>Tu ISKT prowadzi klientów, osoby, licencje i listy kontrolne. Panel jest w budowie.</p>
    </>
  );
}

/** Strony panelu i zarazem pozycje menu. Kolejne zadania dopisują tu swoje. */
export const strony: Strona[] = [{ sciezka: '/', etykieta: 'Start', Widok: Start }];
