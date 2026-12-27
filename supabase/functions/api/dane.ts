/** Odczyt pól żądania w trasach panelu ISKT. Zakres i wymagalność wartości sprawdza funkcja SQL. */
import { BladApi } from './bledy.ts';
import type { Kontekst } from './srodowisko.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Pola = Record<string, unknown>;

export async function pola(c: Kontekst): Promise<Pola> {
  const dane: unknown = await c.req.json().catch(() => undefined);
  if (typeof dane !== 'object' || dane === null || Array.isArray(dane)) throw new BladApi(422, 'niepoprawne_dane');
  return dane as Pola;
}

/** Tekst albo `null`; błąd ma kod pola. */
export function tekst(p: Pola, pole: string, max = 1000): string | null {
  const w = p[pole];
  if (w === undefined || w === null) return null;
  // Postgres nie przyjmuje znaku zerowego, a bez tego byłoby 500.
  if (typeof w !== 'string' || w.length > max || w.includes('\0')) throw new BladApi(422, pole);
  return w;
}

export function data(p: Pola, pole: string): string | null {
  const w = tekst(p, pole);
  if (!w) return null;
  const d = new Date(`${w}T00:00:00Z`);
  if (!/^\d{4}-\d\d-\d\d$/.test(w) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== w) {
    throw new BladApi(422, 'daty');
  }
  return w;
}

/** Numer wersji zapisu, którą widziała osoba. */
export function wersja(p: Pola, pole = 'wersja'): number {
  if (!Number.isInteger(p[pole]) || Math.abs(p[pole] as number) > 2 ** 31 - 1) {
    throw new BladApi(422, 'niepoprawne_dane');
  }
  return p[pole] as number;
}

/** Zły identyfikator to ten sam wynik co nieznany. */
export function uuid(w: unknown): string {
  if (typeof w !== 'string' || !UUID.test(w)) throw new BladApi(404, 'nie_znaleziono');
  return w;
}

/** Identyfikator dodania z panelu: ponowione żądanie nie tworzy drugiego obiektu. */
export function operacja(p: Pola): string {
  if (typeof p.operacja !== 'string' || !UUID.test(p.operacja)) throw new BladApi(422, 'niepoprawne_dane');
  return p.operacja;
}

export const idZeSciezki = (c: Kontekst) => uuid(c.req.param('id'));
