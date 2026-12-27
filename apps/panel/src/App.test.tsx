// @vitest-environment happy-dom
import { screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { sciezkaZAdresu } from './App.tsx';
import { ekrany, type Ekran } from './ekrany.tsx';
import { naglowek, otworz, posprzataj, udawaneApi, zalogowany } from './testy.tsx';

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

it('nieznany adres pokazuje ekran startowy', async () => {
  zalogowany(udawaneApi());
  window.location.hash = '#/nie-ma';
  otworz();
  await naglowek('Co sprawdzić w tym dokumencie?');
});
