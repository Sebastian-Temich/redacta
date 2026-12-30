import { expect, it } from 'vitest';
import {
  czyHistoria, czyHistoriaWersji2, czyKluczSkrotu, czyNoweSprawdzenie, czyNoweSprawdzenieWersji2, czyWzorPunktu, czyZapisane,
  czyZapisDecyzji, sciezkaDecyzji, sciezkaWzoru,
} from './sprawdzenia.ts';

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
  const zHistorii = { ...nowe, kiedy, decyzje: { audyt: { decyzja: 'pominieto', powod: 'nie_dotyczy' } } };
  expect(czyHistoria([zHistorii, { ...zHistorii, decyzje: {} }])).toBe(true);
  expect(czyHistoria([{ ...zHistorii, cytat: 'x' }])).toBe(false);
  expect(czyHistoria([nowe])).toBe(false);
  for (const decyzje of [
    undefined, { audyt: { decyzja: 'inna', powod: null } }, { audyt: { decyzja: 'komentarz', powod: 'wolny tekst' } },
    { audyt: { decyzja: 'komentarz', powod: null, tresc: 'x' } }, { 'spoza-wyniku': { decyzja: 'komentarz', powod: null } },
  ]) {
    expect(czyHistoria([{ ...zHistorii, decyzje }]), JSON.stringify(decyzje)).toBe(false);
  }
  expect(czyZapisane({ id: nowe.id, kiedy })).toBe(true);
  expect(czyZapisane({ id: nowe.id })).toBe(false);
  expect(czyKluczSkrotu({ klucz: 'b'.repeat(64) })).toBe(true);
  expect(czyKluczSkrotu({ klucz: '' })).toBe(false);
  expect([{ wzor: null }, { wzor: 'Zapis' }, {}, null].map(czyWzorPunktu)).toEqual([true, true, false, false]);
});

it('ADR-012: grupa jest opcjonalna w wersji 2, a w dotychczasowym zapisie i historii to nieznane pole', () => {
  const grupa = '00000000-0000-4000-8000-0000000000a1';
  expect([nowe, { ...nowe, grupa }].map(czyNoweSprawdzenieWersji2)).toEqual([true, true]);
  expect(czyNoweSprawdzenie({ ...nowe, grupa })).toBe(false);
  for (const zmiana of [{ grupa: 'abc' }, { grupa: null }, { grupa, tekst: 'x' }, { grupa, rozpoznanie: 'pewna' }]) {
    expect(czyNoweSprawdzenieWersji2({ ...nowe, ...zmiana }), JSON.stringify(zmiana)).toBe(false);
  }
  const zHistorii = { ...nowe, kiedy: '2026-12-27T10:00:00.000Z', decyzje: {} };
  expect(czyHistoriaWersji2([zHistorii, { ...zHistorii, grupa }, { ...zHistorii, grupa: null }])).toBe(true);
  expect(czyHistoria([{ ...zHistorii, grupa }])).toBe(false);
  for (const zmiana of [{ grupa: 'abc' }, { grupa, cytat: 'x' }, { cytat: 'x' }, { decyzje: undefined }]) {
    expect(czyHistoriaWersji2([{ ...zHistorii, ...zmiana }]), JSON.stringify(zmiana)).toBe(false);
  }
});

it('W-11: zapis decyzji ma tylko numer, decyzję, powód z listy i skrót', () => {
  for (const d of [
    { numer: 1, decyzja: 'wstawiono' }, { numer: 2, decyzja: null, skrot: 'b'.repeat(64) },
    { numer: 3, decyzja: 'pominieto', powod: 'uzgodnienie' }, { numer: 4, decyzja: 'pominieto' },
  ]) {
    expect(czyZapisDecyzji(d), JSON.stringify(d)).toBe(true);
  }
  for (const d of [
    null, {}, { numer: 0, decyzja: 'wstawiono' }, { numer: 1.5, decyzja: null }, { numer: 2 ** 31, decyzja: null }, { numer: 1 },
    { numer: 1, decyzja: 'zgoda' }, { numer: 1, decyzja: 'pominieto', powod: 'Zdanie z umowy' },
    { numer: 1, decyzja: 'komentarz', powod: 'uzgodnienie' }, { numer: 1, decyzja: null, skrot: 'tekst' },
    { numer: 1, decyzja: 'komentarz', tresc: 'Zdanie z umowy' },
  ]) {
    expect(czyZapisDecyzji(d), JSON.stringify(d)).toBe(false);
  }
  expect(sciezkaDecyzji(nowe.id, 'audyt')).toBe(`/api/sprawdzenia/${nowe.id}/decyzje/audyt`);
});

it('adres wzoru ma tylko identyfikatory', () => {
  expect(sciezkaWzoru('audyt', 'umowa_powierzenia', '1.0')).toBe('/api/wzory/audyt?lista=umowa_powierzenia&wersja=1.0');
});
