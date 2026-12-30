import { Hono } from 'hono';
import { BladApi } from '../bledy.ts';
import type { Srodowisko } from '../srodowisko.ts';

/** Włączenie demo i prośba o dostęp (W-22). Logikę dodaje T22; funkcje SQL: demo_wlacz, prosba_zloz, moja_prosba. */
export function trasyDostepu() {
  return new Hono<Srodowisko>().on('POST', ['/demo', '/prosba'], () => {
    throw new BladApi(501, 'niegotowe');
  });
}
