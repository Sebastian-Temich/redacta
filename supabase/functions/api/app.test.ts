import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { czyOdpowiedzZdrowia, SCIEZKA_ZDROWIA } from '../../../packages/kontrakt/src/index.ts';
import { utworzApi } from './app.ts';
import type { Zaleznosci } from './srodowisko.ts';

// Trasy bez logowania nie mogą zależeć od bazy ani Supabase Auth.
const niedostepne = new Proxy({}, {
  get() {
    throw new Error('wywołanie bazy albo Supabase Auth');
  },
});
const api = () => utworzApi({ auth: niedostepne, baza: niedostepne } as Zaleznosci);

afterEach(() => vi.restoreAllMocks());

it('GET /api/health odpowiada 200 zgodnie z kontraktem', async () => {
  const o = await api().request(SCIEZKA_ZDROWIA);
  expect(o.status).toBe(200);
  expect(czyOdpowiedzZdrowia(await o.json())).toBe(true);
});

it('nieznana trasa daje 404 z kodem', async () => {
  const o = await api().request('/api/nie-ma');
  expect(o.status).toBe(404);
  expect(await o.json()).toEqual({ kod: 'nie_znaleziono' });
});

it.each([
  ['POST', '/api/konto'],
  ['POST', '/api/konto/rejestracja'],
  ['POST', '/api/urzadzenia'],
  ['POST', '/api/urzadzenia/kod'],
])('%s %s jest zarejestrowane i odpowiada 501', async (metoda, sciezka) => {
  const o = await api().request(sciezka, { method: metoda });
  expect(o.status).toBe(501);
  expect(await o.json()).toEqual({ kod: 'nie_zaimplementowano' });
});

it('błąd daje 500 z identyfikatorem, a treść błędu nie trafia do odpowiedzi ani logu', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const a = api();
  a.get('/awaria', () => {
    throw new Error('jan@example.com');
  });
  const o = await a.request('/api/awaria');
  const tresc = await o.text();
  expect(o.status).toBe(500);
  expect(JSON.parse(tresc)).toMatchObject({ kod: 'blad_serwera', id: expect.any(String) });
  expect(tresc + JSON.stringify(log.mock.calls)).not.toContain('jan@example.com');
  expect(log).toHaveBeenCalledOnce();
});

it('funkcja w Deno używa tych samych wersji pakietów co testy', () => {
  const czytaj = (plik: string) => JSON.parse(readFileSync(new URL(plik, import.meta.url), 'utf8')) as unknown;
  const { imports } = czytaj('./deno.json') as { imports: Record<string, string> };
  const { devDependencies } = czytaj('../../../package.json') as { devDependencies: Record<string, string> };
  expect(imports).toEqual({
    hono: `npm:hono@${devDependencies.hono}`,
    'hono/factory': `npm:hono@${devDependencies.hono}/factory`,
    nodemailer: `npm:nodemailer@${devDependencies.nodemailer}`,
    postgres: `npm:postgres@${devDependencies.postgres}`,
  });
});
