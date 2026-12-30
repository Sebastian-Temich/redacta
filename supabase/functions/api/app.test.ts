import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  czyOdpowiedzZdrowia, SCIEZKA_LISTY_ZAPISOW, SCIEZKA_OCZEKUJACYCH, SCIEZKA_PLIKU_ZAPISOW, SCIEZKA_ZDROWIA, SCIEZKI_DOSTEPU,
  SCIEZKI_ZAPISOW, sciezkaOdrzucenia, sciezkaPrzypisania, sciezkaZapisu,
} from '../../../packages/kontrakt/src/index.ts';
import { utworzApi } from './app.ts';
import type { Zaleznosci } from './srodowisko.ts';
import { CZAS_STARTU, utworzStanowisko, type Stanowisko } from './testy/stanowisko.ts';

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
  ['POST', SCIEZKI_DOSTEPU.demo],
  ['POST', SCIEZKI_DOSTEPU.prosba],
  ['POST', SCIEZKI_ZAPISOW.zapis],
  ['POST', SCIEZKI_ZAPISOW.potwierdz],
  ['POST', SCIEZKI_ZAPISOW.wypisz],
  ['POST', SCIEZKI_ZAPISOW.moje],
  ['DELETE', SCIEZKI_ZAPISOW.moje],
])('%s %s jest zarejestrowane i do czasu T22 i T25 daje 501', async (method, sciezka) => {
  const o = await api().request(sciezka, { method });
  expect(o.status).toBe(501);
  expect(await o.json()).toEqual({ kod: 'niegotowe' });
  expect((await api().request(sciezka, { method: 'PUT' })).status).toBe(404);
});

describe('trasy panelu ISKT', () => {
  let s: Stanowisko;
  beforeAll(async () => {
    s = await utworzStanowisko();
  }, CZAS_STARTU);
  afterAll(() => s.zamknij());

  const id = 'dddddddd-0000-4000-8000-000000000001';
  const trasy = [
    ['GET', SCIEZKA_OCZEKUJACYCH],
    ['POST', sciezkaPrzypisania(id)],
    ['POST', sciezkaOdrzucenia(id)],
    ['GET', SCIEZKA_LISTY_ZAPISOW],
    ['GET', SCIEZKA_PLIKU_ZAPISOW],
    ['DELETE', sciezkaZapisu(id)],
  ] as const;

  it('oczekujące i zapisy dają 501 tylko administratorowi z drugim składnikiem', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const [administrator, ekspert, bezKodu] = [
      await s.kontoIskt(['administrator']), await s.kontoIskt(['ekspert']), await s.kontoIskt(['administrator'], false),
    ];
    for (const [metoda, sciezka] of trasy) {
      const wynik = async (kto?: { token: string; urzadzenie: string }) => {
        const o = await s.wyslij(metoda, sciezka, kto);
        return [o.status, ((await o.json()) as { kod: string }).kod];
      };
      expect(await wynik(administrator), sciezka).toEqual([501, 'niegotowe']);
      expect(await wynik(ekspert), sciezka).toEqual([403, 'brak_roli']);
      expect(await wynik(bezKodu), sciezka).toEqual([403, 'brak_drugiego_skladnika']);
      expect(await wynik(), sciezka).toEqual([401, 'brak_sesji']);
    }
    log.mockRestore();
  });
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
