import { lazy, type ComponentType } from 'react';
import { KoniecDemo } from './ekrany/demo/KoniecDemo.tsx';
import { Konto } from './ekrany/konto/Konto.tsx';
import { Raport } from './ekrany/raport/Raport.tsx';
import { Start } from './ekrany/start/Start.tsx';
import { Wybor } from './ekrany/start/Wybor.tsx';
import { Szczegol } from './ekrany/szczegol/Szczegol.tsx';
import { Wyniki } from './ekrany/wyniki/Wyniki.tsx';

export interface Ekran {
  /** Adres po znaku #, np. /panel/#/proba. */
  sciezka: string;
  etykieta: string;
  Widok: ComponentType;
  /** Ekran techniczny, który nie używa konta ani serwera. Pozostałe są za logowaniem (ekrany/dostep/Brama.tsx). */
  bezLogowania?: boolean;
  /** Ekran, do którego wchodzi się z innego ekranu, a nie z nawigacji. */
  bezMenu?: boolean;
  /** Ekran działa też po wygaśnięciu licencji, bez wyboru „Pokaż same braki”. */
  poWygasnieciu?: boolean;
}

/** Ekrany panelu i zarazem pozycje nawigacji (poza `bezMenu`). Kolejne zadania dopisują tu swoje; pierwszy jest domyślny i prowadzi do niego logo. */
export const ekrany: [Ekran, ...Ekran[]] = [
  { sciezka: '/', etykieta: 'Start', Widok: Start },
  { sciezka: '/wybor', etykieta: 'Wybór', Widok: Wybor, bezMenu: true },
  { sciezka: '/wyniki', etykieta: 'Wyniki', Widok: Wyniki, bezMenu: true },
  { sciezka: '/szczegol', etykieta: 'Punkt', Widok: Szczegol, bezMenu: true },
  { sciezka: '/raport', etykieta: 'Raport', Widok: Raport, bezMenu: true },
  { sciezka: '/koniec-demo', etykieta: 'Koniec demo', Widok: KoniecDemo, bezMenu: true },
  { sciezka: '/konto', etykieta: 'Moje konto', Widok: Konto, poWygasnieciu: true },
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
