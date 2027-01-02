import { describe, expect, it } from 'vitest';
import { znajdzNiedokonczone } from './index.ts';

/** Teksty znalezionych miejsc, wycięte z oryginału według położeń. */
const miejsca = (...akapity: string[]) =>
  znajdzNiedokonczone(akapity).map((p) => akapity[p.akapit]!.slice(p.start, p.start + p.dlugosc));

describe('W-27/K1: miejsca do uzupełnienia', () => {
  it('[data], [nazwa usługi], ____, …… i „do uzupełnienia” to pięć miejsc', () => {
    const akapity = [
      'Umowa zawarta dnia [data] dotyczy usługi [nazwa usługi].',
      'Wynagrodzenie: ____ zł, termin: …… dni.',
      'Adres dostawy: do uzupełnienia',
    ];
    expect(miejsca(...akapity)).toEqual(['[data]', '[nazwa usługi]', '____', '……', 'do uzupełnienia']);
    expect(znajdzNiedokonczone(akapity)[1]).toEqual({ akapit: 0, start: akapity[0]!.indexOf('[nazwa'), dlugosc: 14 });
  });

  it.each([
    ['[DATA]', ['[DATA]']],
    ['Cena: [•] zł, VAT: [*], kod: [XX]', ['[•]', '[*]', '[XX]']],
    ['[____] i [……]', ['[____]', '[……]']],
    ['nr umowy .......... z dnia', ['..........']],
    ['dnia . . . . . . r.', ['. . . . . .']],
    ['dnia __.__.____ r.', ['__.__.____']],
    ['Kwota: DO UZUPEŁNIENIA.', ['DO UZUPEŁNIENIA']],
    ['Kwota (do\u00A0uzupełnienia przez Zamawiającego)', ['do\u00A0uzupełnienia']],
    ['[do uzupełnienia]', ['[do uzupełnienia]']],
    ['[art. ____ ustawy]', ['____']],
    ['zgodnie z § 2 r. …… i dalej', ['……']],
  ])('%s', (tekst, oczekiwane) => {
    expect(miejsca(tekst)).toEqual(oczekiwane);
  });
});

describe('W-27/K3: to nie są niedokończone miejsca', () => {
  it.each([
    'art. 28 ust. 3 lit. a [RODO]', 'zgodnie z przepisami [RODO]', 'art. 23 [KC]', 'przypis [1]', 'przypisy [2, 3] i [4-6]', 'pkt [iv]',
    'Pan […] mieszka w […]', 'cytat [...] dalej', '[OSOBA_1] i [NR_RACHUNKU_12]', '[art. 28 RODO]', '[zob. załącznik]', '[sic!]', '[ ] tak [x] nie',
    'i tak dalej... Koniec', 'i tak dalej…', 'Rozdział pierwszy .............. 12',
    'Wezwanie do uzupełnienia braków formalnych', 'snake_case i __init',
  ])('%s', (tekst) => {
    expect(miejsca(tekst)).toEqual([]);
  });

  it.each([
    ['podpis w tym samym wierszu', ['Podpis: ____________']],
    ['podpis w nawiasie za linią', ['Administrator: ……………… (podpis i pieczęć)']],
    ['dwie linie w wierszu', ['________ podpis Administratora ________ podpis Procesora']],
    ['podpis pod linią', ['____________', '(czytelny podpis)']],
    ['wiersz tabeli z liniami nad wierszem z podpisami', ['____________', '............', 'podpis Administratora', 'podpis Procesora']],
    ['podpis nad liniami', ['Podpisy stron:', '____________', '____________', 'Administrator']],
    ['dwie linie z opisem pod spodem', ['Administrator ________ Procesor ________', '(podpis) (podpis)']],
    ['nawias na podpis', ['[miejsce na podpis]']],
  ])('linia na podpis: %s', (_, akapity) => {
    expect(miejsca(...akapity)).toEqual([]);
  });

  it('data obok podpisu i umowa „podpisana” zostają na liście', () => {
    expect(miejsca('Data: ______ Podpis: ________')).toEqual(['______']);
    expect(miejsca('Umowa podpisana w dniu ..........')).toEqual(['..........']);
    expect(miejsca('Data: ______', 'Podpis: ________')).toEqual(['______']);
    expect(miejsca('Cena: ____ zł', '____________', '(podpis Administratora)')).toEqual(['____']);
    expect(miejsca('Strony składają podpis pod umową zawartą dnia ______')).toEqual(['______']);
  });
});

it('tekst pełen otwartych nawiasów, kropek i podkreśleń nie zawiesza silnika', () => {
  for (const wzor of ['[', '[a', '.', '. ', '_', '__ ', '…', 'podpis ____ ', '____\n']) {
    const tekst = wzor.repeat(Math.ceil(180_000 / wzor.length));
    const start = Date.now();
    znajdzNiedokonczone([tekst]);
    znajdzNiedokonczone(tekst.match(/.{1,20}/gs)!);
    expect(Date.now() - start, JSON.stringify(wzor)).toBeLessThan(2000);
  }
});
