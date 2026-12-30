import type { RolaIskt } from '@redacta/kontrakt';
import type { ComponentType } from 'react';
import { BEZ_DOKUMENTOW, OCZEKUJACE, ZAPISY } from './komunikaty.ts';
import { DokumentyTestowe } from './strony/DokumentyTestowe.tsx';
import { Dziennik } from './strony/Dziennik.tsx';
import { Klient } from './strony/Klient.tsx';
import { Klienci } from './strony/Klienci.tsx';
import { Konta } from './strony/Konta.tsx';
import { Listy } from './strony/Listy.tsx';
import { NowaOrganizacja } from './strony/NowaOrganizacja.tsx';
import { Oczekujace } from './strony/oczekujace/Oczekujace.tsx';
import { Przepisy } from './strony/Przepisy.tsx';
import { Wersja } from './strony/Wersja.tsx';
import { Zapisy } from './strony/zapisy/Zapisy.tsx';

export interface Strona {
  /** Adres względem /iskt, np. /klienci. */
  sciezka: string;
  /** Pozycja w menu; strona bez etykiety (np. szczegóły) ma tylko adres. */
  etykieta?: string;
  /** Strona wymaga jednej z tych ról; to samo sprawdza API. */
  role?: readonly RolaIskt[];
  /** Pozycja w menu pokazuje liczbę osób czekających na dostęp (W-23). */
  licznik?: boolean;
  Widok: ComponentType;
}

function Start() {
  return (
    <>
      <h1>Panel ISKT</h1>
      <p>Tu ISKT prowadzi klientów, osoby, licencje i listy kontrolne. Wybierz pozycję z menu.</p>
      <p>{BEZ_DOKUMENTOW}</p>
    </>
  );
}

const ADMINISTRATOR: RolaIskt[] = ['administrator'];
const REDAKCJA: RolaIskt[] = ['ekspert', 'zatwierdzajacy'];

/** Strony panelu i zarazem pozycje menu. Kolejne zadania dopisują tu swoje. */
export const strony: Strona[] = [
  { sciezka: '/', etykieta: 'Start', Widok: Start },
  { sciezka: '/klienci', etykieta: 'Klienci', role: ADMINISTRATOR, Widok: Klienci },
  { sciezka: '/klienci/nowa', role: ADMINISTRATOR, Widok: NowaOrganizacja },
  { sciezka: '/klienci/:id', role: ADMINISTRATOR, Widok: Klient },
  { sciezka: '/oczekujace', etykieta: OCZEKUJACE.tytul, role: ADMINISTRATOR, licznik: true, Widok: Oczekujace },
  { sciezka: '/zapisy', etykieta: ZAPISY.tytul, role: ADMINISTRATOR, Widok: Zapisy },
  { sciezka: '/przepisy', etykieta: 'Przepisy', role: REDAKCJA, Widok: Przepisy },
  { sciezka: '/listy', etykieta: 'Listy', role: REDAKCJA, Widok: Listy },
  { sciezka: '/listy/:id/wersje/:wersja', role: REDAKCJA, Widok: Wersja },
  { sciezka: '/dokumenty-testowe', etykieta: 'Dokumenty testowe', role: REDAKCJA, Widok: DokumentyTestowe },
  { sciezka: '/konta', etykieta: 'Konta ISKT', role: ADMINISTRATOR, Widok: Konta },
  { sciezka: '/dziennik', etykieta: 'Dziennik', role: ADMINISTRATOR, Widok: Dziennik },
];
