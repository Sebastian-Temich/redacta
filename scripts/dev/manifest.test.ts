import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { beforeAll, describe, expect, it } from 'vitest';
import { ADRES_W_REPO, manifestDlaAdresu, SCIEZKA_MANIFESTU } from './manifest.ts';
import { PORT_DOMYSLNY, REPO } from './ustawienia.ts';

let xml: string;
beforeAll(async () => {
  xml = await readFile(SCIEZKA_MANIFESTU, 'utf8');
});

type Wezel = { nazwa: string; atrybuty: Record<string, string>; tekst: string; dzieci: Wezel[] };

function drzewo(tresc: string): Wezel {
  const parser = new XMLParser({ preserveOrder: true, ignoreAttributes: false, attributeNamePrefix: '' });
  const zamien = (surowe: Record<string, unknown>[]): Wezel[] =>
    surowe
      .filter((w) => !('#text' in w))
      .map((w) => {
        const nazwa = Object.keys(w).find((k) => k !== ':@') ?? '';
        const srodek = w[nazwa] as Record<string, unknown>[];
        return {
          nazwa,
          atrybuty: Object.fromEntries(
            Object.entries((w[':@'] ?? {}) as Record<string, unknown>).map(([k, v]) => [k, String(v)]),
          ),
          tekst: srodek
            .filter((d) => '#text' in d)
            .map((d) => String(d['#text']))
            .join(''),
          dzieci: zamien(srodek),
        };
      });
  return { nazwa: '', atrybuty: {}, tekst: '', dzieci: zamien(parser.parse(tresc) as Record<string, unknown>[]) };
}

function wszystkie(w: Wezel, nazwa: string): Wezel[] {
  return w.dzieci.flatMap((d) => [...(d.nazwa === nazwa ? [d] : []), ...wszystkie(d, nazwa)]);
}

describe('manifest wtyczki', () => {
  it('jest poprawnym XML, a każdy resid ma zasób', () => {
    expect(XMLValidator.validate(xml)).toBe(true);
    const korzen = drzewo(xml);
    const zasoby = new Set(
      ['bt:Image', 'bt:Url', 'bt:String'].flatMap((n) => wszystkie(korzen, n)).map((w) => w.atrybuty.id),
    );
    const uzyte = [...xml.matchAll(/resid="([^"]+)"/g)].map((m) => m[1] ?? '');
    expect(uzyte.length).toBeGreaterThan(0);
    for (const id of uzyte) {
      expect(zasoby).toContain(id);
      expect(id.length).toBeLessThanOrEqual(32);
    }
  });

  it('ma wersję co najmniej 1.0 także w trybie sieci, bo niższą odrzuca walidator Microsoftu', async () => {
    const wersja = /<Version>[1-9]\d*(\.\d+){1,3}<\/Version>/;
    expect(xml).toMatch(wersja);
    expect(await manifestDlaAdresu('https://imac.local:3443')).toMatch(wersja);
  });

  it('działa w Wordzie i wymaga najwyżej WordApi 1.1', () => {
    const korzen = drzewo(xml);
    expect(wszystkie(korzen, 'Host').some((h) => h.atrybuty.Name === 'Document')).toBe(true);
    const zestawy = ['Set', 'bt:Set'].flatMap((n) => wszystkie(korzen, n));
    expect(zestawy.map((z) => z.atrybuty.Name)).toContain('WordApi');
    for (const z of zestawy) {
      expect(z.atrybuty.Name).toBe('WordApi');
      expect(z.atrybuty.MinVersion).toBe('1.1');
    }
  });

  it('dodaje kartę Redacta z przyciskiem otwierającym /panel/', () => {
    const korzen = drzewo(xml);
    const zasob = (id: string | undefined) =>
      ['bt:Url', 'bt:String'].flatMap((n) => wszystkie(korzen, n)).find((w) => w.atrybuty.id === id)?.atrybuty
        .DefaultValue;
    const [karta] = wszystkie(korzen, 'CustomTab');
    expect(karta).toBeDefined();
    const etykieta = karta?.dzieci.find((d) => d.nazwa === 'Label');
    expect(zasob(etykieta?.atrybuty.resid)).toBe('Redacta');
    const [przycisk] = wszystkie(karta!, 'Control');
    const [akcja] = wszystkie(przycisk!, 'Action');
    expect(akcja?.atrybuty['xsi:type']).toBe('ShowTaskpane');
    expect(zasob(wszystkie(akcja!, 'SourceLocation')[0]?.atrybuty.resid)).toBe(`${ADRES_W_REPO}/panel/`);
  });

  it.each([
    ['pnpm dev', true],
    ['pnpm podglad (po buildzie)', false],
  ])('#112: manifest z %s ma nazwę „Sprawdź dokument”, wersję 1.0.1.0 i to samo id', async (_polecenie, proba) => {
    const korzen = drzewo(await manifestDlaAdresu(ADRES_W_REPO, { proba }));
    const teksty = new Map(wszystkie(korzen, 'bt:String').map((s) => [s.atrybuty.id, s.atrybuty.DefaultValue]));
    const zasob = (w: Wezel | undefined, nazwa: string) => teksty.get(wszystkie(w!, nazwa)[0]?.atrybuty.resid);
    const [przycisk] = wszystkie(korzen, 'Control');
    expect(zasob(przycisk, 'Label')).toBe('Sprawdź dokument');
    expect(zasob(wszystkie(przycisk!, 'Supertip')[0], 'Title')).toBe('Sprawdź dokument');
    expect(zasob(wszystkie(korzen, 'GetStarted')[0], 'Description')).toBe(
      'Otwórz kartę Redacta i wybierz Sprawdź dokument.',
    );
    expect(wszystkie(korzen, 'Version').map((w) => w.tekst)).toEqual(['1.0.1.0']);
    expect(wszystkie(korzen, 'Id').map((w) => w.tekst)).toEqual(['5e0b6d0c-8a0f-4b57-9c2e-3f1f6f0a7d41']);
  });

  it('przycisk Próba jest tylko w manifeście wersji z tym ekranem', async () => {
    const etykiety = (tresc: string) => {
      const korzen = drzewo(tresc);
      const teksty = new Map(wszystkie(korzen, 'bt:String').map((s) => [s.atrybuty.id, s.atrybuty.DefaultValue]));
      return wszystkie(korzen, 'Control').map((p) => teksty.get(wszystkie(p, 'Label')[0]?.atrybuty.resid));
    };
    const zwykly = await manifestDlaAdresu('https://imac.local:3443');
    const zProba = await manifestDlaAdresu('https://imac.local:3443', { proba: true });
    expect(etykiety(zwykly)).toEqual(['Sprawdź dokument']);
    expect(zwykly).not.toMatch(/resid="Proba|id="Proba|ekran=proba/);
    expect(etykiety(zProba)).toEqual(['Sprawdź dokument', 'Próba']);
    expect(zProba).toContain('https://imac.local:3443/panel/?ekran=proba');
    expect(XMLValidator.validate(zwykly)).toBe(true);
  });

  it('każda ikona z manifestu istnieje w aplikacji', () => {
    const ikony = [...xml.matchAll(/https:\/\/localhost:3443\/panel\/([^"]+\.png)/g)].map((m) => m[1] ?? '');
    expect(ikony.length).toBeGreaterThan(0);
    for (const i of ikony) expect(existsSync(path.join(REPO, 'apps/panel/public', i)), i).toBe(true);
  });

  it('manifest dla NAZWA.local ma tylko adresy tej nazwy', async () => {
    expect(ADRES_W_REPO).toBe(`https://localhost:${PORT_DOMYSLNY}`);
    const sieciowy = await manifestDlaAdresu('https://imac.local:3443');
    expect(sieciowy).not.toContain('localhost');
    expect(sieciowy).toContain('https://imac.local:3443/panel/');
    expect(XMLValidator.validate(sieciowy)).toBe(true);
  });
});
