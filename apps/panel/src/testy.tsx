/** Pomocnicze do testów ekranów: panel w przeglądarce udawanej przez happy-dom, atrapa Worda i udawane API. */
import {
  regulyListyWersji2, type ListaPaneluWersji2, type NoweSprawdzenieWersji2, type PaczkaListWersji2,
  type SprawdzenieZHistoriiWersji2, type StanDostepu, type TrescListy, type Uprawnienia, type ZapisDecyzji, type ZmianaListy,
} from '@redacta/kontrakt';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, vi } from 'vitest';
import listaOgolna from '../../../packages/silnik/dane/lista-ogolna-przykladowa.json';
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

/** Demo osoby: bez organizacji i daty końca, z licznikiem (W-22). */
export const wDemo = (wykorzystane: number): Uprawnienia =>
  uprawnienia('probna', {
    plan: 'demo', demo: { wykorzystane, limit: 5 }, wazna_do: null, pelny_dostep_do: null, organizacja: null, jednostka: null,
  });

/** Punkt przeglądu, który w testach sprawdza dokładniej lista „Umowa powierzenia” (W-18/R6). */
export const ZASTAPIONY = 'przyklad-opiekun';
const POWIERZENIE: TrescListy = {
  ...(listaPrzykladowa as TrescListy),
  rozpoznanie: {
    tytul: ['umowa powierzenia', 'umowa o powierzenie', 'powierzenie przetwarzania'],
    tresc: ['podmiot przetwarzający', 'dalsze powierzenie', 'administrator powierza'],
  },
  zastepuje: [ZASTAPIONY],
};
/** Przegląd o klubie sportowym: w zwykłej umowie żaden jego punkt nie dotyczy dokumentu. */
export const przeglad = (zmiany: Partial<ListaPaneluWersji2> = {}): ListaPaneluWersji2 => ({
  id: 'przeglad_ogolny', nazwa: 'Przegląd przykładowy', rodzaj: 'ogolna', wersja: '3.0',
  reguly: regulyListyWersji2(listaOgolna as TrescListy, 'ogolna'), od: {}, ...zmiany,
});

/** Lista „Umowa powierzenia” w podanej wersji; `null` to lista bez obowiązującej wersji. */
export const powierzenie = (wersja: string | null, zmiany: Partial<ListaPaneluWersji2> = {}): ListaPaneluWersji2 => ({
  id: 'umowa_powierzenia', nazwa: 'Umowa powierzenia', rodzaj: 'szczegolowa', wersja,
  reguly: wersja === null ? null : regulyListyWersji2(POWIERZENIE, 'szczegolowa'), od: {}, ...zmiany,
});
/** Druga lista szczegółowa: umowa najmu rozpoznawana po tytule. */
export const najem = (): ListaPaneluWersji2 =>
  powierzenie('2.0', {
    id: 'lista_najmu', nazwa: 'Umowa najmu',
    reguly: regulyListyWersji2({ ...POWIERZENIE, rozpoznanie: { tytul: ['umowa najmu'], tresc: [] }, zastepuje: [] }, 'szczegolowa'),
  });

export const paczkaList = (wersja: string | null, zmiany: Partial<ListaPaneluWersji2> = {}): PaczkaListWersji2 => ({
  znacznik: `wersja-${wersja}`, listy: [przeglad(), powierzenie(wersja, zmiany)],
});

export const LISTY = 'GET /api/listy?wersja=2';
export const HISTORIA = 'GET /api/sprawdzenia?wersja=2';

/** API z jedną osobą. Testy zmieniają pola w trakcie, tak jak robi to administrator albo upływ czasu. */
export function udawaneApi() {
  const api = {
    dostep: { status: 200, tresc: uprawnienia('aktywna') as unknown },
    listy: paczkaList('1.0'),
    /** „Moje konto” bez `dostep`, który jest wyżej. `sprawdzenia`: sprzed testu; grupa liczy się raz (ADR-012). */
    konto: { miesiac: '2026-12', sprawdzenia: 12, zmiany: [] as ZmianaListy[] },
    /** Zapisane sprawdzenia, od najnowszego. */
    historia: [] as SprawdzenieZHistoriiWersji2[],
    /** Sesja po stronie serwera; `false` to na przykład 30 dni. */
    sesjaZyje: true,
    polaczenie: true,
    potwierdzone: new Set<string>(),
    /** Odpowiedź na wybraną trasę zamiast zwykłej. */
    zamiast: {} as Record<string, { status: number; tresc?: unknown } | Promise<{ status: number; tresc?: unknown }>>,
    /** Trasa, którą serwer wykona, ale odpowiedź zginie po drodze. */
    utracona: '',
    /** Zapis na listę oczekujących (W-24). */
    zapisany: false,
    /** Listy, których serwer odmawia, choć panel ma je jeszcze w pamięci. */
    pozaLicencja: new Set<string>(),
    /** Sprawdzenia, które zużyły demo. */
    uzyciaDemo: new Set<string>(),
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
  /** Jak na serwerze: znane id nie zużywa drugi raz. `false`: limit wykorzystany. */
  const uzyjDemo = (id: string): boolean => {
    const dostep = api.dostep.tresc as Uprawnienia;
    if (!dostep.demo || api.uzyciaDemo.has(id)) return true;
    const { wykorzystane, limit } = dostep.demo;
    if (wykorzystane >= limit) return false;
    api.uzyciaDemo.add(id);
    api.dostep.tresc = { ...dostep, demo: { wykorzystane: wykorzystane + 1, limit } };
    return true;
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
    if (trasa === 'GET /api/konto') {
      return { status: 200, tresc: { imie_nazwisko: 'Jan Testowy', email: EMAIL, dostep: api.dostep.tresc } };
    }
    if (trasa === 'POST /api/urzadzenia/kod') return { status: 200, tresc: { stan: 'kod_wyslany' } };
    if (trasa === 'POST /api/urzadzenia/potwierdz') {
      if (tresc.kod !== KOD) return { status: 400, tresc: { kod: 'bledny_kod' } };
      api.potwierdzone.add(urzadzenie);
      return { status: 204 };
    }
    if (!api.potwierdzone.has(urzadzenie)) return { status: 403, tresc: { kod: 'kod_wymagany' } };
    if (trasa.endsWith(' /api/zapisy/moje')) {
      if (trasa.startsWith('POST')) api.zapisany = true;
      return { status: 200, tresc: { zapisany: api.zapisany } };
    }
    if (trasa === 'GET /api/konto/panel' && api.dostep.status === 200) {
      const dostep = api.dostep.tresc as Uprawnienia;
      if (dostep.stan === 'czeka') return { status: 403, tresc: { kod: 'brak_dostepu' } };
      const nowe = new Set(api.historia.map((h) => h.grupa ?? h.id)).size;
      return { status: 200, tresc: { ...api.konto, sprawdzenia: api.konto.sprawdzenia + nowe, dostep } };
    }
    if (trasa === LISTY && api.dostep.status === 200) {
      if (naglowki.get('if-none-match') === `"${api.listy.znacznik}"`) return { status: 304 };
      return { status: 200, tresc: api.listy };
    }
    if (/ \/api\/(sprawdzenia|wzory)/.test(trasa) && api.dostep.status === 200) {
      const { stan } = api.dostep.tresc as Uprawnienia;
      if (stan === 'wygasla') return { status: 403, tresc: { kod: 'licencja_wygasla' } };
      if (trasa === 'GET /api/sprawdzenia/klucz') return { status: 200, tresc: { klucz: '0f'.repeat(32) } };
      if (trasa === HISTORIA) return { status: 200, tresc: api.historia };
      if (/^POST \/api\/sprawdzenia(\/start)?$/.test(trasa)) {
        if (api.pozaLicencja.has(tresc.lista!)) return { status: 403, tresc: { kod: 'lista_spoza_licencji' } };
        if (!uzyjDemo(tresc.grupa ?? tresc.id!)) return { status: 403, tresc: { kod: 'limit_demo' } };
      }
      if (trasa === 'POST /api/sprawdzenia/start') {
        return { status: 200, tresc: { demo: (api.dostep.tresc as Uprawnienia).demo ?? null } };
      }
      if (trasa === 'POST /api/sprawdzenia') {
        const nowe = { ...(tresc as unknown as NoweSprawdzenieWersji2), kiedy: '2026-12-27T10:00:00.000Z', decyzje: {} };
        if (!api.historia.some((h) => h.id === nowe.id)) api.historia.unshift(nowe);
        return { status: 200, tresc: { id: nowe.id, kiedy: nowe.kiedy } };
      }
      const [, id, przy] = /^PUT \/api\/sprawdzenia\/([^/]+)\/decyzje\/(.+)$/.exec(trasa) ?? [];
      if (przy) {
        const zapisane = api.historia.find((h) => h.id === id);
        if (!zapisane) return { status: 404, tresc: { kod: 'nie_znaleziono' } };
        const { decyzja, powod = null, skrot } = tresc as unknown as ZapisDecyzji;
        if (decyzja) zapisane.decyzje[przy] = { decyzja, powod };
        else delete zapisane.decyzje[przy];
        // Zmiana dokumentu dotyczy całej grupy (ADR-012).
        if (skrot) for (const h of api.historia) if (h === zapisane || (h.grupa && h.grupa === zapisane.grupa)) h.skrot = skrot;
        return { status: 200, tresc: { id, kiedy: zapisane.kiedy } };
      }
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
    if (api.utracona === trasa) throw new TypeError('odpowiedź zginęła');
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
/** Czeka na przycisk i na koniec czynności, która go blokuje, np. zapisu decyzji. */
export const gotowy = (name: string) =>
  waitFor(() => expect(screen.getByRole('button', { name }).getAttribute('aria-disabled')).not.toBe('true'));
export async function kliknijGotowy(name: string) {
  await gotowy(name);
  kliknij(name);
}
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
/** Przejście pod adres po #. Przeglądarka zgłasza zmianę adresu z opóźnieniem, więc czekamy na zdarzenie. */
export const idz = (adres: string) =>
  act(async () => {
    if (window.location.hash === adres) return;
    const zmiana = new Promise((ok) => window.addEventListener('hashchange', ok, { once: true }));
    window.location.hash = adres;
    await zmiana;
  });
export const START = 'Co chcesz zrobić z tym dokumentem?';
export const WYBOR = 'Jak sprawdzić ten dokument?';
export const WYNIK = 'Wynik sprawdzenia';
export const opcja = (nazwa: 'Ogólnie' | 'Szczegółowo') =>
  screen.getByRole<HTMLInputElement>('radio', { name: new RegExp(`^${nazwa}`) });
export const zaznaczone = (nazwa: 'Ogólnie' | 'Szczegółowo') => waitFor(() => expect(opcja(nazwa).checked).toBe(true));
/** Od ekranu startowego przez „Sprawdź dokument” do wyboru sposobu. */
export async function otworzWybor() {
  await naglowek(START);
  await idz(screen.getByRole('link', { name: 'Sprawdź dokument' }).getAttribute('href')!);
  await naglowek(WYBOR);
}
/** Sprawdzenie rozpoznanej umowy powierzenia, od ekranu startowego do wyniku. */
export async function sprawdzUmowe() {
  await otworzWybor();
  await zaznaczone('Szczegółowo');
  await kliknijGotowy('Sprawdź');
  await naglowek(WYNIK);
}
/** Rozwija wszystkie grupy na ekranie wyniku, więc widać każdy punkt. */
export function rozwin() {
  for (const nazwa of [/^Pozostałe zapisy: \d+$/, /^Pokaż wszystkie ?: /]) {
    for (const p of screen.queryAllByRole('button', { name: nazwa, expanded: false })) fireEvent.click(p);
  }
}

/** „Przejdź do treści” przenosi fokus do `main`, a adres i historia zostają, bo adres po # to trasa panelu. */
export async function przejdzDoTresci() {
  const przed = [window.location.href, window.history.length];
  const zmiana = vi.fn();
  window.addEventListener('hashchange', zmiana);
  const odnosnik = screen.getByRole('link', { name: 'Przejdź do treści' });
  odnosnik.focus();
  await act(async () => {
    fireEvent.click(odnosnik);
    // Przeglądarka zgłasza zmianę adresu z opóźnieniem.
    await new Promise((ok) => setTimeout(ok, 20));
  });
  window.removeEventListener('hashchange', zmiana);
  expect(document.activeElement).toBe(screen.getByRole('main'));
  expect([window.location.href, window.history.length]).toEqual(przed);
  expect(zmiana).not.toHaveBeenCalled();
}
/** Powrót do panelu po chwili pracy w dokumencie. */
export async function wrocDoPanelu(poMs = 60_000) {
  vi.setSystemTime(Date.now() + poMs);
  await act(async () => void window.dispatchEvent(new Event('focus')));
}
