/** Logika liczenia na małych zmyślonych przykładach; wyniki w asercjach policzono ręcznie. */
import { expect, test } from 'vitest';
import { rozbierz, wczytajDokument, wczytajZestaw } from './format.ts';
import { doNfc } from './nfc.ts';
import { najlepszeOkna, podzielNaOkna } from './okna.ts';
import { odrzucOczywisteBledy, polacz } from './laczenie.ts';
import { ocenDokument, ocenSpan, podsumuj, wilson } from './ocena.ts';
import { grupujOsoby, tenSamWyraz } from './osoby.ts';
import { spanyModelu, type SlowoModelu } from './spany-modelu.ts';
import { wykryjRegulami } from './reguly.ts';
import type { Span } from './typy.ts';
import { przypiszOsoby, wczytajUmowy } from './zrodla.ts';

const span = (tekst: string, fragment: string, typ: Span['typ'], od = 0): Span => {
  const start = tekst.indexOf(fragment, od);
  if (start < 0) throw new Error(`brak „${fragment}”`);
  return { start, end: start + fragment.length, typ };
};

// --- Format ---

test('oznaczenia znikają z tekstu, a pozycje wskazują tekst bez oznaczeń', () => {
  const d = rozbierz('Pan {{OSOBA|Jan Lis}}, NIP {{NIP_ZLY|123}}, {{NIE|art. 5}}.');
  expect(d.tekst).toBe('Pan Jan Lis, NIP 123, art. 5.');
  expect(d.zlote.map((z) => [z.start, z.end, z.typ, z.kategoria])).toEqual([
    [4, 11, 'OSOBA', 'OSOBA'],
    [17, 20, 'NIP_ZLY', 'NUMER'],
    [22, 28, 'NIE', 'NIE'],
  ]);
});

test('nieznany typ oznaczenia i niedomknięte oznaczenie przerywają pomiar', () => {
  expect(() => rozbierz('{{OSOBY|Jan}}')).toThrow(/OSOBY/);
  expect(() => rozbierz('Pan {{OSOBA|Jan')).toThrow(/oznaczenie/);
});

test('zestaw to jeden fragment na linię, umowa to jeden dokument bez linii komentarza', () => {
  expect(wczytajZestaw('# Dane przykładowe\nA {{OSOBA|B}}\n\nC\r\n').map((d) => d.tekst)).toEqual(['A B', 'C']);
  expect(wczytajDokument('# Dane przykładowe\nA {{OSOBA|B}}\n\nC').tekst).toBe('A B\n\nC');
});

// --- NFC ---

test('pozycje z tekstu po NFC wracają na tekst rozłożony', () => {
  // „Żak” z osobnym znakiem kropki (4 znaki) po NFC ma 3 znaki.
  const oryginal = 'x Z\u0307ak y';
  const { tekst, naOryginal } = doNfc(oryginal);
  expect(tekst).toBe('x \u017Bak y');
  expect(naOryginal({ start: 2, end: 5 })).toEqual({ start: 2, end: 6 });
  expect(oryginal.slice(2, 6)).toBe('Z\u0307ak');
  expect(naOryginal({ start: 6, end: 7 })).toEqual({ start: 7, end: 8 });
});

test('tekst już w NFC ma pozycje bez zmian, także z emoji', () => {
  const { tekst, naOryginal } = doNfc('a😀 Łoś');
  expect(tekst).toBe('a😀 Łoś');
  expect(naOryginal({ start: 4, end: 7 })).toEqual({ start: 4, end: 7 });
});

// --- Okna ---

test('długi tekst dzieli się na okna z zakładką i nie gubi żadnego słowa', () => {
  // 10 słów po 1 tokenie, okno 4, zakładka 2: 0–4, 2–6, 4–8, 6–10.
  expect(podzielNaOkna(Array(10).fill(1), 4, 2)).toEqual([
    { od: 0, do: 4 }, { od: 2, do: 6 }, { od: 4, do: 8 }, { od: 6, do: 10 },
  ]);
  expect(podzielNaOkna([1, 1], 4, 2)).toEqual([{ od: 0, do: 2 }]);
  expect(podzielNaOkna([], 4, 2)).toEqual([]);
});

test('okna liczą tokeny, nie słowa, a słowo dłuższe niż okno dostaje własne', () => {
  // Tokeny: 3+1=4 mieści się, kolejne 3 już nie; zakładka 1 cofa do słowa za 1 token.
  expect(podzielNaOkna([3, 1, 3, 1], 4, 1)).toEqual([{ od: 0, do: 2 }, { od: 1, do: 3 }, { od: 3, do: 4 }]);
  expect(podzielNaOkna([1, 9, 1], 4, 1)).toEqual([{ od: 0, do: 1 }, { od: 1, do: 2 }, { od: 2, do: 3 }]);
});

test('słowo z zakładki bierze wynik z okna, w którym jest dalej od krawędzi', () => {
  // Okna 0–6 i 2–8. Słowo 2: 3 od końca pierwszego, 0 od początku drugiego. Słowo 5 odwrotnie.
  const o = najlepszeOkna([{ od: 0, do: 6 }, { od: 2, do: 8 }], 8);
  expect(o).toEqual([0, 0, 0, 0, 1, 1, 1, 1]);
});

// --- Model: słowa na pozycje ---

const slowo = (start: number, end: number, p: Partial<SlowoModelu['p']>, poczatek = false): SlowoModelu => ({
  start, end, p, osobaMax: p.PER ?? 0, poczatek,
});

test('próg osoby wygrywa z większym prawdopodobieństwem „nic”', () => {
  const slowa = [slowo(0, 3, { PER: 0.3, O: 0.7 }, true), slowo(4, 7, { PER: 0.1, O: 0.9 })];
  expect(spanyModelu(slowa, { progOsoby: 0.2, numery: true })).toEqual([{ start: 0, end: 3, typ: 'OSOBA' }]);
  expect(spanyModelu(slowa, { progOsoby: 0.5, numery: true })).toEqual([]);
});

test('sąsiednie słowa jednej osoby to jedna pozycja, miejsca publiczne i daty zostają', () => {
  const slowa = [
    slowo(0, 3, { PER: 0.9 }, true), slowo(4, 9, { PER: 0.9 }),
    slowo(10, 14, { LOC_PUB: 0.9 }, true), slowo(15, 19, { DATE: 0.9 }, true),
    slowo(20, 24, { PER: 0.9 }, true), slowo(25, 29, { PER: 0.9 }, true),
  ];
  expect(spanyModelu(slowa, { progOsoby: 0.5, numery: true })).toEqual([
    { start: 0, end: 9, typ: 'OSOBA' }, { start: 20, end: 24, typ: 'OSOBA' }, { start: 25, end: 29, typ: 'OSOBA' },
  ]);
});

test('numery z modelu można wyłączyć', () => {
  const slowa = [slowo(0, 5, { ID: 0.9 }, true), slowo(6, 9, { ORG: 0.9 }, true)];
  expect(spanyModelu(slowa, { progOsoby: 0.5, numery: false })).toEqual([{ start: 6, end: 9, typ: 'FIRMA' }]);
});

// --- Łączenie ---

test('to samo miejsce z obu źródeł daje jedną pozycję o wspólnym zasięgu', () => {
  const a: Span[] = [{ start: 0, end: 8, typ: 'OSOBA' }, { start: 20, end: 30, typ: 'NUMER' }];
  const b: Span[] = [{ start: 4, end: 15, typ: 'OSOBA' }, { start: 40, end: 45, typ: 'FIRMA' }];
  expect(polacz(a, b)).toEqual([
    { start: 0, end: 15, typ: 'OSOBA' }, { start: 20, end: 30, typ: 'NUMER' }, { start: 40, end: 45, typ: 'FIRMA' },
  ]);
});

test('typ połączonej pozycji: numer z reguły, inaczej dłuższa; stykające się zostają osobno', () => {
  expect(polacz([{ start: 5, end: 9, typ: 'NUMER' }], [{ start: 0, end: 20, typ: 'ADRES' }])).toEqual([
    { start: 0, end: 20, typ: 'NUMER' },
  ]);
  expect(polacz([{ start: 0, end: 12, typ: 'OSOBA' }], [{ start: 0, end: 19, typ: 'FIRMA' }])).toEqual([
    { start: 0, end: 19, typ: 'FIRMA' },
  ]);
  expect(polacz([{ start: 0, end: 5, typ: 'OSOBA' }], [{ start: 5, end: 9, typ: 'FIRMA' }])).toHaveLength(2);
});

test('przy łączeniu odpada numer z ukośnikiem albo bez cyfr i osoba bez wielkiej litery', () => {
  const t = 'adw. Jan Lis, PESEL, VIII GC 452/25, tel. 22 458 19 03, a@b.pl, JAN';
  const s = (f: string, typ: Span['typ']) => span(t, f, typ);
  const zostaje = [s('Jan Lis', 'OSOBA'), s('22 458 19 03', 'NUMER'), s('a@b.pl', 'NUMER'), s('JAN', 'OSOBA')];
  // „452” i „GC” należą do sygnatury „452/25”, choć sam fragment nie ma ukośnika.
  const odpada = [s('adw.', 'OSOBA'), s('PESEL', 'NUMER'), s('VIII GC 452', 'NUMER'), s('25', 'NUMER')];
  expect(odrzucOczywisteBledy(t, [...zostaje, ...odpada])).toEqual(zostaje);
  expect(odrzucOczywisteBledy(t, [s('tel.', 'ADRES')])).toHaveLength(1);
});

// --- Zaliczanie ---

test('osoba jest ukryta tylko, gdy ukryte są imię i nazwisko; tytuł może zostać', () => {
  const t = 'adw. Jan Lis';
  const z = { ...span(t, t, 'OSOBA'), typ: 'OSOBA', kategoria: 'OSOBA' as const };
  expect(ocenSpan(t, z, [span(t, 'Jan Lis', 'OSOBA')])).toBe('ukryte');
  expect(ocenSpan(t, z, [span(t, 'Jan', 'OSOBA'), span(t, 'Lis', 'FIRMA')])).toBe('ukryte');
  expect(ocenSpan(t, z, [span(t, 'Jan', 'OSOBA')])).toBe('czesciowe');
  expect(ocenSpan(t, z, [span(t, 'Li', 'OSOBA')])).toBe('czesciowe');
  expect(ocenSpan(t, z, [span(t, 'adw', 'OSOBA')])).toBe('pominiete');
  expect(ocenSpan(t, z, [])).toBe('pominiete');
});

test('forma prawna może zostać, a człon nazwy firmy i cyfra numeru nie', () => {
  const f = 'Dąb Meble sp. z o.o.';
  const firma = { ...span(f, f, 'FIRMA'), typ: 'FIRMA', kategoria: 'FIRMA' as const };
  expect(ocenSpan(f, firma, [span(f, 'Dąb Meble', 'FIRMA')])).toBe('ukryte');
  expect(ocenSpan(f, firma, [span(f, 'Dąb', 'FIRMA')])).toBe('czesciowe');
  const n = 'PL 12 34';
  const numer = { ...span(n, n, 'NUMER'), typ: 'IBAN', kategoria: 'NUMER' as const };
  expect(ocenSpan(n, numer, [span(n, '12 34', 'NUMER')])).toBe('ukryte');
  expect(ocenSpan(n, numer, [span(n, '12 3', 'NUMER')])).toBe('czesciowe');
});

test('dokument: pominięte, osoby w dokumencie, fałszywe alarmy i zjedzone NIE', () => {
  const d = rozbierz('{{OSOBA|Jan Lis}} i {{OSOBA|Ewa Mak}}. {{OSOBA|Lisa}} zna {{NIE|Sąd}} i Las. Ur. {{DATA_UR|1 maja}}.');
  // Ukryte: „Jan Lis”, „Ewa”. Zostaje „Mak” (częściowe) i „Lisa” (pominięte). „Las” to fałszywy alarm.
  const wykryte = [
    span(d.tekst, 'Jan Lis', 'OSOBA'), span(d.tekst, 'Ewa', 'OSOBA'), span(d.tekst, 'Sąd', 'FIRMA'),
    span(d.tekst, 'Las', 'ADRES'), span(d.tekst, '1 maja', 'NUMER'),
  ];
  const w = podsumuj([ocenDokument(d, wykryte)]);
  expect(w.kategorie.OSOBA).toEqual({ razem: 3, pominiete: 1, czesciowe: 1 });
  // Dwie osoby: Jan Lis (zostało „Lisa”) i Ewa Mak (zostało „Mak”), więc obie pominięte.
  expect(w.osoby).toEqual({ razem: 2, pominiete: 2 });
  expect(w.nie).toEqual({ razem: 1, zjedzone: 1 });
  // „Las” wygląda jak sama miejscowość, a oznaczona data urodzenia ma swój wiersz.
  expect([w.falszywe, w.miejscowosci, w.datyIDzialki]).toEqual([0, 1, 1]);
});

test('ukryte miejsca bez oznaczenia: miejscowość, data urodzenia i działka osobno, reszta to fałszywy alarm', () => {
  const t = 'W Bielsku-Białej, ur. 1.02.1990 r., działka nr 12/3. Umowa z 5.06.2020 r., Zarząd, ul. Leśna 3.';
  const rodzaj = (f: string, typ: Span['typ']) => {
    const d = ocenDokument({ tekst: t, zlote: [] }, [span(t, f, typ)]);
    return d.nieoznaczone[0]!.rodzaj;
  };
  expect(rodzaj('Bielsku-Białej', 'ADRES')).toBe('miejscowosc');
  expect(rodzaj('1.02.1990', 'NUMER')).toBe('data-dzialka');
  expect(rodzaj('12/3', 'NUMER')).toBe('data-dzialka');
  expect(rodzaj('5.06.2020', 'NUMER')).toBe('falszywy');
  expect(rodzaj('Zarząd', 'FIRMA')).toBe('falszywy');
  expect(rodzaj('ul. Leśna 3', 'ADRES')).toBe('falszywy');
});

test('część nazwy miejscowości wzięta za osobę to nadal ukryta miejscowość (poprawka po pierwszym pomiarze)', () => {
  const t = 'Zawarta w Dębinie Dolnej, przez Wójta Gminy. Pan Lis w hali.';
  const rodzaj = (f: string, typ: Span['typ']) => ocenDokument({ tekst: t, zlote: [] }, [span(t, f, typ)]).nieoznaczone[0]!.rodzaj;
  expect(rodzaj('Dolnej', 'OSOBA')).toBe('miejscowosc');
  expect(rodzaj('Dębinie', 'OSOBA')).toBe('miejscowosc');
  expect(rodzaj('Wójta', 'OSOBA')).toBe('falszywy');
  expect(rodzaj('Gminy', 'OSOBA')).toBe('falszywy');
  expect(rodzaj('Pan', 'OSOBA')).toBe('falszywy');
});

test('adres, z którego została tylko miejscowość, liczy się osobno od adresu z ulicą albo numerem', () => {
  const d = rozbierz('{{ADRES|ul. Leśna 3, 00-950 Nowy Dwór}}');
  const zostaloMiasto = (...f: string[]) =>
    podsumuj([ocenDokument(d, f.map((x) => span(d.tekst, x, 'ADRES')))]).samaMiejscowosc;
  expect(zostaloMiasto('ul. Leśna 3', '00-950')).toBe(1);
  expect(zostaloMiasto('ul. Leśna 3')).toBe(0);
  expect(zostaloMiasto('3, 00-950')).toBe(0);
  expect(zostaloMiasto(d.tekst)).toBe(0);
});

test('pozostawiony człon wielowyrazowej ulicy to nie sama miejscowość', () => {
  const zostaloMiasto = (adres: string, ...f: string[]) => {
    const d = rozbierz(`{{ADRES|${adres}}}`);
    return podsumuj([ocenDokument(d, f.map((x) => span(d.tekst, x, 'ADRES')))]).samaMiejscowosc;
  };
  const plac = 'pl. Trzech Krzyży 10/14 lok. 22, 00-499 Warszawa';
  expect(zostaloMiasto(plac, 'pl. Trzech', '10/14', '22', '00-499')).toBe(0);
  expect(zostaloMiasto(plac, 'pl. Trzech Krzyży 10/14', '22', '00-499')).toBe(1);
  expect(zostaloMiasto('ul. gen. J. Bema 3, Dębno', 'ul. gen. J.', '3')).toBe(0);
  expect(zostaloMiasto('ul. gen. J. Bema 3, Dębno', 'Bema 3')).toBe(0);
  expect(zostaloMiasto('ul. gen. J. Bema 3, Dębno', 'J. Bema 3')).toBe(1);
  expect(zostaloMiasto('ul. 8 Marca 30, Dębno', '8', '30')).toBe(0);
  expect(zostaloMiasto('Rynek Mały 5, Dębno', 'Rynek', '5')).toBe(0);
  // Miejscowość po przyimku i przed ulicą nie jest częścią nazwy ulicy.
  expect(zostaloMiasto('ul. Leśna w Nowym Dworze', 'ul. Leśna')).toBe(1);
  expect(zostaloMiasto('Dębno, ul. Leśna 3', 'ul. Leśna 3')).toBe(1);
});

test('tekst ukryty poza oznaczeniem to fałszywy alarm, także gdy pozycja obejmuje oznaczenie', () => {
  const alarmy = (zrodlo: string, ...f: string[]) => {
    const d = rozbierz(zrodlo);
    const w = podsumuj([ocenDokument(d, f.map((x) => span(d.tekst, x, 'OSOBA')))]);
    return [w.falszywe, w.miejscowosci, w.datyIDzialki];
  };
  const zdanie = 'Kupujący {{OSOBA|Jan Lis}} zobowiązuje się zapłacić.';
  expect(alarmy(zdanie, 'Jan Lis zobowiązuje się zapłacić')).toEqual([1, 0, 0]);
  // Po jednym alarmie na każdy ciągły fragment poza oznaczeniem.
  expect(alarmy(zdanie, 'Kupujący Jan Lis zobowiązuje się zapłacić')).toEqual([2, 0, 0]);
  expect(alarmy(zdanie, 'Jan Lis')).toEqual([0, 0, 0]);
  // Sama interpunkcja i odstępy między oznaczeniami nie są alarmem.
  expect(alarmy('{{OSOBA|Jan Lis}}, {{OSOBA|Ewa Mak}}.', 'Jan Lis, Ewa Mak.')).toEqual([0, 0, 0]);
  expect(alarmy('{{NIE|Sąd}} orzekł', 'Sąd orzekł')).toEqual([1, 0, 0]);
  expect(alarmy('{{FIRMA|Bank Rolny}} w Nowym Dworze', 'Bank Rolny w Nowym Dworze')).toEqual([0, 1, 0]);
  // Wyjątki 2 i 3 obejmują tylko samą miejscowość, datę i działkę, a nie resztę zdania.
  expect(alarmy('{{OSOBA|Jan Lis}}, ur. 1.02.1990 r. płaci', 'Jan Lis', '1.02.1990 r.')).toEqual([0, 0, 1]);
  expect(alarmy('{{OSOBA|Jan Lis}}, ur. 1.02.1990 r. płaci', 'Jan Lis', '1.02.1990 r. płaci')).toEqual([1, 0, 0]);
  expect(alarmy('Ur. {{DATA_UR|1 maja}} płaci', '1 maja płaci')).toEqual([1, 0, 1]);
  expect(alarmy('działka nr 12/3 płaci', 'działka nr 12/3')).toEqual([0, 0, 1]);
  expect(alarmy('działka nr 12/3 płaci', 'działka nr 12/3 płaci')).toEqual([1, 0, 0]);
});

test('numer z błędną sumą liczy się osobno i w sumie numerów', () => {
  const d = rozbierz('{{NIP|111}} {{NIP_ZLY|222}} {{PESEL_ZLY|333}}');
  const w = podsumuj([ocenDokument(d, [span(d.tekst, '222', 'NUMER')])]);
  expect(w.kategorie.NUMER).toEqual({ razem: 3, pominiete: 2, czesciowe: 0 });
  expect(w.zlaSuma).toEqual({ razem: 2, pominiete: 1, czesciowe: 0 });
});

test('przedział Wilsona 95%', () => {
  // 1 z 10: środek (0,1 + 1,9207/10) / 1,38415 = 0,21101; połowa 1,38415^-1 * 1,96 * sqrt(0,009 + 0,009604) = 0,19314.
  const [d, g] = wilson(1, 10);
  expect(d).toBeCloseTo(0.0179, 3);
  expect(g).toBeCloseTo(0.4042, 3);
  expect(wilson(0, 10)[0]).toBe(0);
  expect(wilson(0, 0)).toEqual([0, 1]);
});

// --- Osoby w dokumencie ---

test.each([
  ['Kowalski', 'Kowalskiemu'], ['Kozieł', 'Kozła'], ['Stępień', 'Stępniem'], ['Marek', 'Markowi'], ['Żmuda', 'Żmudzie'],
  ['Ewa', 'Ewy'], ['Marta', 'Marcie'], ['LIS', 'Lisa'], ['Gwóźdź', 'Gwoździa'],['Nowicka-Dąbrowska', 'Nowicką-Dąbrowską'], ['K', 'Krzysztofa'],
])('„%s” i „%s” to ten sam wyraz w odmianie', (a, b) => expect(tenSamWyraz(a, b)).toBe(true));

test.each([
  ['Kowalski', 'Kowalczyk'], ['Kowal', 'Kowalik'], ['Jan', 'Janina'], ['Nowak', 'Nowakowski'], ['Maria', 'Marian'],
])('„%s” i „%s” to różne wyrazy', (a, b) => expect(tenSamWyraz(a, b)).toBe(false));

test('wystąpienia łączą się w osoby: odmiana, odwrócona kolejność, małżeństwo o jednym nazwisku', () => {
  expect(
    grupujOsoby([
      'Natalia Kubacka', 'Sebastianem Kubackim', 'Kubacka', 'Kubackiego', 'Lis Jan', 'adw. Janowi Lisowi', 'Lisa', 'Sebastian', 'Wrona',
    ]),
  ).toEqual([0, 1, 0, 1, 2, 2, 2, 1, 3]);
});

test('samo nazwisko trafia do ostatniej osoby o tym nazwisku, a inne imię to inna osoba', () => {
  expect(grupujOsoby(['Adam Wilk', 'Wilk', 'Piotr Wilk', 'Wilka'])).toEqual([0, 0, 1, 1]);
});

test('sprawdzone ręcznie przypisanie: nazwisko rodowe to ta sama osoba, a liczba mnoga dotyczy obojga', () => {
  const d = rozbierz('{{OSOBA|Ewą Lis}} z domu {{OSOBA|Mak}} i {{OSOBA|Jan Lis}}, razem {{OSOBA|Lisowie}}.');
  const osoby = przypiszOsoby(d, { 'Ewa Lis': ['Ewą Lis', 'Mak', 'Lisowie'], 'Jan Lis': ['Jan Lis', 'Lisowie'] });
  expect(osoby).toEqual([[0, 1, 3], [2, 3]]);
  const wynik = (...f: string[]) => podsumuj([ocenDokument({ ...d, osoby }, f.map((x) => span(d.tekst, x, 'OSOBA')))]).osoby;
  expect(wynik('Ewą Lis', 'Jan Lis', 'Lisowie')).toEqual({ razem: 2, pominiete: 1 });
  expect(wynik('Ewą Lis', 'Mak', 'Jan Lis')).toEqual({ razem: 2, pominiete: 2 });
  expect(wynik('Ewą Lis', 'Mak', 'Jan Lis', 'Lisowie')).toEqual({ razem: 2, pominiete: 0 });
});

test('przypisanie osób musi obejmować każde wystąpienie i nie może mieć nadmiarowych', () => {
  const d = rozbierz('{{OSOBA|Ewa Lis}} i {{OSOBA|Mak}}');
  expect(() => przypiszOsoby(d, { 'Ewa Lis': ['Ewa Lis'] })).toThrow(/Mak/);
  expect(() => przypiszOsoby(d, { 'Ewa Lis': ['Ewa Lis', 'Mak', 'Wilk'] })).toThrow(/Wilk/);
});

test('umowy: każde wystąpienie ma sprawdzoną osobę, razem 124 osoby', () => {
  const liczby = wczytajUmowy().map((u) => u.dokument.osoby!.length);
  expect(liczby).toEqual([6, 4, 3, 4, 3, 5, 5, 4, 6, 8, 5, 4, 4, 5, 6, 5, 5, 5, 6, 7, 6, 3, 7, 8]);
  expect(liczby.reduce((a, b) => a + b, 0)).toBe(124);
});

// --- Reguły Let It Be ---

test('reguły: numer, firma i nazwisko w odmianie (propagacja), sygnatura zostaje', () => {
  const t = 'Jan Kowalski z firmy Dąb Meble sp. z o.o., PESEL 44051401359. Kowalskiego dotyczy sygn. II CSK 123/18.';
  expect(wykryjRegulami(t).map((s) => [t.slice(s.start, s.end), s.typ])).toEqual([
    ['Jan Kowalski', 'OSOBA'], ['Dąb Meble sp. z o.o.', 'FIRMA'], ['44051401359', 'NUMER'], ['Kowalskiego', 'OSOBA'],
  ]);
});
