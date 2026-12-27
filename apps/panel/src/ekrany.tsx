import { lazy, type ComponentType } from 'react';
import { Start } from './ekrany/start/Start.tsx';

export interface Ekran {
  /** Adres po znaku #, np. /panel/#/proba. */
  sciezka: string;
  etykieta: string;
  Widok: ComponentType;
  /** Ekran techniczny, który nie używa konta ani serwera. Pozostałe są za logowaniem (ekrany/dostep/Brama.tsx). */
  bezLogowania?: boolean;
}

/** Ekrany panelu i zarazem pozycje nawigacji. Kolejne zadania dopisują tu swoje; pierwszy jest domyślny. */
export const ekrany: [Ekran, ...Ekran[]] = [
  { sciezka: '/', etykieta: 'Start', Widok: Start },
  // Przy __PROBA__ równym false Vite usuwa ten import, więc ekranu nie ma w zwykłym buildzie.
  ...(__PROBA__
    ? [
        {
          sciezka: '/proba',
          etykieta: 'Próba',
          bezLogowania: true,
          Widok: lazy(async () => ({ default: (await import('./ekrany/proba/Proba.tsx')).Proba })),
        },
      ]
    : []),
];
