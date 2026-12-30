// @vitest-environment happy-dom
import type { OrganizacjaNaLiscie, StanLicencji } from '@redacta/kontrakt';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.tsx';
import { dzisWWarszawie } from '../komunikaty.ts';
import { kliknij, otworz, posprzataj, wpisz } from '../testy.tsx';
import { filtruj, koniecLicencji } from './filtr.ts';

afterEach(posprzataj);

const zaDni = (dni: number) =>
  new Date(Date.parse(dzisWWarszawie()) + dni * 86_400_000).toISOString().slice(0, 10);
const klient = (nazwa: string, stan: StanLicencji, wazna_do: string | null = null): OrganizacjaNaLiscie => ({
  id: nazwa, nazwa, typ: 'firma', jednostki: 1, stanowiska: 5, osoby: 2, stan, wazna_do, demo: null,
});
const KLIENCI = [
  klient('Gmina Łąka', 'aktywna', zaDni(200)), klient('Miasto Łąkowe', 'wygasla', zaDni(-60)), klient('Biuro Testowe', 'szkic'),
];
const lista = (tresc: OrganizacjaNaLiscie[]) => ({ 'GET /api/admin/organizacje': () => ({ status: 200, tresc }) });
const nazwy = () => screen.queryAllByRole('rowheader').map((k) => k.textContent);
const stan = () => screen.getByLabelText('Stan licencji') as HTMLSelectElement;
const szukaj = () => screen.getByLabelText('Szukaj klienta') as HTMLInputElement;

/** Panel z podglądem adresu, bo filtr ma w nim zostać. */
function otworzZAdresem(adres: string, klienci = KLIENCI) {
  sessionStorage.setItem('redacta.iskt.sesja', JSON.stringify({ token: 't1', token_odnowienia: 'o1' }));
  const odpowiedzi: Record<string, unknown> = {
    '/api/sesja': { role: ['administrator'], drugi_skladnik: true, totp: true }, '/api/admin/oczekujace': [],
  };
  vi.stubGlobal('fetch', async (sciezka: string) => Response.json(odpowiedzi[sciezka] ?? klienci));
  const router = createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: [adres] });
  render(<RouterProvider router={router} />);
  return { router, adres: () => Object.fromEntries(new URLSearchParams(router.state.location.search)) };
}

describe('W-21/K2: szukanie klienta', () => {
  it('filtr łączy część nazwy bez względu na wielkość liter i stan', () => {
    const wynik = (nazwa: string, s: StanLicencji | '') => filtruj(KLIENCI, { nazwa, typ: '', stan: s }).map((o) => o.nazwa);
    expect(wynik('', '')).toHaveLength(3);
    expect(wynik(' ŁĄK ', '')).toEqual(['Gmina Łąka', 'Miasto Łąkowe']);
    expect(wynik('łąk', 'wygasla')).toEqual(['Miasto Łąkowe']);
    expect(wynik('łąk', 'szkic')).toEqual([]);
  });

  it('tabela pokazuje tylko pasujących, a filtr trafia do adresu strony', async () => {
    const { adres } = otworzZAdresem('/klienci');
    await screen.findByLabelText('Szukaj klienta');
    wpisz('Szukaj klienta', 'ŁĄK');
    expect(nazwy()).toEqual(['Gmina Łąka', 'Miasto Łąkowe']);
    wpisz('Stan licencji', 'wygasla');
    expect(nazwy()).toEqual(['Miasto Łąkowe']);
    await vi.waitFor(() => expect(adres()).toEqual({ szukaj: 'ŁĄK', stan: 'wygasla' }));
    wpisz('Szukaj klienta', '');
    wpisz('Stan licencji', '');
    await vi.waitFor(() => expect(adres()).toEqual({}));
    expect(nazwy()).toHaveLength(3);
  });

  it('adres z filtrem otwiera zawężoną listę, a „Klienci” w menu pokazuje wszystkich', async () => {
    otworz('/klienci?szukaj=miasto&stan=wygasla', lista(KLIENCI));
    await screen.findByRole('link', { name: 'Miasto Łąkowe' });
    expect(nazwy()).toEqual(['Miasto Łąkowe']);
    expect([szukaj().value, stan().value]).toEqual(['miasto', 'wygasla']);
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Główna' })).getByRole('link', { name: 'Klienci' }));
    await vi.waitFor(() => expect(nazwy()).toHaveLength(3));
    expect([szukaj().value, stan().value]).toEqual(['', '']);
  });

  it('„Wstecz” po „Klienci” w menu przywraca filtr z adresu', async () => {
    const { adres, router } = otworzZAdresem('/klienci');
    await screen.findByLabelText('Szukaj klienta');
    wpisz('Szukaj klienta', 'miasto');
    wpisz('Stan licencji', 'wygasla');
    await vi.waitFor(() => expect(adres()).toEqual({ szukaj: 'miasto', stan: 'wygasla' }));
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Główna' })).getByRole('link', { name: 'Klienci' }));
    await vi.waitFor(() => expect(nazwy()).toHaveLength(3));
    expect(adres()).toEqual({});
    await act(() => router.navigate(-1));
    await vi.waitFor(() => expect(adres()).toEqual({ szukaj: 'miasto', stan: 'wygasla' }));
    expect([szukaj().value, stan().value]).toEqual(['miasto', 'wygasla']);
    expect(nazwy()).toEqual(['Miasto Łąkowe']);
  });

  it('nieznany stan w adresie nie ukrywa klientów', async () => {
    otworz('/klienci?stan=inny', lista(KLIENCI));
    await screen.findByRole('link', { name: 'Biuro Testowe' });
    expect(nazwy()).toHaveLength(3);
    expect(stan().value).toBe('');
  });

  it('brak pasujących ma treść z karty', async () => {
    otworz('/klienci?szukaj=nikt', lista(KLIENCI));
    await screen.findByText('Nie ma takiego klienta. Zmień nazwę albo stan licencji.');
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('W-23/K5: typ klienta', () => {
  const demo = (nazwa: string, wykorzystane: number): OrganizacjaNaLiscie => ({
    ...klient(nazwa, 'probna'), typ: 'osoba', stanowiska: 1, osoby: 1, demo: { wykorzystane, limit: 5 },
  });
  const TRZY_TYPY = [
    demo('Jan Testowy', 5), demo('Maria Przykładna', 2),
    { ...klient('Gmina Łąka', 'aktywna', zaDni(200)), typ: 'samorzad' as const }, klient('Biuro Testowe', 'szkic'),
  ];
  const typ = () => screen.getByLabelText('Typ klienta') as HTMLSelectElement;
  const wybor = () => [szukaj().value, typ().value, stan().value];

  it('„Osoba indywidualna” zostawia same osoby z licencją „1 stanowisko” i postępem demo', async () => {
    const { adres } = otworzZAdresem('/klienci', TRZY_TYPY);
    await screen.findByLabelText('Typ klienta');
    expect([...typ().options].map((o) => o.text)).toEqual(['Wszystkie', 'Samorząd', 'Firma', 'Osoba indywidualna']);
    expect(nazwy()).toHaveLength(4);
    wpisz('Typ klienta', 'osoba');
    const wiersze = screen.getAllByRole('row').slice(1).map((w) => [...(w as HTMLTableRowElement).cells].map((k) => k.textContent));
    expect(wiersze).toEqual([
      ['Jan Testowy', 'Osoba indywidualna', '1 stanowisko', '5 z 5 sprawdzeń', 'Demo', '1'],
      ['Maria Przykładna', 'Osoba indywidualna', '1 stanowisko', '2 z 5 sprawdzeń', 'Demo', '1'],
    ]);
    await vi.waitFor(() => expect(adres()).toEqual({ typ: 'osoba' }));
    wpisz('Typ klienta', 'samorzad');
    expect(nazwy()).toEqual(['Gmina Łąka']);
  });

  it('„Wstecz” i „Dalej” na tej samej stronie ustawiają typ, nazwę, stan i listę zgodnie z adresem', async () => {
    const { adres, router } = otworzZAdresem('/klienci?typ=osoba', TRZY_TYPY);
    await screen.findByRole('link', { name: 'Maria Przykładna' });
    expect(wybor()).toEqual(['', 'osoba', '']);
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Główna' })).getByRole('link', { name: 'Klienci' }));
    await vi.waitFor(() => expect(nazwy()).toHaveLength(4));
    // Filtr zmieniony już na drugim wpisie historii.
    wpisz('Typ klienta', 'firma');
    wpisz('Stan licencji', 'szkic');
    wpisz('Szukaj klienta', 'biuro');
    await vi.waitFor(() => expect(adres()).toEqual({ szukaj: 'biuro', typ: 'firma', stan: 'szkic' }));

    const przejdz = async (krok: number, filtr: string[], klienci: string[]) => {
      await act(() => router.navigate(krok));
      await vi.waitFor(() => expect(wybor()).toEqual(filtr));
      expect([adres().szukaj ?? '', adres().typ ?? '', adres().stan ?? '']).toEqual(filtr);
      expect(nazwy()).toEqual(klienci);
    };
    await przejdz(-1, ['', 'osoba', ''], ['Jan Testowy', 'Maria Przykładna']);
    await przejdz(1, ['biuro', 'firma', 'szkic'], ['Biuro Testowe']);
    await przejdz(-1, ['', 'osoba', ''], ['Jan Testowy', 'Maria Przykładna']);
  });

  it('nieznany typ w adresie nie ukrywa klientów', async () => {
    otworzZAdresem('/klienci?typ=inny', TRZY_TYPY);
    await screen.findByRole('link', { name: 'Maria Przykładna' });
    expect(nazwy()).toHaveLength(4);
    expect(typ().value).toBe('');
  });
});

describe('W-21/K4: koniec licencji', () => {
  const o = (dni: number, s: StanLicencji = 'aktywna') => ({ stan: s, wazna_do: zaDni(dni) });

  it.each([
    [0, 'Kończy się za 0 dni'], [1, 'Kończy się za 1 dzień'], [2, 'Kończy się za 2 dni'], [5, 'Kończy się za 5 dni'],
    [22, 'Kończy się za 22 dni'], [30, 'Kończy się za 30 dni'], [31, undefined],
  ])('za %i dni: %s', (dni, tekst) => {
    expect(koniecLicencji(o(dni))).toBe(tekst);
  });

  it('dni liczą się według daty w Polsce, także przy zmianie czasu', () => {
    // 23:30 UTC to w Warszawie już następny dzień.
    expect(koniecLicencji({ stan: 'aktywna', wazna_do: '2027-04-10' }, new Date('2027-03-19T23:30:00Z'))).toBe('Kończy się za 21 dni');
  });

  it.each<StanLicencji>(['szkic', 'zalegla_platnosc', 'wygasla', 'zablokowana'])('stan %s nie ma odliczania', (s) => {
    expect(koniecLicencji(o(5, s))).toBeUndefined();
  });

  it('lista pokazuje odliczanie w kolumnie „Stan”; próbna zostaje podpisana', async () => {
    otworz('/klienci', lista([
      klient('A', 'aktywna', zaDni(17)), klient('B', 'aktywna', zaDni(31)), klient('C', 'probna', zaDni(1)),
    ]));
    await screen.findByRole('link', { name: 'A' });
    const komorki = screen.getAllByRole('row').slice(1).map((w) => [...(w as HTMLTableRowElement).cells].slice(4).map((k) => k.textContent));
    expect(komorki).toEqual([['Kończy się za 17 dni', '2'], ['Aktywna', '2'], ['PróbnaKończy się za 1 dzień', '2']]);
  });
});

describe('W-21/K1: nagłówek i menu', () => {
  const pozycja = (name: string) => within(screen.getByRole('navigation', { name: 'Główna' })).getByRole('link', { name });

  it('bieżąca pozycja ma aria-current, także na stronie nowego klienta', async () => {
    otworz('/klienci', lista(KLIENCI));
    await screen.findByRole('link', { name: 'Biuro Testowe' });
    expect(pozycja('Klienci').getAttribute('aria-current')).toBe('page');
    expect(pozycja('Start').getAttribute('aria-current')).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Dodaj organizację' }));
    await screen.findByRole('heading', { level: 1, name: 'Nowa organizacja' });
    expect(pozycja('Klienci').getAttribute('aria-current')).toBe('page');
    fireEvent.click(screen.getByRole('link', { name: 'Anuluj' }));
    await screen.findByRole('heading', { level: 1, name: 'Klienci i licencje' });
  });

  it('„Przejdź do treści” przenosi fokus do treści i nie zmienia filtra w adresie', async () => {
    const { adres } = otworzZAdresem('/klienci?szukaj=gmina');
    await screen.findByRole('link', { name: 'Gmina Łąka' });
    fireEvent.click(screen.getByRole('link', { name: 'Przejdź do treści' }));
    expect(document.activeElement).toBe(screen.getByRole('main'));
    expect(adres()).toEqual({ szukaj: 'gmina' });
  });

  it('nowa strona zaczyna się od góry, a zmiana filtra nie przewija listy', async () => {
    const przewin = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const { adres } = otworzZAdresem('/klienci');
    await screen.findByLabelText('Szukaj klienta');
    przewin.mockClear();
    wpisz('Szukaj klienta', 'gmina');
    await vi.waitFor(() => expect(adres()).toEqual({ szukaj: 'gmina' }));
    expect(przewin).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('link', { name: 'Dodaj organizację' }));
    await screen.findByRole('heading', { level: 1, name: 'Nowa organizacja' });
    expect(przewin).toHaveBeenLastCalledWith(0, 0);
    przewin.mockRestore();
  });
});

describe('dziennik', () => {
  it('wybór organizacji zawęża wpisy i wraca do wszystkich', async () => {
    const wpisy = () => ({ status: 200, tresc: { wpisy: [], dalej: null } });
    const { wywolania } = otworz('/dziennik?przed=9', {
      ...lista(KLIENCI),
      'GET /api/admin/dziennik?przed=9': wpisy, 'GET /api/admin/dziennik?organizacja=Biuro+Testowe': wpisy, 'GET /api/admin/dziennik?': wpisy,
    });
    await screen.findByRole('option', { name: 'Biuro Testowe' });
    wpisz('Organizacja', 'Biuro Testowe');
    await vi.waitFor(() => expect(wywolania.at(-1)!.trasa).toBe('GET /api/admin/dziennik?organizacja=Biuro+Testowe'));
    wpisz('Organizacja', '');
    await vi.waitFor(() => expect(wywolania.at(-1)!.trasa).toBe('GET /api/admin/dziennik?'));
  });

  it('awaria listy klientów zostawia dziennik i wybraną organizację', async () => {
    otworz('/dziennik?organizacja=o1', {
      'GET /api/admin/dziennik?organizacja=o1': () => ({ status: 200, tresc: { wpisy: [], dalej: null } }),
    });
    await screen.findByText('Nie ma jeszcze wpisów.');
    expect((screen.getByLabelText('Organizacja') as HTMLSelectElement).value).toBe('o1');
  });
});

it('błąd wylogowania na liście klientów nie zabiera filtra', async () => {
  otworz('/klienci?szukaj=gmina', { ...lista(KLIENCI), 'POST /api/sesja/wyloguj': () => ({ status: 503, tresc: {} }) });
  await screen.findByRole('link', { name: 'Gmina Łąka' });
  kliknij('Wyloguj się');
  await screen.findByRole('alert');
  expect(nazwy()).toEqual(['Gmina Łąka']);
});
