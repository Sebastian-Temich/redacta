// @vitest-environment happy-dom
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { sciezkaZAdresu } from './App.tsx';
import { ekrany, type Ekran } from './ekrany.tsx';
import { idz, naglowek, otworz, posprzataj, przejdzDoTresci, udawaneApi, uprawnienia, zalogowany } from './testy.tsx';

afterEach(posprzataj);

const lista: [Ekran, ...Ekran[]] = [
  ...ekrany,
  { sciezka: '/nowy', etykieta: 'Nowy ekran', Widok: () => <h1>Treść nowego ekranu</h1> },
];

it('ekran dopisany do listy ma pozycję w nawigacji i otwiera się pod swoim adresem', async () => {
  zalogowany(udawaneApi());
  window.location.hash = '#/nowy';
  otworz({ ekrany: lista });
  await naglowek('Treść nowego ekranu');
  const pozycja = screen.getByRole('link', { name: 'Nowy ekran' });
  expect(pozycja.getAttribute('href')).toBe('#/nowy');
  expect(pozycja.getAttribute('aria-current')).toBe('page');
});

it('ekran dopisany do listy jest domyślnie za logowaniem', async () => {
  udawaneApi();
  window.location.hash = '#/nowy';
  otworz({ ekrany: lista });
  await naglowek('Zaloguj się do Redacty');
  expect(screen.queryByText('Treść nowego ekranu')).toBeNull();
});

it('przycisk z karty Worda wskazuje ekran przez ?ekran=, a adres po # ma pierwszeństwo', () => {
  expect(sciezkaZAdresu({ hash: '', search: '?ekran=proba&_host_Info=Word' })).toBe('/proba');
  expect(sciezkaZAdresu({ hash: '#/proba?_host_Info=Word', search: '' })).toBe('/proba');
  expect(sciezkaZAdresu({ hash: '#/', search: '?ekran=proba' })).toBe('/');
  expect(sciezkaZAdresu({ hash: '', search: '' })).toBe('/');
});

it('W-20/K1: logo prowadzi na start, a „Moje konto” jest w nagłówku także przed zalogowaniem', async () => {
  const api = udawaneApi();
  const panel = otworz();
  const naglowekPanelu = async (tytul: string) => {
    await naglowek(tytul);
    const menu = within(screen.getByRole('navigation', { name: 'Główna' }));
    expect(menu.getAllByRole('link').slice(0, 2).map((l) => l.getAttribute('href'))).toEqual(['#/', '#/konto']);
    const [logo, konto] = menu.getAllByRole('link');
    expect(logo!.querySelector('img')!.getAttribute('src')).toBe('/panel/ikona.svg');
    expect(logo!.textContent).toContain('Redacta');
    expect(konto!.textContent).toBe('Moje konto');
  };
  await naglowekPanelu('Zaloguj się do Redacty');
  panel.zamknij();
  zalogowany(api);
  otworz();
  await naglowekPanelu('Co sprawdzić w tym dokumencie?');
});

it('W-20/K1: kolejny ekran otwiera się od góry, z widocznym nagłówkiem panelu', async () => {
  zalogowany(udawaneApi());
  otworz();
  await naglowek('Co sprawdzić w tym dokumencie?');
  const przewin = vi.spyOn(window, 'scrollTo');
  for (const [adres, tytul] of [
    ['#/konto', 'Moje konto'], ['#/raport', 'Raport ze sprawdzenia'], ['#/proba', 'Próba możliwości Worda'],
    ['#/', 'Co sprawdzić w tym dokumencie?'],
  ] as const) {
    przewin.mockClear();
    await idz(adres);
    await naglowek(tytul);
    expect(przewin, adres).toHaveBeenCalledWith(0, 0);
  }
  przewin.mockRestore();
});

it('„Przejdź do treści” jest pierwszym odnośnikiem, przed nagłówkiem, i nie zmienia ekranu', async () => {
  const api = udawaneApi();
  const panel = otworz();
  await naglowek('Zaloguj się do Redacty');
  expect(screen.getAllByRole('link')[0]!.textContent).toBe('Przejdź do treści');
  await przejdzDoTresci();
  await naglowek('Zaloguj się do Redacty');
  panel.zamknij();

  zalogowany(api);
  otworz();
  await naglowek('Co sprawdzić w tym dokumencie?');
  await idz('#/konto');
  await naglowek('Moje konto');
  await przejdzDoTresci();
  await naglowek('Moje konto');
});

// Ekran próby (ekrany/proba) jest narzędziem technicznym i nie ma go w zwykłym buildzie.
const NIEGOTOWE =
  /anonimi[zm]|pseudonimi[zm]|(przywr[aóo]\p{L}*|odzysk\p{L}*) dan|klucz\p{L}* do przywr|(ocen|analiz|pytan)\p{L}* (przez |do )?AI(?!\p{L})|AI (ocen|sprawdz|analiz)/iu;

it('W-20/K3: żaden tekst panelu nie zapowiada anonimizacji, przywracania danych ani oceny AI', async () => {
  for (const t of ['Anonimizuj dokument', 'Przywróć dane', 'Klucze do przywracania danych', 'Ocena AI', 'Pytania do AI']) {
    expect(t).toMatch(NIEGOTOWE);
  }
  const pliki = readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' }).filter(
    (p) => /\.tsx?$/.test(p) && !/\.test\.|plikTestowy|^testy|^ekrany.proba/.test(p),
  );
  expect(pliki.length).toBeGreaterThan(20);
  for (const p of pliki) expect(readFileSync(path.join(import.meta.dirname, p), 'utf8'), p).not.toMatch(NIEGOTOWE);

  const api = udawaneApi();
  zalogowany(api);
  for (const [stan, tytul] of [
    ['aktywna', 'Co sprawdzić w tym dokumencie?'], ['czeka', 'Konto czeka na dostęp'],
    ['wygasla', 'Licencja wygasła 31 grudnia 2027'],
  ] as const) {
    api.dostep.tresc = uprawnienia(stan);
    const panel = otworz();
    await naglowek(tytul);
    expect(document.body.textContent).not.toMatch(NIEGOTOWE);
    panel.zamknij();
  }
});

it('nieznany adres pokazuje ekran startowy', async () => {
  zalogowany(udawaneApi());
  window.location.hash = '#/nie-ma';
  otworz();
  await naglowek('Co sprawdzić w tym dokumencie?');
});
