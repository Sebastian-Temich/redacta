import { Hono } from 'hono';
import type { Srodowisko, Zaleznosci } from '../srodowisko.ts';

/**
 * Kod na nowym komputerze (W-03) powstaje w T6. Gotowe do użycia: `skrot` z proby.ts oraz funkcje SQL
 * urzadzenie_zapisz, urzadzenie_wydaj_kod i urzadzenie_potwierdz.
 */
export function trasyUrzadzen(z: Zaleznosci) {
  void z;
  return new Hono<Srodowisko>().all('*', (c) => c.json({ kod: 'nie_zaimplementowano' }, 501));
}
