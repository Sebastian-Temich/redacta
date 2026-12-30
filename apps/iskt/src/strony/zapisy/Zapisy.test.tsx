// @vitest-environment happy-dom
/** „Zapisy na start” w panelu ISKT (W-24/K1, K7). Zawartość pliku i role sprawdza API: trasy/zapisy.test.ts. */
import type { ZapisNaStart } from '@redacta/kontrakt';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from '../../App.tsx';
import { ADMINISTRATOR, kliknij, otworz, posprzataj, wpisz } from '../../testy.tsx';

const LISTA = 'GET /api/admin/zapisy';
const PLIK = 'GET /api/admin/zapisy.csv';
const zapis = (id: string, zmiany: Partial<ZapisNaStart> = {}): ZapisNaStart => ({
  id, email: `${id}@zapis.example`, organizacja: null, miejsce: 'samodzielnie', prezentacja: false, strona: '/',
  zgoda_wersja: '1', zgoda_kiedy: '2026-12-30T10:00:00Z', potwierdzono: '2026-12-30T11:30:00Z', ...zmiany,
});
const TRZY = [
  zapis('anna', { organizacja: 'Gmina Łąka', miejsce: 'urzad', prezentacja: true, strona: '/umowa-powierzenia-rodo' }),
  zapis('jan', { strona: 'word' }),
  zapis('ewa', { miejsce: 'iod', strona: 'konto' }),
];

afterEach(() => {
  posprzataj();
  vi.restoreAllMocks();
});

const osoby = () => screen.queryAllByRole('rowheader').map((k) => k.textContent);
const dalej = () => new Promise((ok) => setTimeout(ok));

it('K1: administrator widzi zapisy ze stroną, z której przyszły', async () => {
  otworz('/zapisy', { [LISTA]: () => ({ status: 200, tresc: TRZY }) });
  await screen.findByRole('heading', { level: 1, name: 'Zapisy na start' });
  await screen.findByRole('table');
  const wiersze = screen.getAllByRole('row').slice(1).map((w) => [...(w as HTMLTableRowElement).cells].slice(0, 5).map((k) => k.textContent));
  expect(wiersze).toEqual([
    ['anna@zapis.exampleGmina Łąka', 'Urząd lub samorząd', 'Tak', 'Umowa powierzenia RODO', expect.stringContaining('12:30')],
    ['jan@zapis.example', 'Samodzielnie', 'Nie', 'Panel w Wordzie', expect.any(String)],
    ['ewa@zapis.example', 'Inspektor ochrony danych', 'Nie', 'Konto w serwisie', expect.any(String)],
  ]);
});

it('filtr zostaje w adresie, a „Wstecz” go przywraca', async () => {
  sessionStorage.setItem('redacta.iskt.sesja', JSON.stringify({ token: 't1', token_odnowienia: 'o1' }));
  const odpowiedzi: Record<string, unknown> = { '/api/sesja': ADMINISTRATOR, '/api/admin/zapisy': TRZY };
  vi.stubGlobal('fetch', async (sciezka: string) => Response.json(odpowiedzi[sciezka] ?? []));
  const router = createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: ['/zapisy?miejsce=inne'] });
  render(<RouterProvider router={router} />);
  await screen.findByRole('table');
  expect(osoby(), 'nieznane miejsce jest pominięte').toHaveLength(3);
  wpisz('Szukaj po adresie lub organizacji', 'ŁĄKA');
  expect(osoby()).toEqual(['anna@zapis.exampleGmina Łąka']);
  wpisz('Szukaj po adresie lub organizacji', 'zapis.example');
  wpisz('Gdzie użyje Redacty', 'iod');
  expect(osoby()).toEqual(['ewa@zapis.example']);
  wpisz('Prezentacja', 'tak');
  expect(screen.getByRole('status').textContent).toBe('Nikt nie pasuje do filtra. Zmień go albo wyczyść.');
  await waitFor(() => expect(router.state.location.search).toBe('?szukaj=zapis.example&miejsce=iod&prezentacja=tak'));
  act(() => within(screen.getByRole('navigation', { name: 'Główna' })).getByRole('link', { name: 'Zapisy na start' }).click());
  await waitFor(() => expect(osoby()).toHaveLength(3));
  await act(() => router.navigate(-1));
  await waitFor(() => expect((screen.getByLabelText('Gdzie użyje Redacty') as HTMLSelectElement).value).toBe('iod'));
});

it('K7: pobranie idzie z sesją, jest jedno naraz, a po awarii da się je powtórzyć', async () => {
  const pobrane: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    pobrane.push(this.download);
  });
  URL.createObjectURL = vi.fn(() => 'blob:x');
  let status = 500;
  const { wywolania } = otworz('/zapisy', {
    [LISTA]: () => ({ status: 200, tresc: TRZY }),
    [PLIK]: (_t: never, n) => (n.get('authorization') === 'Bearer t1' ? { status, tresc: { kod: 'blad_serwera' } } : { status: 401 }),
  });
  await screen.findByRole('table');
  kliknij('Pobierz całą listę');
  kliknij('Pobieramy…');
  expect((await screen.findByRole('alert')).textContent).toBe('Nie udało się pobrać listy. Spróbuj ponownie.');
  expect([pobrane, wywolania.filter((w) => w.trasa === PLIK).length]).toEqual([[], 1]);
  status = 200;
  kliknij('Pobierz całą listę');
  await screen.findByText('Lista jest pobrana. Zwykle trafia do folderu Pobrane.');
  expect(pobrane).toEqual(['zapisy-na-start.csv']);
});

it('usunięcie wymaga potwierdzenia i odświeża listę; zapis usunięty wcześniej nie jest błędem', async () => {
  let lista = TRZY;
  let status = 500;
  const { zapisy } = otworz('/zapisy', {
    [LISTA]: () => ({ status: 200, tresc: lista }),
    'DELETE /api/admin/zapisy/jan': () => {
      if (status === 204) lista = lista.filter((z) => z.id !== 'jan');
      return { status, ...(status === 204 ? {} : { tresc: { kod: 'blad_serwera' } }) };
    },
    'DELETE /api/admin/zapisy/ewa': () => {
      lista = lista.filter((z) => z.id !== 'ewa');
      return { status: 404, tresc: { kod: 'nie_znaleziono' } };
    },
  });
  await screen.findByRole('table');
  kliknij('Usuń: jan@zapis.example');
  const okno = within(screen.getByRole('dialog', { name: 'Usunąć zapis?' }));
  expect(okno.getByText('jan@zapis.example')).toBeTruthy();
  okno.getByRole('button', { name: 'Anuluj' }).click();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(zapisy()).toEqual([]);

  kliknij('Usuń: jan@zapis.example');
  kliknij('Usuń');
  expect((await screen.findByRole('alert')).textContent).toBe('Nie udało się usunąć zapisu. Spróbuj ponownie.');
  await act(dalej);
  status = 204;
  kliknij('Usuń');
  await screen.findByText('Zapis jest usunięty.');
  expect(osoby()).toHaveLength(2);

  kliknij('Usuń: ewa@zapis.example');
  kliknij('Usuń');
  await screen.findByText('Tego zapisu już nie było na liście.');
  expect(osoby()).toEqual(['anna@zapis.exampleGmina Łąka']);
});

it('pusta lista nie ma pobierania, a awaria odczytu daje ponowienie', async () => {
  let status = 500;
  otworz('/zapisy', { [LISTA]: () => ({ status, tresc: status === 200 ? [] : { kod: 'blad_serwera' } }) });
  await screen.findByRole('alert');
  status = 200;
  kliknij('Spróbuj ponownie');
  await screen.findByText('Nikt jeszcze się nie zapisał.');
  expect(screen.queryByRole('button', { name: 'Pobierz całą listę' })).toBeNull();
});
