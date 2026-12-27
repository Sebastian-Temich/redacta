import { expect, it } from 'vitest';
import lista from '../../silnik/dane/lista-przykladowa.json';
import { czyPaczkaList, regulyListy, type TrescListy } from './index.ts';

const tresc = lista as TrescListy;
const zReguly = { id: 'umowa_powierzenia', nazwa: 'Umowa powierzenia', wersja: '1.0', reguly: regulyListy(tresc), od: { audyt: '2018-05-25' } };
const paczka = (zmiana: object = {}) => ({ znacznik: 'abc', listy: [{ ...zReguly, ...zmiana }] });

it('przyjmuje listę z regułami, listę bez obowiązującej wersji i pustą paczkę', () => {
  expect(czyPaczkaList(paczka())).toBe(true);
  expect(czyPaczkaList(paczka({ wersja: null, reguly: null, od: {} }))).toBe(true);
  expect(czyPaczkaList({ znacznik: 'abc', listy: [] })).toBe(true);
});

it.each([
  null, [], {}, { listy: [] }, { znacznik: 'abc', listy: [null] },
  paczka({ id: 1 }), paczka({ nazwa: null }), paczka({ wersja: 1 }), paczka({ wersja: null }), paczka({ reguly: null }),
  paczka({ od: null }), paczka({ od: { audyt: '1.01.2027' } }),
])('odrzuca niepoprawną paczkę %#', (dane) => {
  expect(czyPaczkaList(dane)).toBe(false);
});

it('W-06/K8: odrzuca paczkę z warunkami spełnienia albo wzorami zapisów', () => {
  expect(czyPaczkaList(paczka({ reguly: tresc }))).toBe(false);
});
