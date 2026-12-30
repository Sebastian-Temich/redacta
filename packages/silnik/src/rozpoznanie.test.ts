import { describe, expect, it } from 'vitest';
import {
  akapityZTekstu, rozpoznajRodzaj, spelnioneSygnaly, sprawdzDokument, sprawdzOgolnie, type ListaDoRozpoznania, type Punkt,
  type PunktOgolny,
} from './index.ts';
import przeglad from '../dane/lista-ogolna-przykladowa.json';
import lista from '../dane/lista-przykladowa.json';
import umowa1 from '../dane/umowa-przykladowa-1-kompletna.json';
import umowa3 from '../dane/umowa-przykladowa-3-same-braki.json';

const powierzenie: ListaDoRozpoznania = {
  id: 'powierzenie',
  rozpoznanie: {
    tytul: ['umowa powierzenia', 'umowa o powierzenie'],
    tresc: ['podmiot* przetwarzając*', 'administrator* danych', 'dalsz* powierzeni*', 'na polecenie'],
  },
};
const najem: ListaDoRozpoznania = { id: 'najem', rozpoznanie: { tytul: ['umowa najmu'], tresc: [] } };
const rodzaj = (akapity: string[], ...listy: ListaDoRozpoznania[]) =>
  rozpoznajRodzaj(akapity, listy.length > 0 ? listy : [powierzenie, najem]);
const pewna = { pewnosc: 'pewna', listy: ['powierzenie'] };
const mozliwa = { pewnosc: 'mozliwa', listy: ['powierzenie'] };
const brak = { pewnosc: 'brak', listy: [] };

describe('ADR-011: rozpoznanie rodzaju', () => {
  it.each([
    ['tytuł', ['Umowa powierzenia przetwarzania danych', 'Strony zawierają umowę.']],
    ['tytuł wielkimi literami po numerze', ['1. UMOWA POWIERZENIA']],
    ['tytuł po numerze rzymskim', ['II. Umowa powierzenia']],
    ['tytuł po znaku paragrafu i w cudzysłowie', ['§ 1 – „Umowa powierzenia”']],
    ['tytuł w tabeli, po komórkach z innym tekstem', ['Nr 5/2026', 'Fikcyjna Spółka', '\tUmowa powierzenia\t']],
    ['tytuł z łamaniem wiersza', ['UMOWA\u000BPOWIERZENIA\nnr 7']],
    ['tytuł z twardą spacją i podwójnym odstępem', ['Umowa \u00A0powierzenia']],
    ['tytuł w dziesiątym niepustym akapicie', [...Array<string>(9).fill('Wstęp'), '', ' ', 'Umowa powierzenia']],
    ['tytuł w akapicie, który ma 200 znaków', ['Umowa powierzenia '.padEnd(200, 'x')]],
  ])('%s: pewna', (_, akapity) => expect(rodzaj(akapity)).toEqual(pewna));

  it.each([
    ['aneks', ['Aneks nr 1 do umowy powierzenia', 'Zmiana umowa powierzenia nr 7']],
    ['wzmianka w treści', ['Umowa serwisowa', 'Integralną częścią jest umowa powierzenia.']],
    ['załącznik w środku pliku', ['Umowa serwisowa', ...Array<string>(10).fill('Zapis'), 'Umowa powierzenia']],
    ['tytuł w akapicie dłuższym niż 200 znaków', ['Umowa powierzenia '.padEnd(201, 'x')]],
    ['trzy różne frazy z treści', ['Administrator danych', 'Podmiot przetwarzający działa na polecenie.']],
  ])('%s: możliwa', (_, akapity) => expect(rodzaj(akapity)).toEqual(mozliwa));

  it.each([
    ['odmieniony tytuł w treści', ['Umowa serwisowa', 'Strony zawrą umowę powierzenia.']],
    ['sam aneks z odmienionym tytułem', ['Aneks do umowy powierzenia']],
    ['dwie różne frazy z treści, z których jedna się powtarza', ['Administrator danych, administratora danych', 'na polecenie']],
    ['część słowa', ['Umowa powierzeniaX', 'Przedumowa powierzenia']],
    ['pusty dokument', []],
    ['same puste akapity', ['', ' \u200B']],
  ])('%s: brak', (_, akapity) => expect(rodzaj(akapity)).toEqual(brak));

  it('aneks z frazami powierzenia w treści: możliwa, nie pewna', () => {
    expect(rodzaj(['Aneks do umowy powierzenia', 'Podmiot przetwarzający', 'Administrator danych', 'Dalsze powierzenie'])).toEqual(mozliwa);
  });

  it('powtórzona fraza listy liczy się raz', () => {
    const l = { id: 'l', rozpoznanie: { tytul: ['tytuł'], tresc: ['zapis', 'Zapis', 'zapis '] } };
    expect(rodzaj(['Zapis'], l)).toEqual(brak);
  });

  it('dwie listy z tym samym tytułem: możliwa z obiema', () => {
    expect(rodzaj(['Umowa powierzenia'], powierzenie, { ...powierzenie, id: 'druga' })).toEqual({
      pewnosc: 'mozliwa', listy: ['powierzenie', 'druga'],
    });
  });

  it('dwa różne tytuły: wygrywa wcześniejszy, bez względu na kolejność list', () => {
    const akapity = ['Umowa najmu', 'Umowa powierzenia'];
    expect(rodzaj(akapity, powierzenie, najem)).toEqual({ pewnosc: 'pewna', listy: ['najem'] });
    expect(rodzaj(akapity.toReversed(), powierzenie, najem)).toEqual(pewna);
  });

  it('brak list albo lista bez fraz rozpoznania: brak', () => {
    expect(rozpoznajRodzaj(['Umowa powierzenia'], [])).toEqual(brak);
    expect(rozpoznajRodzaj(['Umowa powierzenia'], [{ id: 'bez-fraz' }])).toEqual(brak);
  });
});

const sygnaly = przeglad.sygnaly;
const ogolna = { sygnaly, punkty: przeglad.punkty as PunktOgolny[] };

describe('ADR-011: sygnały', () => {
  it('liczą się różne frazy, a nie wystąpienia', () => {
    expect(spelnioneSygnaly(['Księga zawodników. Księgi zawodników.'], sygnaly)).toEqual(['zawsze']);
    expect(spelnioneSygnaly(['Księga zawodników', 'spis drużyny'], sygnaly)).toEqual(['zawsze', 'przetwarzanie']);
  });

  it('ta sama fraza zapisana dwa razy liczy się raz', () => {
    const dwie = { ...sygnaly, ai: { minimum: 2, frazy: ['robot', 'ROBOT '] } };
    expect(spelnioneSygnaly(['robot'], dwie)).toEqual(['zawsze']);
    const zLacznikiem = { ...sygnaly, ai: { minimum: 2, frazy: ['e-mail', 'e\u2011mail'] } };
    expect(spelnioneSygnaly(['e-mail i e\u2011mail'], zLacznikiem)).toEqual(['zawsze']);
  });

  it('pusty dokument spełnia tylko „zawsze”', () => {
    expect(spelnioneSygnaly([], sygnaly)).toEqual(['zawsze']);
  });
});

describe('ADR-011: punkty przeglądu ogólnego', () => {
  const id = (punkty: { id: string }[]) => punkty.map((p) => p.id);
  const wynik = (akapity: string[], zastepuje?: string[]) => {
    const w = sprawdzOgolnie(akapity, ogolna, zastepuje);
    return { sygnaly: w.sygnaly, dotyczace: id(w.dotyczace), pokazane: id(w.pokazane), doZapisu: id(w.doZapisu) };
  };

  it('dokument z samym sygnałem danych: jedna uwaga, bez punktów o przetwarzaniu i AI', () => {
    expect(wynik(['Numer koszulki: 7'])).toEqual({
      sygnaly: ['zawsze', 'dane'],
      dotyczace: ['przyklad-koszulka', 'przyklad-brudnopis'],
      pokazane: ['przyklad-koszulka'],
      doZapisu: ['przyklad-koszulka'],
    });
  });

  it('informacja: pokazana, gdy jej brak, a zapisana zawsze, gdy dotyczy dokumentu', () => {
    expect(wynik(['Księga zawodników i spis drużyn.', 'Opiekunem księgi jest Fikcyjny Klub.'])).toEqual({
      sygnaly: ['zawsze', 'przetwarzanie'],
      dotyczace: ['przyklad-opiekun', 'przyklad-czas', 'przyklad-brudnopis'],
      pokazane: ['przyklad-czas'],
      doZapisu: ['przyklad-opiekun', 'przyklad-czas'],
    });
  });

  it('zastąpione punkty znikają, a nieznany identyfikator nie ma skutku', () => {
    const akapity = ['Księga zawodników i spis drużyn.'];
    expect(wynik(akapity).pokazane).toEqual(['przyklad-opiekun', 'przyklad-czas']);
    expect(wynik(akapity, ['przyklad-opiekun', 'nie-ma'])).toMatchObject({
      dotyczace: ['przyklad-czas', 'przyklad-brudnopis'], pokazane: ['przyklad-czas'], doZapisu: ['przyklad-czas'],
    });
  });

  it('dokument, którego nic nie dotyczy: nie ma czego pokazać ani zapisać', () => {
    expect(wynik(['Zamówienie na papier.'])).toMatchObject({ pokazane: [], doZapisu: [] });
  });

  it('wynik punktu ma stan silnika, położenia i rodzaj', () => {
    expect(sprawdzOgolnie(['Numer koszulki: 7'], ogolna).pokazane).toEqual([
      {
        id: 'przyklad-koszulka', waga: 'istotny', stan: 'jest', rodzaj: 'sygnal',
        polozenia: [{ akapit: 0, start: 0, dlugosc: 14 }],
      },
    ]);
  });
});

describe('W-18/K11: czas', () => {
  it('180 000 znaków, dwie listy po 100 punktów, rozpoznanie i sygnały: do 2 sekund', () => {
    const wzor = `${umowa1.tekst}\n${umowa3.tekst}\n`;
    const tekst = wzor.repeat(Math.ceil(180_000 / wzor.length)).slice(0, 180_000);
    expect(tekst).toHaveLength(180_000);
    const akapity = akapityZTekstu(tekst);
    const sto = <P extends Punkt>(punkty: readonly P[]) =>
      Array.from({ length: 100 }, (_, i): P => ({ ...punkty[i % punkty.length]!, id: `p${i}` }));
    const szczegolowa = sto(lista.punkty as Punkt[]);
    // Punkty przeglądu mają frazy, które często występują, a sygnały są spełnione, więc silnik liczy wszystkie.
    const punkty = sto(szczegolowa).map((p, i): PunktOgolny => ({
      ...p, waga: 'istotny', rodzaj: i % 2 ? 'sygnal' : 'informacja', sygnal: (['zawsze', 'dane', 'przetwarzanie', 'ai'] as const)[i % 4]!,
    }));
    const frazy = Array.from({ length: 49 }, (_, i) => `nieobecna fraza ${i}`);
    const pelne = { minimum: 1, frazy: [...frazy, 'gmina*'] };
    const listy = Array.from({ length: 5 }, (_, i): ListaDoRozpoznania => ({
      id: `l${i}`, rozpoznanie: { tytul: frazy, tresc: frazy },
    }));

    const start = Date.now();
    const rozpoznany = rozpoznajRodzaj(akapity, [...listy, powierzenie]);
    const wynik = sprawdzDokument(akapity, szczegolowa);
    const ogolny = sprawdzOgolnie(akapity, { punkty, sygnaly: { dane: pelne, przetwarzanie: pelne, ai: pelne } });
    expect(Date.now() - start).toBeLessThan(2000);

    expect(rozpoznany).toEqual(pewna);
    expect(wynik).toHaveLength(100);
    expect(ogolny.dotyczace).toHaveLength(100);
  });
});
