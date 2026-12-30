import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { pamiecRejestracji, pamiecSesji, wyloguj, wyslij, wyslijZSesja } from './api.ts';

const zapytania: { sciezka: string; token: string | null; tresc: unknown }[] = [];
let odpowiedzi: (Response | Error)[] = [];

beforeEach(() => {
  zapytania.length = 0;
  const dane = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => dane.get(k) ?? null,
    setItem: (k: string, w: string) => void dane.set(k, w),
    removeItem: (k: string) => void dane.delete(k),
  });
  vi.stubGlobal('fetch', async (sciezka: string, o: RequestInit) => {
    zapytania.push({
      sciezka,
      token: new Headers(o.headers).get('authorization'),
      tresc: o.body ? JSON.parse(o.body as string) : undefined,
    });
    const odpowiedz = odpowiedzi.shift();
    if (!odpowiedz || odpowiedz instanceof Error) throw odpowiedz ?? new Error('nieoczekiwane zapytanie');
    return odpowiedz;
  });
  pamiecSesji.zapisz({ token: 'stary', token_odnowienia: 'odnowienie' });
});
afterEach(() => vi.unstubAllGlobals());

it('brak połączenia, limit czasu i odpowiedź inna niż JSON to błąd bez wyjątku', async () => {
  odpowiedzi = [new TypeError('sieć'), new DOMException('', 'TimeoutError') as unknown as Error, new Response('<html>')];
  for (let i = 0; i < 3; i += 1) {
    expect(await wyslij('POST', '/x', { tresc: {} })).toEqual({ ok: false, status: 0, kod: 'brak_polaczenia' });
  }
});

it('po 401 odnawia sesję raz i ponawia zapytanie nowym tokenem', async () => {
  odpowiedzi = [
    Response.json({ kod: 'brak_sesji' }, { status: 401 }),
    Response.json({ token: 'nowy', token_odnowienia: 'nowe-odnowienie', role: [] }),
    Response.json({ email: 'jan@gmina.example' }),
  ];
  expect(await wyslijZSesja('GET', '/api/konto')).toEqual({ ok: true, dane: { email: 'jan@gmina.example' } });
  expect(zapytania.map((z) => z.token)).toEqual(['Bearer stary', null, 'Bearer nowy']);
  expect(pamiecSesji.czytaj()).toEqual({ token: 'nowy', token_odnowienia: 'nowe-odnowienie' });
});

it('ponowione zapytanie ma tę samą treść', async () => {
  odpowiedzi = [
    Response.json({ kod: 'brak_sesji' }, { status: 401 }),
    Response.json({ token: 'nowy', token_odnowienia: 'nowe-odnowienie' }),
    Response.json({ stan: 'probna' }),
  ];
  expect((await wyslijZSesja('POST', '/api/dostep/demo', { zgody: ['praca_zawodowa'] })).ok).toBe(true);
  expect(zapytania.map((z) => z.tresc)).toEqual([
    { zgody: ['praca_zawodowa'] }, { token_odnowienia: 'odnowienie' }, { zgody: ['praca_zawodowa'] },
  ]);
});

it('nieudane odnowienie usuwa sesję, a awaria ją zostawia', async () => {
  const brak = () => Response.json({ kod: 'brak_sesji' }, { status: 401 });
  odpowiedzi = [brak(), Response.json({ kod: 'auth_niedostepne' }, { status: 503 })];
  expect(await wyslijZSesja('GET', '/api/konto')).toMatchObject({ status: 503 });
  expect(pamiecSesji.czytaj()).toBeDefined();
  odpowiedzi = [brak(), brak()];
  expect(await wyslijZSesja('GET', '/api/konto')).toMatchObject({ status: 401 });
  expect(pamiecSesji.czytaj()).toBeUndefined();
  expect(await wyslijZSesja('GET', '/api/konto')).toMatchObject({ status: 401 });
  expect(zapytania, 'bez sesji nie ma zapytania').toHaveLength(4);
});

it('wylogowanie wysyła oba tokeny i czyści pamięć dopiero po zakończeniu sesji', async () => {
  odpowiedzi = [Response.json({ kod: 'auth_niedostepne' }, { status: 503 }), new Response(null, { status: 204 })];
  expect((await wyloguj()).ok).toBe(false);
  expect(pamiecSesji.czytaj()).toBeDefined();
  expect((await wyloguj()).ok).toBe(true);
  expect(pamiecSesji.czytaj()).toBeUndefined();
  expect(zapytania[1]).toEqual({
    sciezka: '/api/sesja/wyloguj',
    token: 'Bearer stary',
    tresc: { token_odnowienia: 'odnowienie' },
  });
});

it('uszkodzona pamięć nie psuje strony', () => {
  sessionStorage.setItem('redacta.rejestracja', '{');
  expect(pamiecRejestracji.czytaj()).toBeUndefined();
});
