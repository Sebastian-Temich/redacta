import { regulyListyWersji2, type RegulaPunktu, type RegulyOgolnej, type TrescListy } from '@redacta/kontrakt';
import { describe, expect, it } from 'vitest';
import listaOgolna from '../../../../packages/silnik/dane/lista-ogolna-przykladowa.json';
import { podsumowanie, pozostale } from '../ekrany/wyniki/teksty.ts';
import { czytajPakiet, czytajZaznaczenie, type Odczyt } from '../odczyt/dokument.ts';
import { komentarze, naglowek, plikDocx, stopka, tabela, zdanie } from '../odczyt/plikTestowy.ts';
import type { ListaSzczegolowa, Sprawdzenie } from '../odczyt/sprawdzenie.ts';
import {
  bezKomentarzy, cytat, kotwicaPoZdaniu, policz, policzCzesc, porownaj, rozpoznaj, tekstDokumentu, tekstDoPrzejscia,
} from './wynik.ts';

const punkt = (id: string, ...frazy: string[]): RegulaPunktu => ({
  id, nazwa: id, pytanie: 'Czy jest zapis?', podstawa: 'przykład', waga: 'istotny', frazy,
});
const AUDYT = punkt('audyt', 'audyt*');
const czytaj = (tresc: string, inne = {}) => czytajPakiet(plikDocx(tresc, inne));

it('punkt znaleziony tylko w stopce albo komentarzu ma stan „jest” i nazwę części', () => {
  const o = czytaj(zdanie('Umowa'), { 'word/footer1.xml': stopka('Audyt raz w roku'), 'word/comments.xml': komentarze('audytor') });
  const [p] = policz([AUDYT, punkt('czas', 'okres')], o);
  expect(p).toMatchObject({ stan: 'jest', miejsca: [{ fragment: { czesc: 'stopka' } }, { fragment: { czesc: 'komentarz' } }] });
  expect(cytat(p!.miejsca[0]!)).toEqual({ przed: '', zapis: 'Audyt', po: ' raz w roku' });
  expect(policz([punkt('czas', 'okres')], o)[0]).toMatchObject({ stan: 'brak', miejsca: [] });
  for (const m of p!.miejsca) expect(tekstDoPrzejscia(o, m), 'Word szuka tylko w głównej treści').toBeUndefined();
});

it('cytat z długiego akapitu jest skrócony z obu stron', () => {
  const o = czytaj(zdanie(`${'a'.repeat(300)} audyt ${'b'.repeat(300)}`));
  const { przed, zapis, po } = cytat(policz([AUDYT], o)[0]!.miejsca[0]!);
  expect([przed.length, zapis, po.length]).toEqual([121, 'audyt', 121]);
  expect([przed[0], po.at(-1)]).toEqual(['…', '…']);
});

it('przejście: tekst do szukania rośnie, aż pierwsze wystąpienie w Wordzie jest właściwym miejscem', () => {
  const o = czytaj(zdanie('Prawo: audyt roczny.') + zdanie('Koszt: audyt zewnętrzny.') + tabela('audyt'));
  const teksty = policz([AUDYT], o)[0]!.miejsca.map((m) => tekstDoPrzejscia(o, m));
  expect(teksty[0]).toBe('audyt');
  expect(teksty[1]).toBe('Koszt: audyt zewnętrzny.');
  // Tego miejsca nie da się odróżnić od pierwszego, więc panel nie zaznaczy innego.
  expect(teksty[2]).toBeUndefined();
});

it('przejście nie szuka tekstu z tabulatorem ani dłuższego niż limit Worda', () => {
  const zZaznaczenia = czytajZaznaczenie('audyt');
  expect(tekstDoPrzejscia(zZaznaczenia, policz([AUDYT], zZaznaczenia)[0]!.miejsca[0]!)).toBeUndefined();
  const fragment = { tekst: 'prawo\tkontroli audyt\tx audyt', czesc: 'tresc', plik: '', akapit: 0 } as const;
  const o = { ...zZaznaczenia, fragmenty: [fragment] };
  expect(tekstDoPrzejscia(o, { fragment, start: 0, dlugosc: 14 })).toBeUndefined();
  expect(tekstDoPrzejscia(o, { fragment, start: 23, dlugosc: 5 })).toBe('x audyt');
  const dlugi = { ...fragment, tekst: 'a'.repeat(300) };
  expect(tekstDoPrzejscia({ ...o, fragmenty: [dlugi] }, { fragment: dlugi, start: 0, dlugosc: 256 })).toBeUndefined();
});

it('W-11/R6: zapis trafia zaraz za znalezione zdanie, a skróty go nie kończą', () => {
  const kotwica = (o: ReturnType<typeof czytaj>) => kotwicaPoZdaniu(o, policz([AUDYT], o)[0]!.miejsca);
  const w = (tresc: string) => kotwica(czytaj(tresc));
  expect(w(zdanie('Audyt według art. 28 ust. 3 lit. h. Inne zdanie.'))).toBe('Audyt według art. 28 ust. 3 lit. h.');
  expect(w(zdanie('Audyt bez kropki'))).toBe('Audyt bez kropki');
  // Powtórzone zdanie: kotwica rośnie, aż wskaże właściwe miejsce, a nie wcześniejsze.
  const powtorka = zdanie('Raz w roku odbywa się to na koszt strony wskazanej poniżej.');
  const dlugie = 'Audyt raz w roku odbywa się to na koszt strony wskazanej poniżej.';
  expect(w(powtorka + zdanie(dlugie))).toBe(dlugie);
  // Nie da się odróżnić pierwszego miejsca, więc liczy się następne.
  expect(w(zdanie('Zewnętrzny audyt') + zdanie('audyt') + zdanie('Audyt roczny.'))).toBe('Zewnętrzny audyt');
  expect(kotwica(czytaj(zdanie('Umowa'), { 'word/footer1.xml': stopka('Audyt raz w roku') }))).toBeUndefined();
  expect(w(zdanie(`Audyt ${'x'.repeat(400)}.`))!.length).toBeLessThanOrEqual(255);
});

it.each([
  'Audyt według RODO (Dz. Urz. UE L 119) raz w roku.',
  'Audyt według ustawy (Dz. U. Nr 5 poz. A) raz w roku.',
  'Audyt według RODO (Dz.Urz. UE) i ustawy (Dz.U. Nr 5) raz w roku.',
  'Audyt odbywa się przy pl. Wolności.',
  'Audyt robi strona, tj. Administrator.',
  'Audyt robi np. Administrator albo m.in. Inspektor.',
  'Audyt odbywa się przy ul. Długiej.',
  'Audyt robi dr Nowak, dr. Nowakowi pomaga ww. Inspektor.',
  'Audyt według art. IV ust. II pkt. III lit. A umowy.',
  'Audyt robi Urz. Miasta (tj. Administrator)!',
])('W-11/R6: wielka litera po skrócie nie kończy zdania: %s', (pierwsze) => {
  const o = czytaj(zdanie(`${pierwsze} Inne zdanie. Trzecie.`));
  // Kotwica to końcówka zdania, więc liczy się miejsce, w którym się kończy.
  const kotwica = kotwicaPoZdaniu(o, policz([AUDYT], o)[0]!.miejsca)!;
  expect(o.fragmenty[0]!.tekst.indexOf(kotwica) + kotwica.length).toBe(pierwsze.length);
});

it('W-11/R6: słowo zakończone jak skrót kończy zdanie, a skrót na końcu akapitu nie gubi miejsca', () => {
  const w = (tresc: string) => {
    const o = czytaj(zdanie(tresc));
    return kotwicaPoZdaniu(o, policz([AUDYT], o)[0]!.miejsca);
  };
  expect(w('Audyt robi zespół z biur. Inne zdanie.')).toBe('Audyt robi zespół z biur.');
  expect(w('Audyt opisuje konsul. Inne zdanie.')).toBe('Audyt opisuje konsul.');
  expect(w('Audyt według Dz. U.')).toBe('Audyt według Dz. U.');
  for (const adres of ['iod@firma.pl', 'www.firma.pl', 'biuro@moja-firma.com.pl']) {
    expect(w(`Audyt: ${adres}. Inne zdanie.`)).toBe(`Audyt: ${adres}.`);
  }
});

it('komentarz Redacty nie jest zmianą dokumentu, a taki sam wpisany w treści tak', () => {
  const przed = czytaj(zdanie('Umowa'));
  const wynik = policz([AUDYT], przed);
  const po = czytaj(zdanie('Umowa'), { 'word/comments.xml': komentarze('Uwaga o audycie') });
  expect(porownaj(wynik, przed, po)).toEqual(new Set());
  expect(porownaj(wynik, przed, bezKomentarzy(po, ['Uwaga o audycie']))).toBeUndefined();
  const wTresci = czytaj(zdanie('Umowa') + zdanie('Uwaga o audycie'));
  expect(porownaj(wynik, przed, bezKomentarzy(wTresci, ['Uwaga o audycie']))).toEqual(new Set());
});

it('zmiana tekstu wskazuje tylko punkty, których dotyczy', () => {
  const punkty = [AUDYT, punkt('czas', 'okres')];
  const przed = czytaj(zdanie('Audyt raz w roku') + zdanie('Okres: rok'));
  const wynik = policz(punkty, przed);
  expect(porownaj(wynik, przed, czytaj(zdanie('Audyt raz w roku') + zdanie('Okres: rok')))).toBeUndefined();
  expect(porownaj(wynik, przed, czytaj(zdanie('Audyt co pół roku') + zdanie('Okres: rok')))).toEqual(new Set(['audyt']));
  expect(porownaj(wynik, przed, czytaj(zdanie('Audyt raz w roku') + zdanie('Okres: rok') + zdanie('Nowe')))).toEqual(new Set());
});

it('właściwości pliku nie zmieniają skrótu dokumentu', () => {
  const o = czytaj(zdanie('Umowa'), { 'docProps/core.xml': '<a><dc:title>Tytuł</dc:title></a>' });
  expect(o.fragmenty).toHaveLength(2);
  expect(tekstDokumentu(o)).toEqual(['Umowa']);
});

const LISTA_POWIERZENIA = {
  id: 'umowa_powierzenia', nazwa: 'Umowa powierzenia', rodzaj: 'szczegolowa', wersja: '1.0', od: {},
  reguly: {
    rodzaj: 'szczegolowa', stan_prawny: '2026-01-01', punkty: [AUDYT], zastepuje: [],
    rozpoznanie: { tytul: ['umowa powierzenia', 'umowa o powierzenie'], tresc: ['podmiot przetwarzający', 'dalsze powierzenie'] },
  },
} as unknown as ListaSzczegolowa;

it.each<[string, Odczyt, 'pewna' | 'mozliwa' | 'brak']>([
  ['tytuł', czytaj(zdanie('UMOWA POWIERZENIA przetwarzania')), 'pewna'],
  ['tytuł z twardą spacją i miękkim łącznikiem', czytaj(zdanie('Umowa o\u00A0powie\u00ADrzenie danych')), 'pewna'],
  ['nagłówek strony', czytaj(zdanie('Treść'), { 'word/header1.xml': naglowek('Umowa powierzenia') }), 'pewna'],
  ['stopka', czytaj(zdanie('Zamówienie'), { 'word/footer1.xml': stopka('Umowa powierzenia') }), 'brak'],
  ['komentarz Redacty', czytaj(zdanie('Zamówienie'), { 'word/comments.xml': komentarze('Redacta: Umowa powierzenia.') }), 'brak'],
  ['inny dokument', czytaj(zdanie('Klauzula informacyjna o przetwarzaniu danych')), 'brak'],
])('W-18/R2: rozpoznanie po miejscu nazwy: %s', (_, odczyt, pewnosc) => {
  expect(rozpoznaj(odczyt, [LISTA_POWIERZENIA]).pewnosc).toBe(pewnosc);
});

describe('przegląd ogólny', () => {
  const { sygnaly, punkty } = regulyListyWersji2(listaOgolna as TrescListy, 'ogolna') as RegulyOgolnej;
  const przeglad = (odczyt: Odczyt, zastapione: string[] = []): Sprawdzenie => ({
    lista: { id: 'przeglad_ogolny', nazwa: 'Przegląd', wersja: '1.0', stan_prawny: '2026-01-01' },
    zakres: 'dokument', odczyt, sygnaly, punkty, zastapione,
  });

  it('W-18/K7: komentarz Redacty nie włącza sygnału, a taki sam komentarz człowieka tak', () => {
    const z = (tresc: string) => policzCzesc(przeglad(czytaj(zdanie('Zamówienie'), { 'word/comments.xml': komentarze(tresc) })));
    expect(z('Redacta: Numer koszulki. Karta zawodnika. Brudnopis.')).toEqual({ punkty: [], doZapisu: {} });
    expect(z('Numer koszulki').punkty).toMatchObject([
      { id: 'przyklad-koszulka', rodzaj: 'sygnal', miejsca: [{ fragment: { czesc: 'komentarz' } }] },
    ]);
  });

  it('W-18/K3: zastąpionego punktu nie ma na ekranie ani w zapisie, a znaleziona informacja jest tylko w zapisie', () => {
    const odczyt = czytaj(zdanie('Księga zawodników i spis drużyn. Trzymamy je do końca sezonu.'));
    const bez = policzCzesc(przeglad(odczyt));
    expect(bez.punkty.map((p) => p.id)).toEqual(['przyklad-opiekun']);
    expect(bez.doZapisu).toMatchObject({ 'przyklad-opiekun': 'brak', 'przyklad-czas': 'jest' });
    const z = policzCzesc(przeglad(odczyt, ['przyklad-opiekun']));
    expect(z.punkty).toEqual([]);
    expect(z.doZapisu).toEqual({ 'przyklad-czas': 'jest' });
  });
});

it('W-08: nagłówek dla braków, kompletu, niczego i zaznaczenia', () => {
  const p = (jest: number, brak: number) => {
    const wzor = { ...AUDYT, miejsca: [] };
    return [...Array<string>(jest).fill('jest'), ...Array<string>(brak).fill('brak')].map((stan) => ({ ...wzor, stan: stan as 'jest' }));
  };
  const przeczytaj = 'Przeczytaj je i sprawdź, czy ich treść wystarcza.';
  expect(podsumowanie(p(10, 2), 'dokument')).toEqual({ tytul: 'Brakuje 2 zapisów' });
  expect(podsumowanie(p(11, 1), 'zaznaczenie')).toEqual({ tytul: 'Brakuje 1 zapisu' });
  expect([pozostale('dokument'), pozostale('zaznaczenie')]).toEqual([
    'Są w umowie, sprawdź ich treść.', 'Są w zaznaczonym fragmencie, sprawdź ich treść.',
  ]);
  expect(podsumowanie(p(12, 0), 'dokument')).toEqual({ tytul: 'Wszystkie wymagane zapisy są w umowie.', tresc: przeczytaj });
  expect(podsumowanie(p(0, 12), 'dokument')).toEqual({
    tytul: 'Nie znaleźliśmy żadnego z wymaganych zapisów.',tresc: 'Sprawdź, czy wybrana lista pasuje do dokumentu.',
  });
});
