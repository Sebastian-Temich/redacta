import type { Kontekst } from './srodowisko.ts';

export type Zdarzenie =
  | 'sesja.start'
  | 'sesja.odmowa'
  | 'sesja.limit_prob'
  | 'sesja.odnowienie'
  | 'sesja.koniec'
  | 'sesja.totp'
  | 'sesja.kod'
  | 'dostep.ok'
  | 'dostep.brak'
  | 'dostep.sesja'
  | 'dostep.odmowa'
  | 'konto.rejestracja'
  | 'konto.potwierdzenie'
  | 'konto.kod_bledny'
  | 'konto.limit_prob'
  | 'konto.haslo'
  | 'konto.usuniecie'
  | 'konto.blad';

/** Log ma tylko zdarzenie, identyfikator żądania i stały kod powodu. Nigdy danych z żądania. */
export function zapiszLog(c: Kontekst, zdarzenie: Zdarzenie, powod?: string) {
  console.log(JSON.stringify({ zdarzenie, id: c.get('id'), ...(powod ? { powod } : {}) }));
}
