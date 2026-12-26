import { Hono } from 'hono';
import type { Srodowisko, Zaleznosci } from '../srodowisko.ts';

/**
 * Panel ISKT (W-05) powstaje w T4. Funkcje SQL z migracji `operacje` same sprawdzają rolę i drugi składnik,
 * a ich odmowy zamienia na odpowiedzi HTTP `zBazy` z bledy.ts.
 */
export function trasyAdmina(z: Zaleznosci) {
  void z;
  return new Hono<Srodowisko>().all('*', (c) => c.json({ kod: 'nie_zaimplementowano' }, 501));
}
