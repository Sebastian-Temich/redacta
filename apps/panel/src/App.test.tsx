import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { Powloka, sciezkaZAdresu } from './App.tsx';
import { ekrany } from './ekrany.tsx';

it('ekran dopisany do listy ma pozycję w nawigacji i otwiera się pod swoim adresem', () => {
  const lista: typeof ekrany = [
    ...ekrany,
    { sciezka: '/nowy', etykieta: 'Nowy ekran', Widok: () => <h1>Treść nowego ekranu</h1> },
  ];
  const html = renderToStaticMarkup(<Powloka ekrany={lista} sciezka="/nowy" />);
  expect(html).toContain('<a href="#/nowy" aria-current="page">Nowy ekran</a>');
  expect(html).toContain('Treść nowego ekranu');
});

it('przycisk z karty Worda wskazuje ekran przez ?ekran=, a adres po # ma pierwszeństwo', () => {
  expect(sciezkaZAdresu({ hash: '', search: '?ekran=proba&_host_Info=Word' })).toBe('/proba');
  expect(sciezkaZAdresu({ hash: '#/proba?_host_Info=Word', search: '' })).toBe('/proba');
  expect(sciezkaZAdresu({ hash: '#/', search: '?ekran=proba' })).toBe('/');
  expect(sciezkaZAdresu({ hash: '', search: '' })).toBe('/');
});

it('nieznany adres pokazuje ekran startowy', () => {
  const html = renderToStaticMarkup(<Powloka ekrany={ekrany} sciezka="/nie-ma" />);
  expect(html).toContain('Redacta w Wordzie');
});
