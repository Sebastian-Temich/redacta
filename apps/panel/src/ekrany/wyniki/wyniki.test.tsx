// @vitest-environment happy-dom
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { czyNoweSprawdzenieWersji2, type NoweSprawdzenieWersji2 } from '@redacta/kontrakt';
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import umowaDwaBraki from '../../../../../packages/silnik/dane/umowa-przykladowa-2-dwa-braki.json';
import lista from '../../../../../packages/silnik/dane/lista-przykladowa.json';
import { plikDocx, stopka, wstawione, zdanie } from '../../odczyt/plikTestowy.ts';
import {
  alarm, EMAIL, idz, kliknij, naglowek, otworz, posprzataj, powierzenie, rozwin, sprawdzUmowe, START, status, udawaneApi,
  uprawnienia, WYNIK, wrocDoPanelu, zaloguj, zalogowany, type UdawaneApi,
} from '../../testy.tsx';

let api: UdawaneApi;
beforeEach(() => {
  api = udawaneApi();
  vi.useFakeTimers({ toFake: ['Date'] });
  zalogowany(api);
});
afterEach(posprzataj);

const DWA_BRAKI = 'Brakuje 2 zapisów';
const ZAPIS = 'POST /api/sprawdzenia';
const KLUCZ = 'GET /api/sprawdzenia/klucz';
const WZOR = 'GET /api/wzory/audyt?lista=umowa_powierzenia&wersja=1.0';
const WZOR_AUDYTU = lista.punkty.find((p) => p.id === 'audyt')!.wzor!;
const NIE_ZAPISANO = 'Nie udało się zapisać sprawdzenia. Spróbuj ponownie.';
const akapity = umowaDwaBraki.tekst.split('\n');
const umowa = (tresc = akapity, inne = {}) => plikDocx(tresc.map(zdanie).join(''), inne);

/** Wynik z rozwiniętymi grupami, więc każdy punkt jest na ekranie. */
async function sprawdz() {
  await sprawdzUmowe();
  rozwin();
}
async function otworzWynik(pakiet = umowa()) {
  const panel = otworz({ pakiet });
  await sprawdz();
  return panel;
}
const wiersze = () => screen.queryAllByRole('link', { name: /Brakuje zapisu|Zapis jest/ }).map((w) => w.textContent);
const otworzPunkt = async (nazwa: string) => {
  const odnosnik = screen.getByRole('link', { name: new RegExp(`^${nazwa}`) });
  await act(async () => void (window.location.hash = odnosnik.getAttribute('href')!));
  await naglowek(nazwa);
};
const zapisy = () => api.zapytania.filter((z) => z.trasa === ZAPIS).map((z) => z.tresc as NoweSprawdzenieWersji2);
const zapisano = (ile = 1) => waitFor(() => expect(api.odpowiedzi.filter((o) => o === `${ZAPIS} 200`)).toHaveLength(ile));

describe('wynik', () => {
  it('W-08/K1: umowa z 2 brakami pokazuje dokładnie te 2 braki, a reszta ma „Zapis jest, sprawdź treść”', async () => {
    otworz({ pakiet: umowa() });
    await sprawdzUmowe();
    const h1 = await naglowek(WYNIK);
    await waitFor(() => expect(document.activeElement).toBe(h1));
    await status(DWA_BRAKI);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Umowa powierzenia', 'Przegląd RODO i AI Act']);
    const braki = ['Termin zgłaszania naruszeń Brakuje zapisu, istotne', 'Prawo do audytu Brakuje zapisu, istotne'];
    expect(wiersze()).toEqual(braki);

    // Reszta jest pod odnośnikiem, najpierw 5 punktów (W-18 Z6).
    const reszta = screen.getByRole('button', { name: 'Pozostałe zapisy: 10' });
    expect(reszta.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText('Są w umowie, sprawdź ich treść.')).toBeTruthy();
    act(() => reszta.click());
    expect(reszta.getAttribute('aria-expanded')).toBe('true');
    expect(wiersze()).toHaveLength(7);
    const wszystkie = screen.getByRole('button', { name: /^Pokaż wszystkie ?: / });
    act(() => {
      wszystkie.focus();
      wszystkie.click();
    });
    expect(wszystkie.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(wszystkie);
    expect(wiersze()).toHaveLength(12);
    expect(wiersze().filter((w) => w!.endsWith('Zapis jest, sprawdź treść'))).toHaveLength(10);

    // Rozwinięte grupy zostają po powrocie z punktu.
    await otworzPunkt('Prawo do audytu');
    await idz('#/wyniki');
    await naglowek(WYNIK);
    expect(wiersze()).toHaveLength(12);
    act(() => screen.getByRole('button', { name: 'Pozostałe zapisy: 10' }).click());
    expect(wiersze()).toEqual(braki);
  });

  it('W-20/K4: stan każdego punktu jest napisany pod nazwą i w szczególe, także po decyzji', async () => {
    await otworzWynik();
    const stany = () => [...document.querySelectorAll('.punkty a')].map((a) => {
      const [nazwa, stan] = [a.querySelector('.nazwa')!.textContent, a.querySelector('.stan')!.textContent];
      expect(a.textContent).toBe(`${nazwa} ${stan}`);
      return stan;
    });
    const oczekiwane = lista.punkty.map((p) =>
      ['naruszenia', 'audyt'].includes(p.id) ? 'Brakuje zapisu, istotne' : 'Zapis jest, sprawdź treść');
    expect(stany().toSorted()).toEqual(oczekiwane.toSorted());
    await otworzPunkt('Prawo do audytu');
    expect(document.querySelector('.stan')!.textContent).toBe('Brakuje zapisu. Wynik istotny.');
    kliknij('Pomiń');
    await screen.findByText('Wynik pominięty. Zapiszemy to w raporcie.');
    await act(async () => void (window.location.hash = '#/wyniki'));
    await naglowek(WYNIK);
    expect(stany().filter((s) => s === 'Pominięto')).toHaveLength(1);
  });

  it('R4: stopka ma wersję listy, stan prawny i zastrzeżenie, a ostrzeżenie mówi, czego nie sprawdzono', async () => {
    await otworzWynik(plikDocx(akapity.map(zdanie).join('') + wstawione('Prawo do audytu')));
    expect(
      screen.getByText(
        'Lista „Umowa powierzenia”, wersja 1.0, stan prawny na 1 stycznia 2026. '
        + 'Lista „Przegląd przykładowy”, wersja 3.0, stan prawny na 1 stycznia 2026. Wynik nie zastępuje porady prawnej.',
      ),
    ).toBeTruthy();
    expect(screen.getByText(/^Nie sprawdziliśmy ich treści\./)).toBeTruthy();
  });

  it('po ponownym otwarciu panelu nie ma tekstu, więc adres wyniku i punktu wraca do wyboru listy', async () => {
    for (const adres of ['#/wyniki', '#/szczegol?punkt=audyt']) {
      window.location.hash = adres;
      const panel = otworz({ pakiet: umowa() });
      await naglowek(START);
      panel.zamknij();
    }
    await otworzWynik();
    await act(async () => void (window.location.hash = '#/szczegol?punkt=nie-ma'));
    await naglowek(WYNIK);
    expect(within(screen.getByRole('navigation')).queryByRole('link', { name: 'Wyniki' })).toBeNull();
  });

  it('zmiana tekstu po sprawdzeniu: punkt ma „tekst zmieniony”, a panel proponuje ponowne sprawdzenie', async () => {
    const { word } = await otworzWynik();
    word.pobierzPakiet = () => Promise.resolve(umowa());
    await wrocDoPanelu();
    expect(screen.queryByText(/Dokument zmienił się/)).toBeNull();
    word.pobierzPakiet = () => Promise.resolve(umowa([...akapity, 'Prawo kontroli raz w roku.']));
    await wrocDoPanelu();
    await screen.findByText(/^Dokument zmienił się po sprawdzeniu\. Sprawdź go ponownie\./);
    expect(wiersze().filter((w) => w!.includes('tekst zmieniony'))).toEqual(['Prawo do audytu Brakuje zapisu, istotne, tekst zmieniony']);
    expect(screen.getByRole('link', { name: 'Wróć do sprawdzania' }).getAttribute('href')).toBe('#/wybor');
  });
});

describe('punkt', () => {
  it('brakujący zapis ma podstawę, zalecenie i wzór z serwera, a na serwer idą same identyfikatory', async () => {
    await otworzWynik();
    await otworzPunkt('Prawo do audytu');
    expect(screen.getByText('Brakuje zapisu. Wynik istotny.')).toBeTruthy();
    expect(screen.getByText('Nie znaleźliśmy tego zapisu.')).toBeTruthy();
    expect(screen.getByText('Art. 28 ust. 3 lit. h RODO')).toBeTruthy();
    expect(screen.getByText('Przykładowe zalecenie: dopisz prawo do audytu.')).toBeTruthy();
    expect(await screen.findByText(WZOR_AUDYTU)).toBeTruthy();
    expect(screen.getByText('Wzór do sprawdzenia, nie gotowa porada prawna.')).toBeTruthy();
    expect(api.ile(WZOR)).toBe(1);
  });

  it('znaleziony zapis pokazuje cytat i miejsce, a przycisk zaznacza je w Wordzie', async () => {
    const { word } = await otworzWynik(umowa(akapity, { 'word/footer1.xml': stopka('Rodzaj danych: przykładowy') }));
    await otworzPunkt('Rodzaj danych i osoby');
    expect(screen.getByText('Treść dokumentu')).toBeTruthy();
    expect(screen.getByText('Stopka')).toBeTruthy();
    expect([...document.querySelectorAll('mark')].map((m) => m.textContent)).toEqual(['kategorie danych', 'Rodzaj danych']);
    expect(screen.getAllByRole('button', { name: /^Pokaż w dokumencie/ })).toHaveLength(1);
    kliknij('Pokaż w dokumencie: miejsce 1');
    await waitFor(() => expect(word.zaznaczenie).toBe('kategorie danych'));
    word.akapity = [];
    kliknij('Pokaż w dokumencie: miejsce 1');
    await alarm('Nie udało się przejść do tego miejsca. Mogło się zmienić po sprawdzeniu.');
    // Wzór jest też przy znalezionym zapisie, bo można go dopisać (W-11/R6).
    expect(screen.getByText('Proponowany zapis')).toBeTruthy();
    expect(new Set(word.wywolania)).toEqual(new Set(['pobierzPakiet', 'przejdzDo', 'tylkoDoOdczytu']));
  });

  it('wiele miejsc: najpierw 5, a reszta na życzenie', async () => {
    await otworzWynik(umowa([...akapity, ...Array.from({ length: 7 }, (_, i) => `Audyt numer ${i}`)]));
    await otworzPunkt('Prawo do audytu');
    expect(document.querySelectorAll('mark')).toHaveLength(5);
    kliknij('Pokaż wszystkie miejsca (7)');
    expect(document.querySelectorAll('mark')).toHaveLength(7);
  });

  it('błąd pobrania wzoru można ponowić, a wyłączony punkt i lista spoza licencji mają wyjaśnienie', async () => {
    await otworzWynik();
    api.zamiast[WZOR] = { status: 500, tresc: { kod: 'blad_serwera' } };
    await otworzPunkt('Prawo do audytu');
    await alarm('Nie udało się pobrać wzoru zapisu. Spróbuj ponownie.');
    delete api.zamiast[WZOR];
    kliknij('Spróbuj ponownie');
    await screen.findByText(WZOR_AUDYTU);

    for (const [status, kod, tresc] of [
      [409, 'punkt_wylaczony', 'Punkt chwilowo wyłączony.'],
      [403, 'lista_spoza_licencji', 'Ta lista nie jest dostępna w Twojej licencji.'],
      [403, 'licencja_wygasla', 'Wzory zapisów wrócą po odnowieniu licencji.'],
    ] as const) {
      await act(async () => void (window.location.hash = '#/wyniki'));
      await naglowek(WYNIK);
      api.zamiast[WZOR] = { status, tresc: { kod } };
      await otworzPunkt('Prawo do audytu');
      await screen.findByText(tresc);
      expect(screen.queryByText(WZOR_AUDYTU)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).toBeNull();
    }
  });

  it('W-08/K6, W-03/K5: wygasła licencja daje braki, podstawę i zalecenie, bez wzoru i bez zapytań o niego', async () => {
    api.dostep.tresc = uprawnienia('wygasla', { wazna_do: '2026-11-30' });
    otworz({ pakiet: umowa() });
    await naglowek('Licencja wygasła 30 listopada 2026');
    kliknij('Pokaż same braki');
    await sprawdz();
    await status(DWA_BRAKI);
    await otworzPunkt('Prawo do audytu');
    expect(screen.getByText('Art. 28 ust. 3 lit. h RODO')).toBeTruthy();
    expect(screen.getByText('Przykładowe zalecenie: dopisz prawo do audytu.')).toBeTruthy();
    expect(screen.getByText('Wzory zapisów wrócą po odnowieniu licencji.')).toBeTruthy();
    expect(screen.queryByText(WZOR_AUDYTU)).toBeNull();
    expect(api.zapytania.filter((z) => /wzory|sprawdzenia/.test(z.trasa))).toEqual([]);
  });

  it('W-04/K1: zaległa płatność ma pasek i wzór', async () => {
    api.dostep.tresc = uprawnienia('zalegla_platnosc', { pelny_dostep_do: '2027-01-10' });
    await otworzWynik();
    await otworzPunkt('Prawo do audytu');
    await screen.findByText(WZOR_AUDYTU);
    expect(screen.getByText('Minął termin płatności. Pełny dostęp działa do 10 stycznia 2027.')).toBeTruthy();
  });
});

describe('zapis statusów', () => {
  it('W-08/K3: wychodzą statusy i skrót, bez tekstu dokumentu', async () => {
    const TAJNE = 'Zdanie kontrolne umowy';
    await otworzWynik(umowa([...akapity, TAJNE], { 'docProps/core.xml': '<a><dc:title>Nazwa pliku kontrolna</dc:title></a>' }));
    await zapisano();
    const [z] = zapisy();
    expect(czyNoweSprawdzenieWersji2(z)).toBe(true);
    expect(z!.grupa).toMatch(/^[0-9a-f-]{36}$/);
    expect(z).toMatchObject({ lista: 'umowa_powierzenia', wersja: '1.0', zakres: 'dokument', wyniki: umowaDwaBraki.oczekiwane });
    await otworzPunkt('Prawo do audytu');
    await screen.findByText(WZOR_AUDYTU);
    const ruch = JSON.stringify(api.zapytania) + JSON.stringify(Object.entries(localStorage));
    for (const a of [TAJNE, 'Nazwa pliku kontrolna', ...akapity]) expect(ruch).not.toContain(a);
  });

  it('ten sam dokument ma ten sam skrót, a każde sprawdzenie własny identyfikator', async () => {
    await otworzWynik();
    await zapisano();
    await act(async () => void (window.location.hash = '#/'));
    await sprawdz();
    await zapisano(2);
    const [a, b] = zapisy();
    expect(a!.skrot).toBe(b!.skrot);
    expect(new Set([a!.id, a!.grupa, b!.id, b!.grupa]).size).toBe(4);
  });

  it('po zerwaniu połączenia zapis ponawia się sam, z tym samym identyfikatorem i treścią', async () => {
    api.zamiast[ZAPIS] = { status: 500, tresc: { kod: 'blad_serwera' } };
    await otworzWynik();
    await alarm(NIE_ZAPISANO);
    expect(wiersze()).toHaveLength(12);
    delete api.zamiast[ZAPIS];
    await act(async () => void window.dispatchEvent(new Event('online')));
    await zapisano();
    await waitFor(() => expect(screen.queryByText(NIE_ZAPISANO)).toBeNull());
    expect(zapisy()).toHaveLength(2);
    expect(zapisy()[0]).toEqual(zapisy()[1]);
    expect(api.ile(KLUCZ)).toBe(1);
  });

  it('podwójne „Spróbuj ponownie” w trakcie wysyłania wysyła raz', async () => {
    api.zamiast[ZAPIS] = { status: 503, tresc: { kod: 'auth_niedostepne' } };
    await otworzWynik();
    await alarm(NIE_ZAPISANO);
    let pusc: (o: { status: number; tresc?: unknown }) => void = () => {};
    api.zamiast[ZAPIS] = new Promise((ok) => (pusc = ok));
    kliknij('Spróbuj ponownie');
    act(() => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(zapisy()).toHaveLength(2));
    await act(async () => pusc({ status: 200, tresc: { id: zapisy()[0]!.id, kiedy: '2026-12-27T10:00:00.000Z' } }));
    await waitFor(() => expect(screen.queryByText(NIE_ZAPISANO)).toBeNull());
    expect(zapisy()).toHaveLength(2);
  });

  it('odrzucone dane nie zatrzymują następnego sprawdzenia', async () => {
    api.zamiast[ZAPIS] = { status: 422, tresc: { kod: 'niepoprawne_dane' } };
    await otworzWynik();
    await alarm(NIE_ZAPISANO);
    expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).toBeNull();
    delete api.zamiast[ZAPIS];
    await act(async () => void (window.location.hash = '#/'));
    await sprawdz();
    await zapisano();
    expect(zapisy()).toHaveLength(2);
  });

  it('po wylogowaniu w trakcie zapisu następna osoba nie dostaje cudzego sprawdzenia', async () => {
    let pusc: (o: { status: number; tresc?: unknown }) => void = () => {};
    api.zamiast[KLUCZ] = new Promise((ok) => (pusc = ok));
    await otworzWynik();
    api.sesjaZyje = false;
    await wrocDoPanelu();
    await zaloguj();
    await naglowek(START);
    await act(async () => pusc({ status: 200, tresc: { klucz: '0f'.repeat(32) } }));
    await act(async () => void window.dispatchEvent(new Event('online')));
    expect(zapisy()).toEqual([]);
  });
});

describe('zmiana osoby', () => {
  const wygasla = () => (api.dostep.tresc = uprawnienia('wygasla', { wazna_do: '2026-11-30' }));
  const WYGASLA = 'Licencja wygasła 30 listopada 2026';

  it('„Pokaż same braki” działa do wylogowania: po zalogowaniu ekran wygaśnięcia wraca', async () => {
    wygasla();
    otworz({ pakiet: umowa() });
    await naglowek(WYGASLA);
    kliknij('Pokaż same braki');
    await naglowek(START);
    api.sesjaZyje = false;
    await wrocDoPanelu();
    await zaloguj();
    await naglowek(WYGASLA);
  });

  it('po zmianie konta w drugim panelu nie ma wyboru ani wyniku poprzedniej osoby', async () => {
    wygasla();
    otworz({ pakiet: umowa() });
    await naglowek(WYGASLA);
    kliknij('Pokaż same braki');
    await sprawdz();
    const klucz = 'partycja-redacta-sesja';
    const sesja = localStorage.getItem(klucz)!;
    localStorage.setItem(klucz, sesja.replace(EMAIL, 'inna.osoba@gmina.example'));
    await act(async () => void window.dispatchEvent(new StorageEvent('storage', { key: klucz })));
    await naglowek(WYGASLA);
    kliknij('Pokaż same braki');
    await naglowek(START);
  });
});

it('W-08/K5: żaden wynik i żaden tekst panelu nie stwierdza zgodności z prawem', async () => {
  const ZAKAZANE = /zgodn\p{L}* z (praw|przepis|rodo|ustaw)|niezgodn|sprawdza\p{L}* zgodność|spełnia\p{L}* (wymog|wymag|rodo|praw)|umowa jest (poprawna|dobra|prawidłowa)/iu;
  expect('Dokument zgodny z prawem').toMatch(ZAKAZANE);
  /** Jedyny wyjątek: zdanie z karty W-18, które właśnie zaprzecza zgodności. Liczy się tylko w całości. */
  const bezZaprzeczenia = (t: string) => t.replaceAll('To nie znaczy, że dokument jest zgodny z przepisami.', '');
  expect(bezZaprzeczenia('Dokument jest zgodny z przepisami.')).toMatch(ZAKAZANE);
  const komplet = [...akapity, 'Incydent zgłaszamy od razu. Prawo kontroli raz w roku.'];
  const podsumowania: string[] = [];
  for (const tresc of [akapity, komplet, ['Umowa powierzenia przetwarzania danych']]) {
    const panel = await otworzWynik(umowa(tresc));
    const czesc = screen.getByRole('region', { name: 'Umowa powierzenia' });
    podsumowania.push(within(czesc).getAllByRole('status')[0]!.textContent!);
    expect(bezZaprzeczenia(document.body.textContent!)).not.toMatch(ZAKAZANE);
    await otworzPunkt('Prawo do audytu');
    expect(document.body.textContent).not.toMatch(ZAKAZANE);
    panel.zamknij();
    window.location.hash = '';
  }
  expect(podsumowania).toEqual([
    DWA_BRAKI, 'Wszystkie wymagane zapisy są w umowie.', 'Nie znaleźliśmy żadnego z wymaganych zapisów.',
  ]);

  const src = path.resolve(import.meta.dirname, '../..');
  const pliki = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((p) => /\.tsx?$/.test(p) && !/\.test\.|proba|plikTestowy/.test(p));
  expect(pliki.length).toBeGreaterThan(20);
  for (const p of pliki) expect(bezZaprzeczenia(readFileSync(path.join(src, p), 'utf8')), p).not.toMatch(ZAKAZANE);
  expect(powierzenie('1.0').reguly!.punkty.every((p) => !ZAKAZANE.test(`${p.nazwa} ${p.zalecenie}`))).toBe(true);
}, 20_000);
