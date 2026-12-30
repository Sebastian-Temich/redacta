import { Hono } from 'hono';
import { BladApi } from '../bledy.ts';
import type { Srodowisko } from '../srodowisko.ts';

/**
 * Oczekujące na dostęp (W-23). Logikę dodaje T23; funkcje SQL: oczekujace, oczekujacy_przypisz, oczekujacy_odrzuc.
 * Rolę i drugi składnik sprawdza trasyAdmina, bo app.ts rejestruje te trasy po niej.
 */
export function trasyOczekujacych() {
  const niegotowe = () => {
    throw new BladApi(501, 'niegotowe');
  };
  return new Hono<Srodowisko>().get('/', niegotowe).post('/:konto/przypisz', niegotowe).post('/:konto/odrzuc', niegotowe);
}
