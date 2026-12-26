import type { ComponentType } from 'react';
import { Start } from './ekrany/start/Start.tsx';

export interface Ekran {
  /** Adres po znaku #, np. /panel/#/proba. */
  sciezka: string;
  etykieta: string;
  Widok: ComponentType;
}

/** Ekrany panelu i zarazem pozycje nawigacji. Kolejne zadania dopisują tu swoje; pierwszy jest domyślny. */
export const ekrany: [Ekran, ...Ekran[]] = [{ sciezka: '/', etykieta: 'Start', Widok: Start }];
