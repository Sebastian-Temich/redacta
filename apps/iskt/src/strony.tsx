import type { RolaIskt } from '@redacta/kontrakt';
import type { ComponentType } from 'react';
import { Dziennik } from './strony/Dziennik.tsx';
import { Klient } from './strony/Klient.tsx';
import { Klienci } from './strony/Klienci.tsx';
import { Konta } from './strony/Konta.tsx';
import { NowaOrganizacja } from './strony/NowaOrganizacja.tsx';

export interface Strona {
  /** Adres względem /iskt, np. /klienci. */
  sciezka: string;
  /** Pozycja w menu; strona bez etykiety (np. szczegóły) ma tylko adres. */
  etykieta?: string;
  /** Rola potrzebna do strony; to samo sprawdza API. */
  rola?: RolaIskt;
  Widok: ComponentType;
}

function Start() {
  return (
    <>
      <h1>Panel ISKT</h1>
      <p>Tu ISKT prowadzi klientów, osoby, licencje i listy kontrolne. Wybierz pozycję z menu.</p>
    </>
  );
}

/** Strony panelu i zarazem pozycje menu. Kolejne zadania dopisują tu swoje. */
export const strony: Strona[] = [
  { sciezka: '/', etykieta: 'Start', Widok: Start },
  { sciezka: '/klienci', etykieta: 'Klienci', rola: 'administrator', Widok: Klienci },
  { sciezka: '/klienci/nowa', rola: 'administrator', Widok: NowaOrganizacja },
  { sciezka: '/klienci/:id', rola: 'administrator', Widok: Klient },
  { sciezka: '/konta', etykieta: 'Konta ISKT', rola: 'administrator', Widok: Konta },
  { sciezka: '/dziennik', etykieta: 'Dziennik', rola: 'administrator', Widok: Dziennik },
];
