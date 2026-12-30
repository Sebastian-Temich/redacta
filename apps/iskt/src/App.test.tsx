// @vitest-environment happy-dom
import type { RolaIskt } from '@redacta/kontrakt';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { strony } from './strony.tsx';
import { ADMINISTRATOR, kliknij, otworz, posprzataj, wpisz } from './testy.tsx';

afterEach(posprzataj);

const menu = () =>
  within(screen.getByRole('navigation', { name: 'Główna' })).getAllByRole('link').map((a) => a.textContent);
const naglowek = (name: string) => screen.findByRole('heading', { level: 1, name });
const lista = { 'GET /api/admin/organizacje': () => ({ status: 200, tresc: [] }) };
const sesja = (zmiany: object) => ({ token: 't2', token_odnowienia: 'o2', wazny_przez: 3600, ...ADMINISTRATOR, ...zmiany });

it('strona dopisana do listy ma pozycję w menu i otwiera się pod swoim adresem', async () => {
  const nowa = { sciezka: '/nowa', etykieta: 'Nowa strona', Widok: () => <h1>Treść nowej strony</h1> };
  otworz('/nowa', {}, { lista: [...strony, nowa] });
  await naglowek('Treść nowej strony');
  expect(menu()).toEqual(['Start', 'Klienci', 'Oczekujące', 'Zapisy na start', 'Konta ISKT', 'Dziennik', 'Nowa strona']);
});

it('nieznany adres pokazuje komunikat i menu', async () => {
  otworz('/nie-ma', {});
  await naglowek('Nie ma takiej strony');
  expect(menu()).toContain('Start');
});

it('bez sesji jest logowanie, bez menu administratora i bez zapytań o dane', () => {
  const { wywolania } = otworz('/klienci', lista, { stan: null });
  expect(screen.getByRole('heading', { name: 'Zaloguj się' })).toBeTruthy();
  expect(menu()).toEqual(['Start']);
  expect(wywolania).toEqual([]);
});

it('hasło i kod prowadzą do strony spod adresu, a błędny kod ma komunikat przy polu', async () => {
  otworz('/klienci', {
    ...lista,
    'POST /api/sesja/zaloguj': () => ({ status: 200, tresc: sesja({ drugi_skladnik: false }) }),
    'POST /api/sesja/totp/potwierdz': ({ kod }: { kod: string }, naglowki) =>
      kod === '123456' && naglowki.get('authorization') === 'Bearer t2'
        ? { status: 200, tresc: sesja({}) }
        : { status: 400, tresc: { kod: 'bledny_kod' } },
  }, { stan: null });
  wpisz('E-mail', 'admin@iskt.example');
  wpisz('Hasło', 'przykladowe-haslo-1');
  kliknij('Zaloguj się');
  await screen.findByRole('heading', { name: 'Wpisz kod' });
  expect(menu()).toEqual(['Start']);
  wpisz('Kod z aplikacji', '000000');
  kliknij('Potwierdź');
  const blad = await screen.findByRole('alert');
  expect(blad.textContent).toContain('Kod jest nieprawidłowy albo wygasł.');
  const pole = screen.getByLabelText('Kod z aplikacji');
  expect(pole.getAttribute('aria-describedby')).toBe(blad.id);
  expect(document.activeElement).toBe(pole);
  wpisz('Kod z aplikacji', '123456');
  kliknij('Potwierdź');
  await naglowek('Klienci i licencje');
});

it('W-05/K5: administrator bez drugiego składnika widzi konfigurację kodu zamiast danych', async () => {
  const { wywolania } = otworz('/klienci', {
    ...lista,
    'POST /api/sesja/totp/rozpocznij': () => ({
      status: 200, tresc: { id: 'f1', qr: '<svg xmlns="http://www.w3.org/2000/svg"></svg>', sekret: 'KLUCZ234', uri: 'otpauth://x' },
    }),
  }, { stan: { ...ADMINISTRATOR, drugi_skladnik: false, totp: false } });
  await screen.findByRole('heading', { name: 'Włącz logowanie z kodem' });
  kliknij('Pokaż kod QR');
  await screen.findByText('KLUCZ234');
  expect(screen.getByAltText('Kod QR do aplikacji z kodami').getAttribute('src')).toMatch(/^data:image\/svg\+xml/);
  expect(wywolania.map((w) => w.trasa).filter((t) => t.includes('/admin'))).toEqual([]);
});

const REDAKCJA = ['Start', 'Przepisy', 'Listy', 'Dokumenty testowe'];
it.each<[RolaIskt[], string[]]>([[[], ['Start']], [['ekspert'], REDAKCJA], [['zatwierdzajacy'], REDAKCJA]])(
  'role %j: brak uprawnień do klientów, także pod bezpośrednim adresem',
  async (role, pozycje) => {
    const { wywolania } = otworz('/klienci', lista, { stan: { ...ADMINISTRATOR, role } });
    expect((await screen.findByRole('alert')).textContent).toBe('Nie masz uprawnień do tej części panelu.');
    expect(menu()).toEqual(pozycje);
    expect(wywolania.map((w) => w.trasa).filter((t) => t.includes('/admin'))).toEqual([]);
  },
);

it.each([
  [{ status: 400, tresc: { kod: 'zle_dane' } }, 'E-mail lub hasło są nieprawidłowe.'],
  [{ status: 429, tresc: { kod: 'za_duzo_prob' } }, 'Za dużo prób. Spróbuj ponownie za 15 minut.'],
  [
    { status: 500, tresc: { kod: 'blad_serwera' } },
    'Nie udało się połączyć z serwisem. Wpisane dane zostały. Spróbuj ponownie za chwilę.',
  ],
])('logowanie %j pokazuje komunikat i zostawia adres', async (odpowiedz, tekst) => {
  otworz('/', { 'POST /api/sesja/zaloguj': () => odpowiedz }, { stan: null });
  wpisz('E-mail', 'admin@iskt.example');
  kliknij('Zaloguj się');
  expect((await screen.findByRole('alert')).textContent).toBe(tekst);
  expect((screen.getByLabelText('E-mail') as HTMLInputElement).value).toBe('admin@iskt.example');
});

it('token po terminie odnawia się raz, a zapytanie jest ponawiane z nowym', async () => {
  const { wywolania } = otworz('/klienci', {
    'GET /api/admin/organizacje': (_t: never, n) =>
      n.get('authorization') === 'Bearer t2' ? { status: 200, tresc: [] } : { status: 401, tresc: { kod: 'brak_sesji' } },
    'POST /api/sesja/odnow': () => ({ status: 200, tresc: sesja({}) }),
  });
  await screen.findByText(/Nie ma jeszcze klientów/);
  expect(wywolania.filter((w) => w.trasa.endsWith('/odnow'))).toEqual([
    { trasa: 'POST /api/sesja/odnow', tresc: { token_odnowienia: 'o1' } },
  ]);
});

it('koniec sesji w trakcie pracy wraca do logowania', async () => {
  const brak = () => ({ status: 401, tresc: { kod: 'brak_sesji' } });
  otworz('/klienci', { 'GET /api/admin/organizacje': brak, 'POST /api/sesja/odnow': brak });
  await screen.findByText('Sesja wygasła. Zaloguj się ponownie.');
  expect(sessionStorage.length).toBe(0);
});

it('wylogowanie kończy sesję na serwerze, a przy awarii nie udaje sukcesu', async () => {
  let status = 503;
  const { zapisy } = otworz('/', { 'POST /api/sesja/wyloguj': () => ({ status, ...(status === 204 ? {} : { tresc: {} }) }) });
  await naglowek('Panel ISKT');
  kliknij('Wyloguj się');
  await screen.findByRole('alert');
  expect(sessionStorage.length).toBe(1);
  status = 204;
  kliknij('Wyloguj się');
  await screen.findByRole('heading', { name: 'Zaloguj się' });
  expect(zapisy()[0]!.tresc).toEqual({ token_odnowienia: 'o1' });
  await waitFor(() => expect(sessionStorage.length).toBe(0));
});
