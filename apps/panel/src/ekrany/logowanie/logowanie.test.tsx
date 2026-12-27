// @vitest-environment happy-dom
import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  alarm, EMAIL, HASLO, KOD, kliknij, naglowek, otworz, posprzataj, status, udawaneApi, wpisz, zaloguj, type UdawaneApi,
} from '../../testy.tsx';

let api: UdawaneApi;
beforeEach(() => {
  api = udawaneApi();
});
afterEach(posprzataj);

const START = 'Co sprawdzić w tym dokumencie?';
const LIMIT = 'Za dużo prób. Spróbuj ponownie za 15 minut.';
const POLACZENIE = 'Nie możemy połączyć się z Redactą. Sprawdź internet i spróbuj ponownie.';
const BLEDNY_KOD = 'Kod jest nieprawidłowy albo wygasł. Sprawdź go lub wyślij nowy.';

describe('logowanie', () => {
  it('W-03/K1: na nowym komputerze po haśle prosi o kod, a po kodzie pokazuje wybór listy', async () => {
    otworz();
    await zaloguj();
    await naglowek('Potwierdź e-mail');
    expect(screen.getByText(EMAIL)).toBeTruthy();
    expect(screen.queryByText('Umowa powierzenia')).toBeNull();
    expect(api.ile('POST /api/urzadzenia/kod')).toBe(1);
    wpisz('Kod z wiadomości', `${KOD.slice(0, 3)} ${KOD.slice(3)}`);
    kliknij('Potwierdź');
    await naglowek(START);
    expect(await screen.findByText('Umowa powierzenia')).toBeTruthy();
    expect(screen.getByText('Gmina Przykładowa')).toBeTruthy();
  });

  it('puste i niepoprawne pola nie idą na serwer, a fokus trafia na pierwsze błędne', async () => {
    otworz();
    await naglowek('Zaloguj się do Redacty');
    kliknij('Zaloguj się');
    await alarm('Wpisz poprawny e-mail i hasło.');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('E-mail służbowy')));
    for (const email of ['bez-malpy', `${'a'.repeat(250)}@example.com`]) {
      wpisz('E-mail służbowy', email);
      wpisz('Hasło', HASLO);
      kliknij('Zaloguj się');
      expect(screen.getByLabelText('E-mail służbowy').getAttribute('aria-invalid')).toBe('true');
    }
    wpisz('E-mail służbowy', EMAIL);
    wpisz('Hasło', 'a'.repeat(129));
    kliknij('Zaloguj się');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Hasło')));
    expect(api.zapytania).toEqual([]);
  });

  it('w trakcie pokazuje „Logujemy…”, a podwójne kliknięcie wysyła jedno zapytanie', async () => {
    let pusc: (odpowiedz: { status: number; tresc: unknown }) => void = () => {};
    api.zamiast['POST /api/sesja/zaloguj'] = new Promise((ok) => (pusc = ok));
    otworz();
    await zaloguj();
    const przycisk = await screen.findByRole('button', { name: 'Logujemy…' });
    expect(przycisk.getAttribute('aria-disabled')).toBe('true');
    przycisk.click();
    pusc({ status: 400, tresc: { kod: 'zle_dane' } });
    await alarm('E-mail lub hasło są nieprawidłowe.');
    expect(api.ile('POST /api/sesja/zaloguj')).toBe(1);
  });

  it.each([
    ['złe dane', { status: 400, tresc: { kod: 'zle_dane' } }, 'E-mail lub hasło są nieprawidłowe.'],
    ['za dużo prób', { status: 429, tresc: { kod: 'za_duzo_prob' } }, LIMIT],
    ['awaria', { status: 503, tresc: { kod: 'auth_niedostepne' } }, POLACZENIE],
    ['odpowiedź bez kodu', { status: 502 }, POLACZENIE],
  ])('%s: treść z karty, a wpisane dane zostają', async (_, odpowiedz, tekst) => {
    api.zamiast['POST /api/sesja/zaloguj'] = odpowiedz;
    otworz();
    await zaloguj();
    await alarm(tekst);
    expect((screen.getByLabelText('E-mail służbowy') as HTMLInputElement).value).toBe(EMAIL);
    expect((screen.getByLabelText('Hasło') as HTMLInputElement).value).toBe(HASLO);
  });

  it('brak internetu ma treść z karty', async () => {
    api.polaczenie = false;
    otworz();
    await zaloguj();
    await alarm(POLACZENIE);
  });

  it('niepotwierdzony adres: komunikat i odnośnik do logowania w serwisie (E-002)', async () => {
    api.zamiast['POST /api/sesja/zaloguj'] = { status: 403, tresc: { kod: 'adres_niepotwierdzony' } };
    otworz();
    await zaloguj();
    await alarm('Najpierw potwierdź e-mail w serwisie Redacta. Potwierdź e-mail');
    const odnosnik = screen.getByRole('link', { name: 'Potwierdź e-mail' });
    expect([odnosnik.getAttribute('href'), odnosnik.getAttribute('target')]).toEqual(['/logowanie', '_blank']);
  });

  it.each([
    ['Nie pamiętam hasła', '/haslo'],
    ['Załóż konto w serwisie', '/rejestracja'],
  ])('odnośnik „%s” otwiera serwis poza panelem', async (name, href) => {
    otworz();
    await naglowek('Zaloguj się do Redacty');
    const odnosnik = screen.getByRole('link', { name });
    expect([odnosnik.getAttribute('href'), odnosnik.getAttribute('target'), odnosnik.getAttribute('rel')]).toEqual([
      href, '_blank', 'noopener noreferrer',
    ]);
  });
});

describe('kod na nowym komputerze', () => {
  const doKodu = async () => {
    const panel = otworz();
    await zaloguj();
    await naglowek('Potwierdź e-mail');
    return panel;
  };
  const wyslijKod = (kod: string) => {
    wpisz('Kod z wiadomości', kod);
    kliknij('Potwierdź');
  };

  it('zły kod i za dużo prób mają treść z karty, a niepełny kod nie idzie na serwer', async () => {
    await doKodu();
    wyslijKod('123');
    await alarm(BLEDNY_KOD);
    expect(api.ile('POST /api/urzadzenia/potwierdz')).toBe(0);
    wyslijKod('000000');
    await waitFor(() => expect(api.ile('POST /api/urzadzenia/potwierdz')).toBe(1));
    await alarm(BLEDNY_KOD);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Kod z wiadomości')));
    api.zamiast['POST /api/urzadzenia/potwierdz'] = { status: 429, tresc: { kod: 'za_duzo_prob' } };
    wyslijKod('000000');
    await alarm(LIMIT);
  });

  it('„Wyślij nowy kod” potwierdza wysyłkę, a po limicie pokazuje „Za dużo prób”', async () => {
    await doKodu();
    kliknij('Wyślij nowy kod');
    await status('Wysłaliśmy nowy kod. Poprzedni już nie działa.');
    api.zamiast['POST /api/urzadzenia/kod'] = { status: 429, tresc: { kod: 'za_duzo_prob' } };
    kliknij('Wyślij nowy kod');
    await alarm(LIMIT);
  });

  it('gdy wiadomość nie wyszła, panel nie twierdzi, że ją wysłał', async () => {
    api.zamiast['POST /api/urzadzenia/kod'] = { status: 503, tresc: { kod: 'poczta_niedostepna' } };
    await doKodu();
    await alarm(POLACZENIE);
    expect(screen.queryByText(/Wysłaliśmy 6-cyfrowy kod/)).toBeNull();
    delete api.zamiast['POST /api/urzadzenia/kod'];
    kliknij('Wyślij nowy kod');
    await screen.findByText(/Wysłaliśmy 6-cyfrowy kod/);
  });

  it('zamknięcie panelu, żeby przeczytać wiadomość, nie unieważnia kodu', async () => {
    (await doKodu()).zamknij();
    otworz();
    await naglowek('Potwierdź e-mail');
    expect(api.ile('POST /api/urzadzenia/kod')).toBe(1);
    wyslijKod(KOD);
    await naglowek(START);
  });

  it('po „Wyloguj” wraca logowanie, a po kodzie kolejne logowanie na tym komputerze go nie wymaga', async () => {
    const panel = await doKodu();
    kliknij('Wyloguj');
    await zaloguj();
    await naglowek('Potwierdź e-mail');
    wyslijKod(KOD);
    await naglowek(START);
    panel.zamknij();
    api.sesjaZyje = false;
    otworz();
    await zaloguj();
    await naglowek(START);
  });
});
