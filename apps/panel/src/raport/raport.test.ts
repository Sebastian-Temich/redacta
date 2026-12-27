import { readFileSync } from 'node:fs';
import path from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { XMLValidator } from 'fast-xml-parser';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { czytajPakiet } from '../odczyt/dokument.ts';
import { plikDocx, zdanie } from '../odczyt/plikTestowy.ts';
import type { Biezace } from '../sprawdzenie/kontekst.tsx';
import { policz } from '../sprawdzenie/wynik.ts';
import { akapityPakietu } from '../word/pakiet.ts';
import { utworzDocx } from './docx.ts';
import { utworzPdf } from './pdf.ts';
import { utworzRaport } from './raport.ts';
import { tekstStron } from './tekstPdf.ts';

const PUNKT = {
  id: 'dane', nazwa: 'Rodzaj danych', pytanie: 'Czy umowa podaje rodzaj danych?', podstawa: 'Art. 28 ust. 3 RODO',
  waga: 'krytyczny' as const, frazy: ['kategorie danych'],
};
const PRZYKLAD = 'zażółć gęślą jaźń ŁÓDŹ';

function raport(akapity: string[]) {
  const odczyt = czytajPakiet(plikDocx(akapity.map(zdanie).join('')));
  const punkty = [PUNKT];
  const biezace: Biezace = {
    sprawdzenie: {
      lista: { id: 'l', nazwa: 'Umowa & <powierzenie>', wersja: '1.0', stan_prawny: '2026-01-01' }, punkty, zakres: 'dokument', odczyt,
    },
    kiedy: new Date('2026-12-26T23:30:00Z'), punkty: policz(punkty, odczyt), id: 'x', decyzje: {},
  };
  return utworzRaport(biezace, { dokument: 'umowa.docx', osoba: 'Jan Testowy' });
}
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

it('dokument Worda ma tę samą treść co PDF, poprawny XML i stopkę z wersją listy', () => {
  const r = raport([`${PRZYKLAD} kategorie danych`]);
  const pakiet = utworzDocx(r);
  expect(akapityPakietu(pakiet)).toEqual(r.bloki.map((b) => b.czesci.map((c) => c.tekst).join('')));
  const pliki = Object.entries(unzipSync(pakiet));
  for (const [nazwa, dane] of pliki) expect(XMLValidator.validate(strFromU8(dane)), nazwa).toBe(true);
  const stopka = strFromU8(pliki.find(([n]) => n === 'word/footer.xml')![1]);
  expect(stopka).toContain('Lista „Umowa &amp; &lt;powierzenie&gt;”, wersja 1.0. Wynik nie zastępuje porady prawnej.');
});
