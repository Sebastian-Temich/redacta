import { readFileSync } from 'node:fs';
import path from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { XMLValidator } from 'fast-xml-parser';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { regulyListyWersji2, type TrescListy } from '@redacta/kontrakt';
import listaOgolna from '../../../../packages/silnik/dane/lista-ogolna-przykladowa.json';
import { czytajPakiet } from '../odczyt/dokument.ts';
import { plikDocx, zdanie } from '../odczyt/plikTestowy.ts';
import type { Przeglad } from '../odczyt/sprawdzenie.ts';
import type { Biezace } from '../sprawdzenie/kontekst.tsx';
import { policz, policzCzesc } from '../sprawdzenie/wynik.ts';
import { akapityPakietu } from '../word/pakiet.ts';
import { utworzDocx } from './docx.ts';
import { utworzPdf } from './pdf.ts';
import { utworzRaport } from './raport.ts';
import { tekstStron } from './tekstPdf.ts';
import { przypomnienie } from './teksty.ts';

const PUNKT = {
  id: 'dane', nazwa: 'Rodzaj danych', pytanie: 'Czy umowa podaje rodzaj danych?', podstawa: 'Art. 28 ust. 3 RODO',
  waga: 'krytyczny' as const, frazy: ['kategorie danych'],
};
const PRZYKLAD = 'zażółć gęślą jaźń ŁÓDŹ';

const czytaj = (akapity: string[]) => czytajPakiet(plikDocx(akapity.map(zdanie).join('')));
const kiedy = new Date('2026-12-26T23:30:00Z');
const OPIS = { dokument: 'umowa.docx', osoba: 'Jan Testowy' };

function lista(akapity: string[], decyzje: Biezace['decyzje'] = {}): Biezace {
  const odczyt = czytaj(akapity);
  const punkty = [PUNKT];
  return {
    sprawdzenie: {
      lista: { id: 'l', nazwa: 'Umowa & <powierzenie>', wersja: '1.0', stan_prawny: '2026-01-01' }, punkty, zakres: 'dokument', odczyt,
    },
    kiedy, punkty: policz(punkty, odczyt), id: 'x', decyzje,
  };
}
const raport = (akapity: string[]) => utworzRaport([lista(akapity)], OPIS);

/** Przegląd o klubie sportowym (dane fikcyjne). */
function przeglad(akapity: string[], decyzje: Biezace['decyzje'] = {}, zastapione: string[] = []): Biezace {
  const reguly = regulyListyWersji2(listaOgolna as TrescListy, 'ogolna');
  if (reguly.rodzaj !== 'ogolna') throw new Error('to nie jest przegląd');
  const sprawdzenie: Przeglad = {
    lista: { id: 'o', nazwa: 'Przegląd klubu', wersja: '3.0', stan_prawny: '2026-07-15' },
    punkty: reguly.punkty, sygnaly: reguly.sygnaly, zastapione, zakres: 'dokument', odczyt: czytaj(akapity),
  };
  return { sprawdzenie, kiedy, punkty: policzCzesc(sprawdzenie).punkty, id: 'y', decyzje };
}
const KLUB = ['Prowadzimy księgę zawodników i spis drużyn.', 'Numer koszulki jest na karcie.', 'Brudnopis.'];
const wiersze = ({ bloki }: ReturnType<typeof utworzRaport>) => bloki.map((b) => b.czesci.map((c) => c.tekst).join(''));
const pdf = async (akapity: string[]) => tekstStron(new Uint8Array(await (await utworzPdf(raport(akapity))).arrayBuffer()));

describe('PDF', { timeout: 30_000 }, () => {
  it('W-12/K3: polskie znaki wychodzą z PDF takie same, także zapisane z osobnym znakiem diakrytycznym', async () => {
    for (const tekst of [PRZYKLAD, PRZYKLAD.normalize('NFD')]) {
      expect((await pdf([`${tekst} kategorie danych`])).join(' ')).toContain(`${PRZYKLAD} kategorie danych`);
    }
  });

  it('pierwsza strona ma logo z nagłówka panelu, w kolorach Redacty', async () => {
    const plik = new Uint8Array(await (await utworzPdf(raport(['kategorie danych']))).arrayBuffer());
    const zadanie = getDocument({ data: plik, verbosity: 0 });
    const { fnArray, argsArray } = await (await (await zadanie.promise).getPage(1)).getOperatorList();
    const kolory = argsArray.filter((_, i) => fnArray[i] === OPS.setFillRGBColor).map(([k]) => String(k).toLowerCase());
    await zadanie.destroy();
    const logo = readFileSync(path.join(import.meta.dirname, '../../public/logo.svg'), 'utf8');
    expect(readFileSync(path.join(import.meta.dirname, 'logo.svg'), 'utf8'), 'ten sam plik co w nagłówku').toBe(logo);
    const zLogo = new Set([...logo.matchAll(/fill="(#\w{6})"/g)].map(([, k]) => k!.toLowerCase()));
    expect(zLogo.size).toBeGreaterThan(1);
    expect(kolory).toEqual(expect.arrayContaining([...zLogo]));
  });

  it('znaki niewidoczne i łącznik nierozdzielający nie zostawiają pustych kratek', async () => {
    expect((await pdf(['kate\u00ADgorie danych, e\u2011mail\u200B osoby'])).join(' ')).toContain('kategorie danych, e-mail osoby');
  });

  it('zapis dłuższy niż strona przechodzi na następną bez utraty tekstu', async () => {
    const r = raport(['kategorie danych']);
    const slowa = Array.from({ length: 3000 }, (_, i) => `słowo${i}`).join(' ');
    r.bloki.push({ styl: 'cytat', czesci: [{ tekst: slowa }] });
    const strony = await tekstStron(new Uint8Array(await (await utworzPdf(r)).arrayBuffer()));
    expect(strony.length).toBeGreaterThan(2);
    expect(strony.map((s) => s.replace(/Lista .*Strona \d+ z \d+\./, '')).join(' ').match(/słowo\d+/g)).toHaveLength(3000);
  });
});

it('data w raporcie jest polska, także tuż po północy', () => {
  const tekst = raport(['kategorie danych']).bloki.map((b) => b.czesci.map((c) => c.tekst).join('')).join('\n');
  expect(tekst).toContain('Sprawdzono: 27 grudnia 2026 00:30, Jan Testowy');
});

it('przy wielu miejscach cytuje pięć i podaje, ile jest dalszych', () => {
  const { bloki } = raport(Array.from({ length: 8 }, (_, i) => `Akapit ${i}: kategorie danych.`));
  expect(bloki.filter((b) => b.styl === 'cytat')).toHaveLength(5);
  expect(bloki.at(-1)!.czesci[0]!.tekst).toBe('Dalsze miejsca z tym zapisem w dokumencie: 3.');
});

describe('niedokończone miejsca (W-27/K4)', () => {
  it('raport podaje ich liczbę raz, także przy dwóch częściach, a bez nich nic nie pisze', () => {
    const akapity = ['Umowa z dnia [data] podaje kategorie danych.', 'Cena: ____'];
    const podane = (czesci: Biezace[]) => wiersze(utworzRaport(czesci, OPIS)).filter((w) => /niedokończon/i.test(w));
    expect(podane([lista(akapity), przeglad(akapity)])).toEqual(['Niedokończone miejsca: 2']);
    expect(podane([lista(['kategorie danych'])])).toEqual([]);
  });

  it.each([
    [1, 'zostało 1 niedokończone miejsce'], [2, 'zostały 2 niedokończone miejsca'], [5, 'zostało 5 niedokończonych miejsc'],
    [12, 'zostało 12 niedokończonych miejsc'], [21, 'zostało 21 niedokończonych miejsc'], [22, 'zostały 22 niedokończone miejsca'],
  ])('przypomnienie odmienia liczbę %i', (ile, zdanie) => {
    expect(przypomnienie(ile)).toBe(`W dokumencie ${zdanie}. Zapiszemy to w raporcie.`);
  });
});

describe('części raportu (W-18/K9)', { timeout: 30_000 }, () => {
  const UMOWA = ['Umowa podaje kategorie danych.', ...KLUB];
  const dwie = () =>
    utworzRaport(
      [
        lista(UMOWA, { dane: { decyzja: 'sprawdzone', zapis: 'zapisany' } }),
        przeglad(UMOWA, { 'przyklad-koszulka': { decyzja: 'komentarz', zapis: 'zapisany' } }, ['przyklad-opiekun']),
      ],
      OPIS,
    );
  const CZESC_OGOLNA = [
    'Przegląd RODO i AI Act',
    'Lista: „Przegląd klubu”, wersja 3.0',
    'Stan prawny: 15 lipca 2026',
    'Podsumowanie',
    'Nie znaleźliśmy informacji: 1',
    'Zwróć uwagę: 2',
    'Do przeglądu, z komentarzem: 1',
    'Treść oceniona przez człowieka: 0',
    'Pominięte: 0',
    'Bez decyzji: 2',
    'Punkty, które nie dotyczą dokumentu: 1',
    'Sprawdzone dokładniej na liście szczegółowej: 1',
    'Nie znaleźliśmy informacji',
    'Czas trzymania księgi',
    'Status: Nie znaleźliśmy informacji',
    'Decyzja: Bez decyzji',
    'Podstawa: Regulamin przykładowy, pkt 2',
    'Pytanie: Czy dokument mówi, jak długo klub trzyma księgę?',
    'Zwróć uwagę',
    'Numer koszulki',
    'Status: Zwróć uwagę',
    'Decyzja: Do przeglądu, dodano komentarz w dokumencie',
    'Podstawa: Regulamin przykładowy, pkt 3',
    'Pytanie: Czy numer koszulki jest w tym dokumencie potrzebny?',
    'Cytat: Treść dokumentu',
    'Numer koszulki jest na karcie.',
    'Znacznik brudnopisu',
    'Status: Zwróć uwagę',
    'Decyzja: Bez decyzji',
    'Podstawa: Regulamin przykładowy, pkt 5',
    'Pytanie: Czy w dokumencie został znacznik brudnopisu?',
    'Cytat: Treść dokumentu',
    'Brudnopis.',
  ];
  const czescListy = (decyzja: string, wiersz: string) => [
    'Podsumowanie',
    'Sprawdzone punkty: 1',
    'Brakuje zapisu: 0',
    'Zapis jest: 1',
    'Wstawione zapisy: 0',
    'Do przeglądu, z komentarzem: 0',
    `Treść oceniona przez człowieka: ${decyzja === 'Bez decyzji' ? 0 : 1}`,
    'Pominięte: 0',
    `Bez decyzji: ${decyzja === 'Bez decyzji' ? 1 : 0}`,
    'Punkty krytyczne',
    'Rodzaj danych',
    'Status: Zapis jest, sprawdź treść',
    `Decyzja: ${decyzja}`,
    'Podstawa: Art. 28 ust. 3 RODO',
    'Pytanie: Czy umowa podaje rodzaj danych?',
    'Cytat: Treść dokumentu',
    wiersz,
  ];
  const WSTEP = [
    'Raport ze sprawdzenia',
    'Redacta sprawdziła obecność zapisów i nie oceniała ich treści. Treść ocenia człowiek.',
    'Dokument: umowa.docx',
    'Zakres: Cały dokument',
  ];
  const SPRAWDZONO = 'Sprawdzono: 27 grudnia 2026 00:30, Jan Testowy';

  it('dwie listy: najpierw szczegółowa, potem przegląd, każda z wersją, stanem prawnym, decyzjami i swoimi fragmentami', () => {
    expect(wiersze(dwie())).toEqual([
      ...WSTEP, SPRAWDZONO,
      'Umowa & <powierzenie>', 'Lista: „Umowa & <powierzenie>”, wersja 1.0', 'Stan prawny: 1 stycznia 2026',
      ...czescListy('Treść wystarcza, ocenił ją człowiek', UMOWA[0]!),
      ...CZESC_OGOLNA,
    ]);
  });

  it('PDF i dokument Worda mają obie części w tej samej kolejności i obie wersje w stopce', async () => {
    const r = dwie();
    const strony = await tekstStron(new Uint8Array(await (await utworzPdf(r)).arrayBuffer()));
    const STOPKA = 'Lista „Umowa & <powierzenie>”, wersja 1.0. Lista „Przegląd klubu”, wersja 3.0. Wynik nie zastępuje porady prawnej.';
    for (const s of strony) expect(s).toContain(STOPKA);
    const tekst = strony.map((s) => s.replace(/Lista „Umowa & <powierzenie>”, wersja 1\.0\. .*?Strona \d+ z \d+\./, '')).join(' ').replace(/\s+/g, ' ');
    let od = 0;
    for (const w of wiersze(r)) {
      const i = tekst.indexOf(w, od);
      expect(i, w).toBeGreaterThanOrEqual(0);
      od = i + w.length;
    }

    const pakiet = utworzDocx(r);
    expect(akapityPakietu(pakiet)).toEqual(wiersze(r));
    const pliki = unzipSync(pakiet);
    for (const [nazwa, dane] of Object.entries(pliki)) expect(XMLValidator.validate(strFromU8(dane)), nazwa).toBe(true);
    const poziom = (nazwa: string) =>
      new RegExp(`w:val="(Heading\\d)"/>(?:<w:keepNext/>)?</w:pPr><w:r><w:t xml:space="preserve">${nazwa}<`).exec(strFromU8(pliki['word/document.xml']!))?.[1];
    expect(['Przegląd RODO i AI Act', 'Zwróć uwagę', 'Numer koszulki'].map(poziom)).toEqual(['Heading1', 'Heading2', 'Heading3']);
  });

  it('sama lista szczegółowa wygląda jak dotąd: bez nagłówka części, z listą przed datą i tymi samymi poziomami', () => {
    const r = utworzRaport([lista(UMOWA)], OPIS);
    expect(wiersze(r)).toEqual([
      ...WSTEP, 'Lista: „Umowa & <powierzenie>”, wersja 1.0', 'Stan prawny: 1 stycznia 2026', SPRAWDZONO,
      ...czescListy('Bez decyzji', UMOWA[0]!),
    ]);
    expect(r.stopka).toBe('Lista „Umowa & <powierzenie>”, wersja 1.0. Wynik nie zastępuje porady prawnej.');
    const xml = strFromU8(unzipSync(utworzDocx(r))['word/document.xml']!);
    expect(xml.match(/w:val="Heading\d"/g)).toEqual(['w:val="Heading1"', 'w:val="Heading1"', 'w:val="Heading2"']);
  });

  it('sam przegląd ma jedną część, a „Nie znaleźliśmy informacji” nie ma cytatu', () => {
    const r = utworzRaport([przeglad(KLUB)], OPIS);
    expect(r.bloki.filter((b) => b.styl === 'czesc').map((b) => b.czesci[0]!.tekst)).toEqual(['Przegląd RODO i AI Act']);
    const tekst = wiersze(r);
    expect(tekst.slice(0, 7)).toEqual([...WSTEP, SPRAWDZONO, ...CZESC_OGOLNA.slice(0, 2)]);
    expect(tekst).toContain('Nie znaleźliśmy informacji: 2');
    expect(tekst.some((w) => w.startsWith('Sprawdzone dokładniej'))).toBe(false);
    expect(tekst.join('\n')).not.toMatch(/Brakuje zapisu|Nie znaleźliśmy tego zapisu/);
  });

  it('przegląd bez uwag mówi, że to nie jest ocena zgodności, i podaje liczbę punktów, które nie dotyczą dokumentu', () => {
    const tekst = wiersze(utworzRaport([przeglad(['Zamówienie krzeseł'])], OPIS));
    expect(tekst.slice(-3)).toEqual([
      'Podsumowanie',
      'Przegląd ogólny nic nie wskazał. To nie znaczy, że dokument jest zgodny z przepisami.',
      'Punkty, które nie dotyczą dokumentu: 4',
    ]);
  });

  it('komentarz Redacty nie zmienia liczby punktów, które nie dotyczą dokumentu', () => {
    const czesc = przeglad(['Zamówienie krzeseł']);
    czesc.sprawdzenie.odczyt.fragmenty.push({
      plik: 'word/comments.xml', akapit: 0, czesc: 'komentarz', tekst: 'Redacta: Robot sędziujący, numer koszulki.',
    });
    expect(wiersze(utworzRaport([czesc], OPIS))).toContain('Punkty, które nie dotyczą dokumentu: 4');
  });
});

it('dokument Worda ma tę samą treść co PDF, poprawny XML i stopkę z wersją listy', () => {
  const r = raport([`${PRZYKLAD} kategorie danych`]);
  const pakiet = utworzDocx(r);
  expect(akapityPakietu(pakiet)).toEqual(r.bloki.map((b) => b.czesci.map((c) => c.tekst).join('')));
  const pliki = Object.entries(unzipSync(pakiet));
  for (const [nazwa, dane] of pliki) expect(XMLValidator.validate(strFromU8(dane)), nazwa).toBe(true);
  const stopka = strFromU8(pliki.find(([n]) => n === 'word/footer.xml')![1]);
  expect(stopka).toContain('Lista „Umowa &amp; &lt;powierzenie&gt;”, wersja 1.0. Wynik nie zastępuje porady prawnej.');
});
