import type { Kontekst } from './srodowisko.ts';

export type Zdarzenie =
  | 'sesja.start'
  | 'sesja.odmowa'
  | 'sesja.limit_prob'
  | 'sesja.odnowienie'
  | 'sesja.koniec'
  | 'sesja.totp'
  | 'sesja.kod'
  | 'urzadzenie.kod'
  | 'urzadzenie.potwierdzone'
  | 'dostep.ok'
  | 'dostep.brak'
  | 'dostep.sesja'
  | 'dostep.odmowa'
  | 'dostep.demo'
  | 'dostep.prosba'
  | 'dostep.blad'
  | 'konto.rejestracja'
  | 'konto.potwierdzenie'
  | 'konto.kod_bledny'
  | 'konto.limit_prob'
  | 'konto.haslo'
  | 'konto.usuniecie'
  | 'konto.blad'
  | 'admin.zmiana'
  | 'admin.konflikt'
  | 'admin.odmowa'
  | 'oczekujace.przypisano'
  | 'oczekujace.poczta_blad'
  | 'oczekujace.wiadomosc'
  | 'oczekujace.odrzucono'
  | 'lista.pobrana'
  | 'lista.zmiana'
  | 'lista.szkic'
  | 'lista.test'
  | 'lista.publikacja'
  | 'lista.publikacja_odmowa'
  | 'lista.wycofanie'
  | 'lista.niezmienna'
  | 'lista.konflikt'
  | 'lista.odmowa'
  | 'sprawdzenie.zapis'
  | 'sprawdzenie.limit_demo'
  | 'decyzja.zapis'
  | 'wzor.pobrany'
  | 'zapis.przyjety'
  | 'zapis.potwierdzony'
  | 'zapis.wypisany'
  | 'zapis.token'
  | 'zapis.limit'
  | 'zapis.blad'
  | 'poczta.start'
  | 'poczta.wyslana'
  | 'poczta.blad';

/**
 * Log ma tylko zdarzenie, identyfikator żądania, stały kod powodu i identyfikator zmienionego obiektu.
 * Nigdy danych z żądania.
 */
export function zapiszLog(c: Kontekst, zdarzenie: Zdarzenie, powod?: string, obiekt?: string) {
  console.log(
    JSON.stringify({ zdarzenie, id: c.get('id'), ...(powod ? { powod } : {}), ...(obiekt ? { obiekt } : {}) }),
  );
}
