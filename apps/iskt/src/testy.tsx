/** Pomocnicze do testów ekranów: panel w przeglądarce udawanej przez happy-dom i API z podanych odpowiedzi. */
import type { OrganizacjaSzczegoly, StanSesji } from '@redacta/kontrakt';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { App } from './App.tsx';
import { zapomnijDane } from './pamiec.ts';
import { strony, type Strona } from './strony.tsx';

type Odpowiedz = { status: number; tresc?: unknown } | Promise<{ status: number; tresc?: unknown }>;
export type Trasy = Record<string, (tresc: never, naglowki: Headers) => Odpowiedz>;

export const ADMINISTRATOR: StanSesji = {
  role: ['administrator'], drugi_skladnik: true, totp: true, urzadzenie_potwierdzone: false,
};

/** Otwiera panel. Zapytania spoza `trasy` kończą się błędem 500; `wywolania` ma je wszystkie w kolejności. */
export function otworz(adres: string, trasy: Trasy, { stan = ADMINISTRATOR, lista = strony }: {
  stan?: StanSesji | null;
  lista?: Strona[];
} = {}) {
  const wywolania: { trasa: string; tresc: unknown }[] = [];
  if (stan) sessionStorage.setItem('redacta.iskt.sesja', JSON.stringify({ token: 't1', token_odnowienia: 'o1' }));
  const wszystkie: Trasy = { 'GET /api/sesja': () => ({ status: 200, tresc: stan }), ...trasy };
  vi.stubGlobal('fetch', async (sciezka: string, opcje: RequestInit) => {
    const trasa = `${opcje.method} ${sciezka}`;
    const tresc: unknown = opcje.body ? JSON.parse(opcje.body as string) : undefined;
    wywolania.push({ trasa, tresc });
    const o = (await wszystkie[trasa]?.(tresc as never, new Headers(opcje.headers))) ?? { status: 500, tresc: { kod: 'blad_serwera' } };
    return new Response(o.tresc === undefined ? null : JSON.stringify(o.tresc), { status: o.status });
  });
  // Ten sam rodzaj routera co w main.tsx: zwykły MemoryRouter nie umie zatrzymać przejścia.
  render(
    <RouterProvider router={createMemoryRouter([{ path: '*', element: <App strony={lista} /> }], { initialEntries: [adres] })} />,
  );
  return { wywolania, zapisy: () => wywolania.filter((w) => !w.trasa.startsWith('GET')) };
}

export function posprzataj() {
  cleanup();
  sessionStorage.clear();
  zapomnijDane();
  vi.unstubAllGlobals();
}

export const wpisz = (etykieta: string, value: string) =>
  fireEvent.change(screen.getByLabelText(etykieta), { target: { value } });
export const kliknij = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

export const ID = '00000000-0000-4000-8000-000000000001';
export const organizacja = (zmiany: Partial<OrganizacjaSzczegoly> = {}): OrganizacjaSzczegoly => ({
  id: ID, nazwa: 'Gmina Przykładowa', nip: '1111111111', typ: 'samorzad', kontakt_nazwa: null, kontakt_email: null,
  informatyk_nazwa: null, informatyk_email: null, demo: null, wersja: 1,
  jednostki: [{ id: '00000000-0000-4000-8000-000000000011', nazwa: 'Urząd Gminy', stanowiska: 3, zajete: 1 }],
  licencja: {
    wersja: 1, rodzaj: 'szkic', stan: 'szkic', wazna_od: null, wazna_do: null, umowa_data: null, pokaz_od: null, listy: [],
  },
  blokada: null,
  osoby: [{
    id: '00000000-0000-4000-8000-000000000021', imie_nazwisko: 'Jan Testowy', email: 'jan.testowy@gmina.example',
    jednostka_id: '00000000-0000-4000-8000-000000000011', rola: 'uzytkownik', stan: 'aktywna', zaproszenie: null,
  }],
  ...zmiany,
});
