import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { build, type Rolldown } from 'vite';
import { describe, expect, it } from 'vitest';
import { kolory, odstepy, pismo, promienie } from './index.ts';

const REPO = path.resolve(import.meta.dirname, '../../..');
const czytaj = (plik: string) => readFileSync(path.join(REPO, plik), 'utf8');
const css = (plik: string) => czytaj(`packages/wyglad/src/${plik}`);
const ARKUSZE = ['apps/www/src/styles/serwis.css', 'apps/iskt/src/style.css', 'apps/panel/src/style.css'];

/** Kontrast WCAG 2.1 dwóch kolorów #RRGGBB. */
function kontrast(a: string, b: string): number {
  const jasnosc = (kolor: string) =>
    [1, 3, 5]
      .map((i) => parseInt(kolor.slice(i, i + 2), 16) / 255)
      .map((k) => (k <= 0.04045 ? k / 12.92 : ((k + 0.055) / 1.055) ** 2.4))
      .reduce((suma, k, i) => suma + k * [0.2126, 0.7152, 0.0722][i]!, 0);
  const [ciemny, jasny] = [jasnosc(a), jasnosc(b)].sort((x, y) => x - y);
  return (jasny! + 0.05) / (ciemny! + 0.05);
}

describe('wspólne wartości', () => {
  it('zmienne CSS mają te same wartości co TypeScript i nie ma w nich innych', () => {
    const zeZmiennych = Object.fromEntries(
      [...css('zmienne.css').matchAll(/--((?:kolor|pismo|odstep|promien)-[a-z-]+):\s*([^;]+);/g)].map(([, n, w]) => [
        n, n!.startsWith('kolor') ? w!.toUpperCase() : w,
      ]),
    );
    const zTypescriptu = Object.fromEntries(
      Object.entries({ kolor: kolory, pismo, odstep: odstepy, promien: promienie }).flatMap(([grupa, wartosci]) =>
        Object.entries(wartosci).map(([n, w]) => [`${grupa}-${n.replace(/[A-Z]/g, (z) => `-${z.toLowerCase()}`)}`, w]),
      ),
    );
    expect(zeZmiennych).toEqual(zTypescriptu);
  });

  it('są klasy przycisku, pola, odnośnika, tabeli i komunikatu', () => {
    const klasy = css('klasy.css');
    for (const klasa of ['.przycisk', '.przycisk--drugi', '.pole input', '.odnosnik', '.tabela', '.komunikat--blad']) {
      expect(klasy.includes(`\n${klasa} `) || klasy.includes(`\n${klasa},`), klasa).toBe(true);
    }
  });

  it('każda zmienna użyta w arkuszach jest zdefiniowana', () => {
    const wszystkie = [...ARKUSZE.map(czytaj), css('klasy.css'), css('zmienne.css')].join('\n');
    const zdefiniowane = new Set([...css('zmienne.css').matchAll(/(--[a-z-]+):/g)].map((m) => m[1]));
    const uzyte = [...wszystkie.matchAll(/var\((--[a-z-]+)\)/g)].map((m) => m[1]);
    expect(uzyte.filter((z) => !zdefiniowane.has(z))).toEqual([]);
  });
});

describe('W-25/K1: kontrast', () => {
  it.each([
    ['tekst', 'tlo'], ['tekst', 'tloJasne'], ['tekst', 'tloUwagi'], ['tekst', 'tloBledu'],
    ['tekstDrugi', 'tlo'], ['tekstDrugi', 'tloJasne'], ['tekstDrugi', 'tloBledu'],
    ['akcent', 'tlo'], ['akcent', 'tloJasne'], ['akcent', 'tloBledu'], ['akcent', 'tloUwagi'], ['akcent', 'zielen'],
    ['akcentHover', 'tlo'], ['akcentHover', 'tloJasne'], ['tloJasne', 'akcent'],
    ['blad', 'tlo'], ['blad', 'tloJasne'], ['blad', 'tloBledu'],
    ['sukces', 'tlo'], ['sukces', 'tloJasne'], ['sukces', 'tloSukcesu'],
    ['uwaga', 'tlo'], ['uwaga', 'tloUwagi'],
    ['informacja', 'tlo'], ['informacja', 'tloJasne'],
  ] as const)('tekst %s na %s ma co najmniej 4,5 do 1', (tekst, tlo) => {
    expect(kontrast(kolory[tekst], kolory[tlo])).toBeGreaterThanOrEqual(4.5);
  });

  it('obramowanie pól to #163B1D i ma co najmniej 3 do 1, także przy błędzie', () => {
    expect(kolory.obramowaniePola).toBe('#163B1D');
    for (const obramowanie of [kolory.obramowaniePola, kolory.blad]) {
      for (const tlo of [kolory.tlo, kolory.tloJasne]) expect(kontrast(obramowanie, tlo)).toBeGreaterThanOrEqual(3);
    }
  });

  it('fokus: ciemna obwódka odcina się od jasnych teł, a żółta od ciemnej obwódki i ciemnego tła', () => {
    for (const tlo of [kolory.tlo, kolory.tloJasne, kolory.tloBledu, kolory.tloUwagi, kolory.zielen]) {
      expect(kontrast(kolory.fokusObrys, tlo), tlo).toBeGreaterThanOrEqual(3);
    }
    expect(kontrast(kolory.fokus, kolory.fokusObrys)).toBeGreaterThanOrEqual(3);
    expect(kontrast(kolory.fokus, kolory.akcent)).toBeGreaterThanOrEqual(3);
  });

  it('ADR-007 podaje kolor obramowania pól', () => {
    expect(czytaj('docs/04-plan/adr/ADR-007-wspolny-wyglad.md')).toMatch(/obramowanie pól `#163B1D`/);
  });
});

describe('trzy aplikacje', () => {
  it.each(ARKUSZE)('%s bierze kolory tylko z pakietu', (plik) => {
    const arkusz = czytaj(plik);
    expect(arkusz).toContain("@import '@redacta/wyglad/wyglad.css';");
    expect(arkusz.match(/#[0-9a-f]{3,8}\b(?=[^{}]*;)/gi) ?? []).toEqual([]);
  });

  it('nie ma dawnych odcieni zieleni', () => {
    const dawne = /#(0b4f4a|07322f|1e6a64|7fa5a1|eaf3f1|e3efed|d5e6e3|ddf0e6|1d5c46|f1f5f4|14201f)\b/i;
    const zle = ['apps/www/src', 'apps/iskt/src', 'apps/panel/src'].flatMap((katalog) =>
      (readdirSync(path.join(REPO, katalog), { recursive: true }) as string[])
        .filter((p) => /\.(css|tsx?|astro)$/.test(p))
        .map((p) => path.join(katalog, p))
        .filter((p) => dawne.test(czytaj(p))),
    );
    expect(zle).toEqual([]);
  });
});

describe('czcionki Wix Madefor', () => {
  const pakiety = ['display', 'text'] as const;
  const kroje = (tresc: string) =>
    [...tresc.matchAll(/@font-face\s*\{([^}]+)\}/g)].map(([, k]) => ({
      plik: /url\(['"]?[^)]*?([\w-]+\.woff2)/.exec(k!)![1]!,
      zakres: /unicode-range:\s*([^;]+);/.exec(k!)![1]!,
    }));

  it.each(pakiety)('%s: zakresy znaków są takie jak w pakiecie i obejmują polskie litery', (krój) => {
    const nasze = kroje(css('czcionki.css')).filter((k) => k.plik.includes(`madefor-${krój}`));
    const zPakietu = kroje(czytaj(`packages/wyglad/node_modules/@fontsource-variable/wix-madefor-${krój}/index.css`));
    expect(nasze).toHaveLength(2);
    for (const k of nasze) expect(zPakietu).toContainEqual(k);

    const zakresy = nasze.flatMap((k) => k.zakres.split(',').map((z) => z.trim().slice(2).split('-').map((l) => parseInt(l, 16))));
    const brak = [...'ąćęłńóśźżĄĆĘŁŃÓŚŹŻ„”–…'].filter(
      (z) => !zakresy.some(([od, doo = od]) => z.codePointAt(0)! >= od! && z.codePointAt(0)! <= doo!),
    );
    expect(brak).toEqual([]);
  });

  it.each(ARKUSZE)('%s: build wydaje czcionki i licencję OFL jako własne pliki', { timeout: 60_000 }, async (plik) => {
    const { output } = (await build({
      root: path.join(REPO, plik.split('/').slice(0, 2).join('/')),
      configFile: false,
      logLevel: 'error',
      build: { write: false, rolldownOptions: { input: path.join(REPO, plik) } },
    })) as Rolldown.RolldownOutput;
    const pliki = output.flatMap((p) => (p.type === 'asset' ? [{ nazwa: p.fileName, tresc: Buffer.from(p.source) }] : []));

    const czcionki = pliki.filter((p) => p.nazwa.endsWith('.woff2'));
    expect(czcionki).toHaveLength(4);
    for (const c of czcionki) expect(c.tresc.subarray(0, 4).toString('latin1'), c.nazwa).toBe('wOF2');
    const licencja = pliki.find((p) => p.nazwa.includes('LICENSE'));
    expect(licencja?.tresc.toString()).toMatch(/Wix Madefor Project Authors[\s\S]+SIL OPEN FONT LICENSE Version 1\.1/i);

    const arkusz = pliki.find((p) => p.nazwa.endsWith('.css'))!.tresc.toString();
    for (const p of [...czcionki, licencja!]) expect(arkusz).toContain(path.basename(p.nazwa));
    expect(arkusz).not.toMatch(/url\(["']?(https?:)?\/\/[^/]|@import/);
  });
});
