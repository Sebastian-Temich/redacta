import { describe, expect, it } from 'vitest';
import ogolna from '../../silnik/dane/lista-ogolna-przykladowa.json';
import szczegolowa from '../../silnik/dane/lista-przykladowa.json';
import umowa from '../../silnik/dane/umowa-przykladowa-1-kompletna.json';
import { spelnioneSygnaly } from '../../silnik/src/index.ts';
import {
  bledyTresciListy, bledyUmowyTestowej, czyPaczkaList, czyPaczkaListWersji2, czyRegulyListy, czyRegulyListyWersji2,
  regulyListy, regulyListyWersji2, type TrescListy,
} from './index.ts';

const przeglad = ogolna as TrescListy;
const lista = szczegolowa as TrescListy;
const rozpoznanie = { tytul: ['umowa powierzenia'], tresc: ['fraza pierwsza', 'fraza drug*', 'fraza trzecia'] };
const zRozpoznaniem: TrescListy = { ...lista, rozpoznanie, zastepuje: ['przyklad-opiekun'] };
const frazy = (ile: number) => Array.from({ length: ile }, (_, i) => `fraza ${i}`);

describe('W-19: lista ogólna', () => {
  const zPunktem = (zmiana: object) => ({ ...przeglad, punkty: [{ ...przeglad.punkty[0], ...zmiana }] });
  const zSygnalem = (zmiana: object) => ({
    ...przeglad, sygnaly: { ...przeglad.sygnaly, dane: { minimum: 1, frazy: ['fraza'], ...zmiana } },
  });

  it('lista przykładowa jest zgodna ze schematem i oznaczona jako przykładowa', () => {
    expect(bledyTresciListy(ogolna, 'ogolna')).toEqual([]);
    expect(ogolna.nazwa).toMatch(/przykładowa/);
  });

  it.each([
    [{ rodzaj: undefined }, 'rodzaj', 'brak'],
    [{ rodzaj: 'uwaga' }, 'rodzaj', 'format'],
    [{ sygnal: undefined }, 'sygnal', 'brak'],
    [{ sygnal: 'nigdy' }, 'sygnal', 'format'],
    [{ waga: 'krytyczny' }, 'waga', 'format'],
    [{ waga: undefined }, 'waga', 'brak'],
  ])('punkt %j: błąd pola %s', (zmiana, pole, kod) => {
    expect(bledyTresciListy(zPunktem(zmiana), 'ogolna')).toEqual([{ pole: `punkty[0].${pole}`, kod }]);
  });

  it.each([
    [{ frazy: [] }, 'frazy', 'brak'],
    [{ frazy: undefined }, 'frazy', 'brak'],
    [{ frazy: frazy(51) }, 'frazy', 'dlugosc'],
    [{ frazy: ['fraza', 'f*'] }, 'frazy[1]', 'format'],
    [{ frazy: ['fraza a', ' Fraza  A '] }, 'frazy[1]', 'powtorzone'],
    [{ minimum: undefined }, 'minimum', 'brak'],
    [{ minimum: 0 }, 'minimum', 'format'],
    [{ minimum: 2 }, 'minimum', 'format'],
    [{ minimum: 1.5, frazy: frazy(2) }, 'minimum', 'format'],
    [{ minimum: '1' }, 'minimum', 'format'],
    [{ inne: 1 }, 'inne', 'nieznane'],
  ])('sygnał %j: błąd pola %s', (zmiana, pole, kod) => {
    expect(bledyTresciListy(zSygnalem(zmiana), 'ogolna')).toEqual([{ pole: `sygnaly.dane.${pole}`, kod }]);
  });

  it.each([
    ['twardy łącznik', 'e-mail', 'e\u2011mail'],
    ['półpauza', 'e-mail', 'e\u2013mail'],
    ['miękki dywiz', 'naruszenie', 'naru\u00ADszenie'],
    ['cudzysłowy', '"fraza"', '\u201Efraza\u201D'],
    ['rozłożone polskie litery', 'żądanie', 'z\u0307a\u0328danie'],
  ])('fraza, która dla silnika jest tą samą frazą, to powtórzenie: %s', (_, pierwsza, druga) => {
    const sygnaly = { ...przeglad.sygnaly!, dane: { minimum: 2, frazy: [pierwsza, druga] } };
    expect(spelnioneSygnaly([pierwsza, druga], sygnaly)).toEqual(['zawsze']);
    expect(bledyTresciListy({ ...przeglad, sygnaly }, 'ogolna')).toEqual([{ pole: 'sygnaly.dane.frazy[1]', kod: 'powtorzone' }]);
    const zTytulem = { ...lista, rozpoznanie: { tytul: [pierwsza, druga], tresc: [] } };
    expect(bledyTresciListy(zTytulem)).toEqual([{ pole: 'rozpoznanie.tytul[1]', kod: 'powtorzone' }]);
  });

  it('przyjmuje 50 fraz sygnału i liczbę równą liczbie fraz', () => {
    expect(bledyTresciListy(zSygnalem({ minimum: 50, frazy: frazy(50) }), 'ogolna')).toEqual([]);
  });

  it('wymaga każdego z trzech sygnałów i nie przyjmuje innych, także zapisanego „zawsze”', () => {
    const { dane, przetwarzanie } = przeglad.sygnaly!;
    expect(bledyTresciListy({ ...przeglad, sygnaly: { dane, przetwarzanie } }, 'ogolna')).toEqual([{ pole: 'sygnaly.ai', kod: 'brak' }]);
    expect(bledyTresciListy({ ...przeglad, sygnaly: undefined }, 'ogolna')).toEqual([{ pole: 'sygnaly', kod: 'brak' }]);
    const zawsze = { ...przeglad.sygnaly, zawsze: { minimum: 0, frazy: [] } };
    expect(bledyTresciListy({ ...przeglad, sygnaly: zawsze }, 'ogolna')).toEqual([{ pole: 'sygnaly.zawsze', kod: 'nieznane' }]);
  });

  it('pola listy szczegółowej są w ogólnej nieznane', () => {
    expect(bledyTresciListy({ ...przeglad, rozpoznanie, zastepuje: ['a'] }, 'ogolna')).toEqual([
      { pole: 'rozpoznanie', kod: 'nieznane' }, { pole: 'zastepuje', kod: 'nieznane' },
    ]);
  });
});

describe('W-19: lista szczegółowa', () => {
  it('bez nowych pól i z nimi jest poprawna; same frazy z tytułu wystarczą', () => {
    expect(bledyTresciListy(lista)).toEqual([]);
    expect(bledyTresciListy(zRozpoznaniem)).toEqual([]);
    expect(bledyTresciListy({ ...lista, rozpoznanie: { tytul: ['umowa'], tresc: [] } })).toEqual([]);
  });

  it('pola listy ogólnej są w szczegółowej nieznane', () => {
    const [punkt] = lista.punkty;
    const dane = { ...lista, sygnaly: przeglad.sygnaly, punkty: [{ ...punkt, rodzaj: 'informacja', sygnal: 'dane' }] };
    expect(bledyTresciListy(dane)).toEqual([
      { pole: 'sygnaly', kod: 'nieznane' },
      { pole: 'punkty[0].rodzaj', kod: 'nieznane' }, { pole: 'punkty[0].sygnal', kod: 'nieznane' },
    ]);
  });

  it.each([
    [{ tytul: [] }, 'tytul', 'brak'],
    [{ tytul: [], tresc: [] }, 'tytul', 'brak'],
    [{ tytul: frazy(51) }, 'tytul', 'dlugosc'],
    [{ tytul: ['umow* powierzenia'] }, 'tytul[0]', 'format'],
    [{ tytul: ['umowa', 'Umowa'] }, 'tytul[1]', 'powtorzone'],
    [{ tresc: undefined }, 'tresc', 'brak'],
    [{ tresc: frazy(2) }, 'tresc', 'dlugosc'],
    [{ tresc: frazy(51) }, 'tresc', 'dlugosc'],
    [{ tresc: ['fraza a', 'fraza b', 'fraza a'] }, 'tresc[2]', 'powtorzone'],
    [{ akapity: 10 }, 'akapity', 'nieznane'],
  ])('rozpoznanie %j: błąd pola %s', (zmiana, pole, kod) => {
    const dane = { ...lista, rozpoznanie: { ...rozpoznanie, ...zmiana } };
    expect(bledyTresciListy(dane)).toEqual([{ pole: `rozpoznanie.${pole}`, kod }]);
  });

  it.each([
    ['a', 'brak'], [['Zły id'], 'format'], [[7], 'format'], [['a', 'a'], 'powtorzone'],
    [Array.from({ length: 101 }, (_, i) => `p${i}`), 'dlugosc'],
  ])('zastąpione punkty %j: %s', (zastepuje, kod) => {
    expect(bledyTresciListy({ ...lista, zastepuje })).toEqual([{ pole: 'zastepuje', kod }]);
  });
});

describe('reguły w wersji 2', () => {
  const zPrzepisami = (t: TrescListy): TrescListy => ({
    ...t, punkty: t.punkty.map((p) => ({ ...p, przepisy: ['00000000-0000-4000-8000-0000000000c1'], wzor: 'Zmyślony wzór' })),
  });

  it.each([['ogolna', przeglad], ['szczegolowa', zRozpoznaniem]] as const)(
    '%s: bez warunków spełnienia, wzorów i przepisów (W-19/K5)',
    (rodzaj, tresc) => {
      const reguly = regulyListyWersji2(zPrzepisami(tresc), rodzaj);
      expect(czyRegulyListyWersji2(reguly)).toBe(true);
      const napis = JSON.stringify(reguly);
      for (const p of tresc.punkty) expect(napis).not.toContain(p.warunek);
      expect(napis).not.toMatch(/Zmyślony wzór|0000000000c1|"(warunek|wzor|przepisy)"/);
    },
  );

  it('ogólna ma sygnały oraz rodzaj i sygnał punktu', () => {
    const reguly = regulyListyWersji2(przeglad, 'ogolna');
    expect(reguly).toMatchObject({ rodzaj: 'ogolna', sygnaly: przeglad.sygnaly });
    expect(reguly.punkty[0]).toMatchObject({ rodzaj: 'informacja', sygnal: 'przetwarzanie' });
  });

  it('szczegółowa ma rozpoznanie i zastąpione punkty, a bez nich tylko rodzaj', () => {
    expect(regulyListyWersji2(zRozpoznaniem, 'szczegolowa')).toEqual({
      ...regulyListy(lista), rodzaj: 'szczegolowa', rozpoznanie, zastepuje: ['przyklad-opiekun'],
    });
    expect(regulyListyWersji2(lista, 'szczegolowa')).toEqual({ ...regulyListy(lista), rodzaj: 'szczegolowa' });
  });

  it('bez wersji zostaje dotychczasowy kształt, który przyjmuje starszy panel', () => {
    expect(regulyListy(zRozpoznaniem)).toEqual(regulyListy(lista));
    expect(czyRegulyListy(regulyListy(zRozpoznaniem))).toBe(true);
    expect(czyRegulyListy(regulyListyWersji2(lista, 'szczegolowa'))).toBe(false);
  });

  it('odrzuca reguły bez rodzaju, z polami drugiego rodzaju i pełną treść', () => {
    const reguly = regulyListyWersji2(przeglad, 'ogolna');
    for (const dane of [
      null, regulyListy(lista), { ...reguly, rodzaj: 'inna' }, { ...reguly, rodzaj: 'szczegolowa' },
      { ...reguly, zastepuje: [] }, { ...przeglad, rodzaj: 'ogolna' },
    ]) {
      expect(czyRegulyListyWersji2(dane)).toBe(false);
    }
  });

  it('paczka ma rodzaj przy każdej liście, także bez obowiązującej wersji', () => {
    const wpis = {
      id: 'przeglad', nazwa: 'Przegląd', rodzaj: 'ogolna', wersja: '1.0', od: {}, reguly: regulyListyWersji2(przeglad, 'ogolna'),
    };
    const paczka = (zmiana: object = {}) => ({ znacznik: 'abc', listy: [{ ...wpis, ...zmiana }] });
    expect(czyPaczkaListWersji2(paczka())).toBe(true);
    expect(czyPaczkaListWersji2(paczka({ wersja: null, reguly: null }))).toBe(true);
    for (const zmiana of [
      { rodzaj: undefined }, { rodzaj: 'inna' }, { rodzaj: 'szczegolowa' }, { reguly: null }, { reguly: przeglad },
      { reguly: regulyListy(lista) },
    ]) {
      expect(czyPaczkaListWersji2(paczka(zmiana)), JSON.stringify(Object.keys(zmiana))).toBe(false);
    }
    expect(czyPaczkaList(paczka())).toBe(false);
  });
});

describe('W-19: dokument testowy', () => {
  it.each(['pewna', 'mozliwa', 'brak', null, undefined])('przyjmuje oczekiwany rodzaj %j', (oczekiwany_rodzaj) => {
    expect(bledyUmowyTestowej({ ...umowa, oczekiwany_rodzaj })).toEqual([]);
  });

  it('z oczekiwanym rodzajem może nie mieć wyników punktów, a bez niego musi', () => {
    expect(bledyUmowyTestowej({ ...umowa, oczekiwane: {}, oczekiwany_rodzaj: 'brak' })).toEqual([]);
    expect(bledyUmowyTestowej({ ...umowa, oczekiwane: {}, oczekiwany_rodzaj: null })).toEqual([{ pole: 'oczekiwane', kod: 'brak' }]);
    expect(bledyUmowyTestowej({ ...umowa, oczekiwany_rodzaj: 'inna' })).toEqual([{ pole: 'oczekiwany_rodzaj', kod: 'format' }]);
  });

  it('listy ogólnej: wyniki to pokazany albo ukryty, bez oczekiwanego rodzaju', () => {
    const dokument = { ...umowa, oczekiwane: { a: 'pokazany', b: 'ukryty' } };
    expect(bledyUmowyTestowej(dokument, 'ogolna')).toEqual([]);
    expect(bledyUmowyTestowej({ ...dokument, oczekiwane: { a: 'jest' } }, 'ogolna')).toEqual([{ pole: 'oczekiwane.a', kod: 'format' }]);
    expect(bledyUmowyTestowej(dokument)).toEqual([
      { pole: 'oczekiwane.a', kod: 'format' }, { pole: 'oczekiwane.b', kod: 'format' },
    ]);
    expect(bledyUmowyTestowej({ ...dokument, oczekiwany_rodzaj: 'brak' }, 'ogolna')).toEqual([
      { pole: 'oczekiwany_rodzaj', kod: 'nieznane' },
    ]);
  });
});
