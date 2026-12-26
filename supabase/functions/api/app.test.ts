import { afterEach, expect, it, vi } from 'vitest';
import { czyOdpowiedzZdrowia, SCIEZKA_ZDROWIA } from '../../../packages/kontrakt/src/index.ts';
import { utworzApi } from './app.ts';

afterEach(() => vi.restoreAllMocks());

it('GET /api/health odpowiada 200 zgodnie z kontraktem', async () => {
  const o = await utworzApi().request(SCIEZKA_ZDROWIA);
  expect(o.status).toBe(200);
  expect(czyOdpowiedzZdrowia(await o.json())).toBe(true);
});

it('nieznana trasa daje 404 z kodem', async () => {
  const o = await utworzApi().request('/api/nie-ma');
  expect(o.status).toBe(404);
  expect(await o.json()).toEqual({ kod: 'nie_znaleziono' });
});

it('błąd daje 500 z identyfikatorem, a treść błędu nie trafia do odpowiedzi ani logu', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const api = utworzApi();
  api.get('/awaria', () => {
    throw new Error('jan@example.com');
  });
  const o = await api.request('/api/awaria');
  const tresc = await o.text();
  expect(o.status).toBe(500);
  expect(JSON.parse(tresc)).toMatchObject({ kod: 'blad_serwera' });
  expect(tresc + JSON.stringify(log.mock.calls)).not.toContain('jan@example.com');
  expect(log).toHaveBeenCalledOnce();
});
