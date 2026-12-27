import { describe, expect, it } from 'vitest';
import lista from '../../silnik/dane/lista-przykladowa.json';
import umowa1 from '../../silnik/dane/umowa-przykladowa-1-kompletna.json';
import umowa2 from '../../silnik/dane/umowa-przykladowa-2-dwa-braki.json';
import umowa3 from '../../silnik/dane/umowa-przykladowa-3-same-braki.json';
import {
  bledyTresciListy, bledyUmowyTestowej, czyRegulyListy, regulyListy, sprawdzFraze, type TrescListy,
} from './index.ts';

const PRZEPIS = '00000000-0000-4000-8000-0000000000c1';
const wzorcowa = lista as TrescListy;
const zPunktem = (zmiana: object) => ({ ...wzorcowa, punkty: [{ ...wzorcowa.punkty[0], ...zmiana }] });

describe('dane przykładowe', () => {
  it('lista jest zgodna ze schematem i oznaczona jako przykładowa', () => {
    expect(bledyTresciListy(lista)).toEqual([]);
    expect(lista.nazwa).toMatch(/przykładowa/);
  });

  it.each([umowa1, umowa2, umowa3])('$nazwa: zgodna ze schematem, oznaczona, ze stanem każdego punktu', (umowa) => {
    expect(bledyUmowyTestowej(umowa)).toEqual([]);
    expect(umowa.nazwa).toMatch(/przykładowa/);
    expect(umowa.tekst).toMatch(/przykładow.*fikcyjn/i);
    expect(Object.keys(umowa.oczekiwane).sort()).toEqual(lista.punkty.map((p) => p.id).sort());
  });
});

describe('schemat listy', () => {
  it.each([
    [{ id: 'Zły id' }, 'id', 'format'],
    [{ nazwa: '' }, 'nazwa', 'brak'],
    [{ pytanie: 'Krótkie' }, 'pytanie', 'dlugosc'],
    [{ podstawa: ' ' }, 'podstawa', 'brak'],
    [{ waga: 'ważny' }, 'waga', 'brak'],
    [{ frazy: [] }, 'frazy', 'brak'],
    [{ frazy: Array.from({ length: 51 }, () => 'fraza') }, 'frazy', 'dlugosc'],
    [{ frazy: ['audyt', 'a*'] }, 'frazy[1]', 'format'],
    [{ frazy: ['audyt', 7] }, 'frazy[1]', 'brak'],
    [{ warunek: undefined }, 'warunek', 'brak'],
    [{ wzor: 'x'.repeat(4001) }, 'wzor', 'dlugosc'],
    [{ dodatkowe: 1 }, 'dodatkowe', 'nieznane'],
    [{ przepisy: [] }, 'przepisy', 'brak'],
    [{ przepisy: ['art. 28'] }, 'przepisy', 'format'],
    [{ przepisy: [PRZEPIS, PRZEPIS] }, 'przepisy', 'powtorzone'],
    [{ przepisy: Array.from({ length: 21 }, () => PRZEPIS) }, 'przepisy', 'dlugosc'],
  ])('punkt %j: błąd pola %s', (zmiana, pole, kod) => {
    expect(bledyTresciListy(zPunktem(zmiana))).toEqual([{ pole: `punkty[0].${pole}`, kod }]);
  });

  it.each([null, 'lista', [], 5])('%j nie jest listą', (dane) => {
    expect(bledyTresciListy(dane)).toEqual([{ pole: '', kod: 'brak' }]);
  });

  it('odrzuca powtórzony identyfikator, listę bez punktów i nieistniejącą datę', () => {
    const [punkt] = wzorcowa.punkty;
    expect(bledyTresciListy({ ...wzorcowa, punkty: [punkt, punkt] })).toEqual([
      { pole: 'punkty[1].id', kod: 'powtorzone' },
    ]);
    expect(bledyTresciListy({ ...wzorcowa, punkty: [] })).toEqual([{ pole: 'punkty', kod: 'brak' }]);
    expect(bledyTresciListy({ ...wzorcowa, punkty: [null] })).toEqual([{ pole: 'punkty[0]', kod: 'brak' }]);
    expect(bledyTresciListy({ ...wzorcowa, stan_prawny: '2026-02-30' })).toEqual([
      { pole: 'stan_prawny', kod: 'format' },
    ]);
  });

  it.each(['audyt', 'audyt*', 'naruszeni* ochrony dan*', 'art. 28 ust. 3', 'za\u0301b*', '§ 5 (a+)+$', '24'])(
    'przyjmuje frazę %j',
    (fraza) => expect(sprawdzFraze(fraza)).toBeUndefined(),
  );

  it.each([
    ['x', 'dlugosc'],
    ['x'.repeat(201), 'dlugosc'],
    ['   ', 'brak'],
    ['au*', 'format'],
    ['*audyt', 'format'],
    ['audyt*owy', 'format'],
    ['audyt**', 'format'],
    ['prawo * audytu', 'format'],
    ['...', 'format'],
  ])('odrzuca frazę %j (%s)', (fraza, kod) => expect(sprawdzFraze(fraza)).toBe(kod));
});

describe('reguły dla panelu Worda', () => {
  it('nie mają warunków spełnienia ani wzorów, a reszta punktu zostaje', () => {
    const reguly = regulyListy(wzorcowa);
    expect(czyRegulyListy(reguly)).toBe(true);
    const tresc = JSON.stringify(reguly);
    for (const { warunek, wzor, ...reszta } of wzorcowa.punkty) {
      expect(tresc).not.toContain(warunek);
      if (wzor) expect(tresc).not.toContain(wzor);
      expect(reguly.punkty).toContainEqual(reszta);
    }
  });

  it('identyfikatory przepisów są poprawne w treści, a nie wychodzą w regułach', () => {
    const tresc = zPunktem({ przepisy: [PRZEPIS] }) as TrescListy;
    expect(bledyTresciListy(tresc)).toEqual([]);
    expect(JSON.stringify(regulyListy(tresc))).not.toContain(PRZEPIS);
  });

  it('pełna treść listy nie przechodzi jako reguły', () => {
    expect(czyRegulyListy(wzorcowa)).toBe(false);
  });
});

describe('umowa testowa', () => {
  it.each([
    [{ fikcyjna: false }, 'fikcyjna', 'brak'],
    [{ tekst: 'x'.repeat(180_001) }, 'tekst', 'dlugosc'],
    [{ oczekiwane: {} }, 'oczekiwane', 'brak'],
    [{ oczekiwane: { audyt: 'niepełny' } }, 'oczekiwane.audyt', 'format'],
  ])('błąd %#: pole %s', (zmiana, pole, kod) => {
    expect(bledyUmowyTestowej({ ...umowa1, ...zmiana })).toEqual([{ pole, kod }]);
  });
});
