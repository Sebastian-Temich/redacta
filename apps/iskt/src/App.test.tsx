import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router';
import { expect, it } from 'vitest';
import { App } from './App.tsx';
import { strony } from './strony.tsx';

const html = (adres: string, lista = strony) =>
  renderToStaticMarkup(
    <StaticRouter basename="/iskt" location={adres}>
      <App strony={lista} />
    </StaticRouter>,
  );

it('strona dopisana do listy ma pozycję w menu i otwiera się pod swoim adresem', () => {
  const wynik = html('/iskt/nowa', [
    ...strony,
    { sciezka: '/nowa', etykieta: 'Nowa strona', Widok: () => <h1>Treść nowej strony</h1> },
  ]);
  expect(wynik).toMatch(/<a [^>]*href="\/iskt\/nowa"[^>]*>Nowa strona<\/a>/);
  expect(wynik).toContain('Treść nowej strony');
});

it('nieznany adres pokazuje komunikat i menu', () => {
  const wynik = html('/iskt/nie-ma');
  expect(wynik).toContain('Nie ma takiej strony');
  expect(wynik).toContain('Start</a>');
});
