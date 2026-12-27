import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import lista from '../../packages/silnik/dane/lista-przykladowa.json';
import umowa from '../../packages/silnik/dane/umowa-przykladowa-1-kompletna.json';
import { CZAS_STARTU, utworzStanowisko, type Stanowisko } from '../../supabase/functions/api/testy/stanowisko.ts';
import { REPO } from '../dev/ustawienia.ts';
import { eksportuj, importuj, katalogDanych, wczytajPlik, zapiszPlik, type Dane } from './dane.ts';

let katalog: string;
beforeAll(() => {
  katalog = mkdtempSync(path.join(process.env.TMPDIR ?? tmpdir(), 'redacta-dane.'));
});
afterAll(() => rmSync(katalog, { recursive: true, force: true }));

describe('katalog danych', () => {
  it('odmawia katalogu w repo, także nieistniejącego i przez dowiązanie', () => {
    const dowiazanie = path.join(katalog, 'dowiazanie');
    symlinkSync(REPO, dowiazanie);
    for (const k of [REPO, path.join(REPO, 'nowy', 'katalog'), path.join(dowiazanie, 'nowy')]) {
      expect(() => katalogDanych(k)).toThrow('leży w repo git');
    }
    const inne = path.join(katalog, 'inne-repo');
    mkdirSync(path.join(inne, '.git'), { recursive: true });
    expect(() => katalogDanych(path.join(inne, 'dane'))).toThrow('leży w repo git');
  });

  it('wymaga pełnej ścieżki i przyjmuje katalog poza repo', () => {
    expect(() => katalogDanych('')).toThrow('REDACTA_DANE_DIR');
    expect(() => katalogDanych('dane')).toThrow('pełną ścieżką');
    expect(katalogDanych(path.join(katalog, 'nowy'))).toMatch(/nowy$/);
  });
});

describe('eksport i import', () => {
  let stara: Stanowisko;
  let nowa: Stanowisko;
  let ekspert: Awaited<ReturnType<Stanowisko['kontoIskt']>>;
  let dane: Dane;

  beforeAll(async () => {
    [stara, nowa] = await Promise.all([utworzStanowisko(), utworzStanowisko()]);
    ekspert = await stara.kontoIskt(['ekspert', 'zatwierdzajacy']);
    const wyslij = async (metoda: string, sciezka: string, tresc?: unknown) => {
      const o = await stara.wyslij(metoda, `/api/redakcja${sciezka}`, { tresc, token: ekspert.token });
      const wynik = (await o.json()) as Record<string, string>;
      expect(o.status, JSON.stringify(wynik)).toBeLessThan(300);
      return wynik;
    };
    const r = await wyslij('POST', '/regulacje', {
      nazwa: 'Ustawa przykładowa', numer: '1', zrodlo: 'https://prawo.example', operacja: randomUUID(),
    });
    const p = await wyslij('POST', `/regulacje/${r.id}/przepisy`, { oznaczenie: 'art. 28', tresc: 'Treść', od: '2018-05-25' });
    const { lista: id } = await wyslij('POST', '/listy', { nazwa: 'Lista przykładowa' });
    const tresc = { ...lista, punkty: lista.punkty.map((x) => ({ ...x, przepisy: [p.id] })) };
    await wyslij('PUT', `/listy/${id}/wersje/1.0`, { rewizja: 1, powod: 'Pierwsza treść', tresc });
    const u = await wyslij('POST', '/umowy-testowe', { ...umowa, lista: id, operacja: randomUUID() });
    await wyslij('POST', `/listy/${id}/wersje/1.0/testy`, { umowa: u.id });
    await wyslij('POST', `/listy/${id}/wersje/1.0/publikacja`, { rewizja: 2, od: null, uzasadnienie: 'Dane przykładowe' });
    await wyslij('POST', `/listy/${id}/szkic`);
    // Świeży szkic bez punktów też wraca.
    await wyslij('POST', '/listy', { nazwa: 'Lista pusta' });
    dane = await eksportuj(stara.sql);
  }, CZAS_STARTU);
  afterAll(() => Promise.all([stara?.zamknij(), nowa?.zamknij()]));

  it('plik ma prawa tylko właściciela, a następny eksport go nie nadpisuje', () => {
    const plik = zapiszPlik(katalog, dane, new Date('2026-01-01T10:00:00Z'));
    expect(statSync(plik).mode & 0o777).toBe(0o600);
    expect(() => zapiszPlik(katalog, dane, new Date('2026-01-01T10:00:00Z'))).toThrow('EEXIST');
    const nowszy = zapiszPlik(katalog, dane, new Date('2026-01-02T10:00:00Z'));
    expect(wczytajPlik(katalog).plik).toBe(nowszy);
    expect(wczytajPlik(katalog, path.basename(plik)).plik).toBe(plik);
    expect(readdirSync(katalog).filter((p) => p.endsWith('.json'))).toHaveLength(2);
  });

  it('nie zawiera kont ani osób', async () => {
    const tekst = readFileSync(zapiszPlik(katalog, dane), 'utf8');
    for (const osoba of [ekspert.id, ekspert.email, 'Adam Przykładny', 'autorzy']) expect(tekst).not.toContain(osoba);
    const adresy = await stara.sql<{ email: string }>('select email from redacta.osoby union select email from auth.users');
    for (const { email } of adresy) expect(tekst).not.toContain(email);
  });

  it('uszkodzony plik jest odrzucony przed zapisem', async () => {
    const zmieniony = (zmien: (d: Dane) => void) => {
      const d = structuredClone(dane);
      zmien(d);
      return d;
    };
    await expect(importuj(nowa.sql, {} as Dane)).rejects.toThrow('formacie');
    await expect(importuj(nowa.sql, zmieniony((d) => (d.przepisy = [])))).rejects.toThrow('niepoprawna treść');
    await expect(importuj(nowa.sql, zmieniony((d) => (d.umowy_testowe[0]!.fikcyjna = false)))).rejects.toThrow('fikcyjna');
    expect(await nowa.sql('select 1 from redacta.regulacje')).toEqual([]);
  });

  it('po resecie bazy przywraca przepisy, listy i umowy bez zmian, a drugi import odmawia', async () => {
    await stara.sql('update redacta.ustawienia set wlasne_szkice = false');
    const { dane: zPliku } = wczytajPlik(katalog, zapiszPlik(katalog, await eksportuj(stara.sql)));
    expect(zPliku.wersje_list).toHaveLength(3);
    await importuj(nowa.sql, zPliku);
    expect(await eksportuj(nowa.sql)).toEqual(zPliku);
    const skroty = 'select id, skrot from redacta.wersje_list order by id';
    expect(await nowa.sql(skroty)).toEqual(await stara.sql(skroty));
    await expect(importuj(nowa.sql, zPliku)).rejects.toThrow('tylko po shctl db reset');
    await expect(nowa.sql("update redacta.wersje_list set powod = 'inny powód' where stan = 'opublikowana'")).rejects.toThrow(
      'wersja_niezmienna',
    );
  });
});
