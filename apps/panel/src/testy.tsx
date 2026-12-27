/** Pomocnicze do testów ekranów: panel w przeglądarce udawanej przez happy-dom, atrapa Worda i udawane API. */
import {
  regulyListy, type ListaPanelu, type PaczkaList, type StanDostepu, type TrescListy, type Uprawnienia,
} from '@redacta/kontrakt';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, vi } from 'vitest';
import listaPrzykladowa from '../../../packages/silnik/dane/lista-przykladowa.json';
import { App } from './App.tsx';
import type { Ekran } from './ekrany.tsx';
import { umowaPrzykladowa } from './ekrany/proba/umowa.ts';
import { AtrapaWorda } from './word/atrapa.ts';

export const EMAIL = 'jan.testowy@gmina.example';
export const HASLO = 'przykladowe-haslo-1';
export const KOD = '246802';
const PARTYCJA = 'partycja-';
const PAKIET = umowaPrzykladowa();

export const uprawnienia = (stan: StanDostepu, zmiany: Partial<Uprawnienia> = {}): Uprawnienia => ({
  stan,
  plan: stan === 'czeka' ? null : stan === 'probna' ? 'pokazowy' : 'organizacja',
  listy: stan === 'czeka' ? [] : ['umowa_powierzenia'],
  wazna_do: stan === 'czeka' ? null : '2027-12-31',
  pelny_dostep_do: stan === 'czeka' ? null : '2028-01-14',
  organizacja: stan === 'czeka' ? null : 'Gmina Przykładowa',
  jednostka: stan === 'czeka' ? null : 'Urząd Gminy',
  ...zmiany,
});

/** Paczka z listą „Umowa powierzenia” w podanej wersji; `null` to lista bez obowiązującej wersji. */
export function paczkaList(wersja: string | null, zmiany: Partial<ListaPanelu> = {}): PaczkaList {
  const lista: ListaPanelu = {
    id: 'umowa_powierzenia', nazwa: 'Umowa powierzenia', wersja,
    reguly: wersja === null ? null : regulyListy(listaPrzykladowa as TrescListy), od: {}, ...zmiany,
  };
  return { znacznik: `wersja-${wersja}`, listy: [lista] };
}

/** API z jedną osobą. Testy zmieniają pola w trakcie, tak jak robi to administrator albo upływ czasu. */
export function udawaneApi() {
  const api = {
    dostep: { status: 200, tresc: uprawnienia('aktywna') as unknown },
    listy: paczkaList('1.0'),
    /** Sesja po stronie serwera; `false` to na przykład 30 dni. */
    sesjaZyje: true,
    polaczenie: true,
    potwierdzone: new Set<string>(),
    /** Odpowiedź na wybraną trasę zamiast zwykłej. */
    zamiast: {} as Record<string, { status: number; tresc?: unknown } | Promise<{ status: number; tresc?: unknown }>>,
    zapytania: [] as { trasa: string; tresc: unknown }[],
    /** Trasa i status każdej odpowiedzi. */
    odpowiedzi: [] as string[],
    token: '',
    ile: (trasa: string) => api.zapytania.filter((z) => z.trasa === trasa).length,
  };
  let numer = 0;
  const sesja = (urzadzenie: string) => {
    numer += 1;
    api.token = `token-${numer}`;
    return {
      status: 200,
      tresc: {
        token: api.token, token_odnowienia: `odnowienie-${numer}`, wazny_przez: 3600, role: [], drugi_skladnik: false,
        totp: false, urzadzenie_potwierdzone: api.potwierdzone.has(urzadzenie),
      },
    };
  };
  const odpowiedz = (trasa: string, tresc: Record<string, string>, naglowki: Headers): { status: number; tresc?: unknown } => {
    const urzadzenie = naglowki.get('x-redacta-urzadzenie') ?? '';
    if (trasa === 'POST /api/sesja/zaloguj') {
      if (tresc.haslo !== HASLO) return { status: 400, tresc: { kod: 'zle_dane' } };
      api.sesjaZyje = true;
      return sesja(urzadzenie);
    }
    if (trasa === 'POST /api/sesja/odnow') {
      const wazny = api.sesjaZyje && tresc.token_odnowienia === `odnowienie-${numer}`;
      return wazny ? sesja(urzadzenie) : { status: 401, tresc: { kod: 'brak_sesji' } };
    }
    if (!api.sesjaZyje || naglowki.get('authorization') !== `Bearer ${api.token}`) {
      return { status: 401, tresc: { kod: 'brak_sesji' } };
    }
    if (trasa === 'POST /api/sesja/wyloguj') {
      api.sesjaZyje = false;
      return { status: 204 };
    }
    if (trasa === 'POST /api/urzadzenia/kod') return { status: 200, tresc: { stan: 'kod_wyslany' } };
    if (trasa === 'POST /api/urzadzenia/potwierdz') {
      if (tresc.kod !== KOD) return { status: 400, tresc: { kod: 'bledny_kod' } };
      api.potwierdzone.add(urzadzenie);
      return { status: 204 };
    }
    if (!api.potwierdzone.has(urzadzenie)) return { status: 403, tresc: { kod: 'kod_wymagany' } };
    if (trasa === 'GET /api/listy' && api.dostep.status === 200) {
      if (naglowki.get('if-none-match') === `"${api.listy.znacznik}"`) return { status: 304 };
      return { status: 200, tresc: api.listy };
    }
    if (/ \/api\/(sprawdzenia|wzory)/.test(trasa) && api.dostep.status === 200) {
      const { stan } = api.dostep.tresc as Uprawnienia;
      if (stan === 'wygasla') return { status: 403, tresc: { kod: 'licencja_wygasla' } };
      if (trasa === 'GET /api/sprawdzenia/klucz') return { status: 200, tresc: { klucz: '0f'.repeat(32) } };
      if (trasa === 'POST /api/sprawdzenia') return { status: 200, tresc: { id: tresc.id, kiedy: '2026-12-27T10:00:00.000Z' } };
      const punkt = /wzory\/([^?]+)/.exec(trasa)?.[1];
      return { status: 200, tresc: { wzor: (listaPrzykladowa as TrescListy).punkty.find((p) => p.id === punkt)?.wzor ?? null } };
    }
    return api.dostep;
  };
  vi.stubGlobal('fetch', async (sciezka: string, opcje: RequestInit) => {
    const trasa = `${opcje.method} ${sciezka}`;
    const tresc = opcje.body ? (JSON.parse(opcje.body as string) as Record<string, string>) : {};
    api.zapytania.push({ trasa, tresc });
    if (!api.polaczenie) throw new TypeError('brak sieci');
    const o = (await api.zamiast[trasa]) ?? odpowiedz(trasa, tresc, new Headers(opcje.headers));
    api.odpowiedzi.push(`${trasa} ${o.status}`);
    return new Response(o.tresc === undefined ? null : JSON.stringify(o.tresc), { status: o.status });
  });
  return api;
}
export type UdawaneApi = ReturnType<typeof udawaneApi>;

/** Otwiera panel; drugie wywołanie po `zamknij` to ponowne uruchomienie Worda z tą samą pamięcią. */
export function otworz(
  { wordApi = '1.9', ekrany, pakiet = PAKIET }: { wordApi?: string; ekrany?: [Ekran, ...Ekran[]]; pakiet?: Uint8Array } = {},
) {
  const word = new AtrapaWorda(pakiet, { wordApi, partycja: PARTYCJA });
  const { unmount } = render(<App word={word} {...(ekrany ? { ekrany } : {})} />);
  return { word, zamknij: unmount };
}

/** Komputer po zalogowaniu i kodzie, bez przechodzenia przez formularze. */
export function zalogowany(api: UdawaneApi) {
  const zapisz = (nazwa: string, wartosc: unknown) =>
    localStorage.setItem(`${PARTYCJA}redacta-${nazwa}`, JSON.stringify(wartosc));
  api.token = 'token-0';
  api.potwierdzone.add('komputer-testowy');
  zapisz('urzadzenie', 'komputer-testowy');
  zapisz('sesja', { token: 'token-0', token_odnowienia: 'odnowienie-0', email: EMAIL });
}

export function posprzataj() {
  cleanup();
  localStorage.clear();
  window.location.hash = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
}

export const naglowek = (name: string) => screen.findByRole('heading', { level: 1, name });
export const kliknij = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
export const wpisz = (etykieta: string, value: string) =>
  fireEvent.change(screen.getByLabelText(etykieta), { target: { value } });
export const alarm = (tekst: string) =>
  waitFor(() => expect(screen.getAllByRole('alert').map((a) => a.textContent)).toContain(tekst));
export const status = (tekst: string) =>
  waitFor(() => expect(screen.getAllByRole('status').map((a) => a.textContent)).toContain(tekst));
export async function zaloguj(haslo = HASLO) {
  await naglowek('Zaloguj się do Redacty');
  wpisz('E-mail służbowy', EMAIL);
  wpisz('Hasło', haslo);
  kliknij('Zaloguj się');
}
/** Powrót do panelu po chwili pracy w dokumencie. */
export async function wrocDoPanelu(poMs = 60_000) {
  vi.setSystemTime(Date.now() + poMs);
  await act(async () => void window.dispatchEvent(new Event('focus')));
}
