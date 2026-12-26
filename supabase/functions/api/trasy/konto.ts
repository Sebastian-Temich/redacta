import { Hono } from 'hono';
import type { Srodowisko, Zaleznosci } from '../srodowisko.ts';

/**
 * Rejestracja, hasło i usunięcie konta (W-02) powstają w T5. Gotowe do użycia: `potwierdzKodKonta` z kody.ts
 * oraz funkcje SQL konto_zarejestruj, zaproszenie_sprawdz, moj_dostep i konto_usun.
 */
export function trasyKonta(z: Zaleznosci) {
  void z;
  return new Hono<Srodowisko>().all('*', (c) => c.json({ kod: 'nie_zaimplementowano' }, 501));
}
