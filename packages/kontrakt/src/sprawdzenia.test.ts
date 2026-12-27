import { expect, it } from 'vitest';
import { czyHistoria, czyKluczSkrotu, czyNoweSprawdzenie, czyWzorPunktu, czyZapisane, sciezkaWzoru } from './sprawdzenia.ts';

const nowe = {
  id: '00000000-0000-4000-8000-000000000001', lista: 'umowa_powierzenia', wersja: '1.0', zakres: 'dokument',
  skrot: 'a'.repeat(64), wyniki: { audyt: 'brak', naruszenia: 'jest' },
};

it('W-08/K3: zapis sprawdzenia nie przyjmuje żadnego pola poza statusami i identyfikatorami', () => {
  expect(czyNoweSprawdzenie(nowe)).toBe(true);
  for (const pole of ['tekst', 'cytat', 'nazwa_pliku', 'polozenia']) {
    expect(czyNoweSprawdzenie({ ...nowe, [pole]: 'x' }), pole).toBe(false);
  }
});

it.each([
  ['id', 'abc'], ['lista', 'Zdanie z umowy'], ['wersja', 'szkic'], ['zakres', 'strona'], ['skrot', 'tekst'],
  ['wyniki', {}], ['wyniki', { audyt: 'fragment umowy' }], ['wyniki', { 'Zdanie z umowy': 'jest' }], ['wyniki', []],
  ['wyniki', Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`p${i}`, 'jest']))],
])('odrzuca zły zapis w polu %s', (pole, wartosc) => {
  expect(czyNoweSprawdzenie({ ...nowe, [pole]: wartosc })).toBe(false);
});

it('odpowiedzi serwera mają sprawdzony kształt', () => {
  const kiedy = '2026-12-27T10:00:00.000Z';
  expect(czyHistoria([{ ...nowe, kiedy }])).toBe(true);
  expect(czyHistoria([{ ...nowe, kiedy, cytat: 'x' }])).toBe(false);
  expect(czyHistoria([nowe])).toBe(false);
  expect(czyZapisane({ id: nowe.id, kiedy })).toBe(true);
  expect(czyZapisane({ id: nowe.id })).toBe(false);
  expect(czyKluczSkrotu({ klucz: 'b'.repeat(64) })).toBe(true);
  expect(czyKluczSkrotu({ klucz: '' })).toBe(false);
  expect([{ wzor: null }, { wzor: 'Zapis' }, {}, null].map(czyWzorPunktu)).toEqual([true, true, false, false]);
});

it('adres wzoru ma tylko identyfikatory', () => {
  expect(sciezkaWzoru('audyt', 'umowa_powierzenia', '1.0')).toBe('/api/wzory/audyt?lista=umowa_powierzenia&wersja=1.0');
});
