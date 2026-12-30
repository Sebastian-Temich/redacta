import { Hono } from 'hono';
import { BladApi } from '../bledy.ts';
import type { Srodowisko } from '../srodowisko.ts';

const niegotowe = () => {
  throw new BladApi(501, 'niegotowe');
};

/**
 * Zapisy na start (W-24). Logikę dodaje T25; funkcje SQL: zapis_przyjmij, zapis_potwierdz, zapis_wypisz (gość, rola
 * systemowa) oraz zapis_moj, zapis_moj_dodaj, zapis_moj_usun (sesja).
 */
export function trasyZapisow() {
  return new Hono<Srodowisko>().on('POST', ['/', '/potwierdz', '/wypisz', '/moje'], niegotowe).delete('/moje', niegotowe);
}

/** Lista zapisów w panelu ISKT: zapisy_lista, zapisy_pobierz, zapis_usun. Rolę sprawdza trasyAdmina, jak w oczekujace.ts. */
export function trasyListyZapisow() {
  return new Hono<Srodowisko>().on('GET', ['/zapisy', '/zapisy.csv'], niegotowe).delete('/zapisy/:id', niegotowe);
}
