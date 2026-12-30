import { appendFileSync, existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { TestCase, TestResult } from '@playwright/test/reporter';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WolneZapytania from '../../e2e/pomoc/wolne-zapytania.ts';
import ustawienia from '../../playwright.config.ts';
import {
  czytnikPomiarow, opiszPomiar, ostrzezenia, raportWolnych, rozpocznijPomiar, zapisDoPliku, ZMIENNA_PLIKU,
  type PomiarZapytania,
} from './pomiar-api.ts';

const START = Date.parse('2026-12-30T20:19:00.000Z');
const stoi: PomiarZapytania = {
  id: '1-1', metoda: 'GET', sciezka: '/api/listy', przyjecie: START, polaczenie: 1, ponowne: true, wyslane: 2, koniec: 5_003,
  stan: 'przerwane',
};
const wolne: PomiarZapytania = { ...stoi, id: '1-2', pierwszyBajt: 14_100, kod: 200, koniec: 14_102, stan: 'odeslane' };

describe('#108: pomiar zapytania w serwerze deweloperskim', () => {
  beforeEach(() => vi.useFakeTimers({ now: START, toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] }));
  afterEach(() => vi.useRealTimers());

  it('wolne zapytanie: wpis po 2 s, zanim się skończy, i drugi z czasami wszystkich etapów', () => {
    const zapisz = vi.fn();
    const p = rozpocznijPomiar('POST', '/api/zapisy', zapisz);
    vi.advanceTimersByTime(3);
    p.polaczenie(false);
    vi.advanceTimersByTime(1);
    p.wyslane();
    vi.advanceTimersByTime(1_996);
    expect(zapisz).toHaveBeenCalledTimes(1);
    expect(zapisz.mock.calls[0]![0]).toMatchObject({ stan: 'trwa', polaczenie: 3, wyslane: 4 });
    vi.advanceTimersByTime(1_000);
    p.pierwszyBajt(200);
    vi.advanceTimersByTime(5);
    p.koniec(true);
    expect(zapisz.mock.calls[1]![0]).toMatchObject({
      metoda: 'POST', sciezka: '/api/zapisy', przyjecie: START, polaczenie: 3, ponowne: false, wyslane: 4, pierwszyBajt: 3_000,
      kod: 200, koniec: 3_005, stan: 'odeslane',
    });
  });

  it('szybkie zapytanie z odpowiedzią nie ma wpisu, a bez odpowiedzi ma', () => {
    const zapisz = vi.fn();
    const szybkie = rozpocznijPomiar('GET', '/api/sesja', zapisz);
    szybkie.pierwszyBajt(200);
    szybkie.koniec(true);
    vi.advanceTimersByTime(5_000);
    expect(zapisz).not.toHaveBeenCalled();

    rozpocznijPomiar('GET', '/api/sesja', zapisz).koniec(false);
    const bramkaNieDziala = rozpocznijPomiar('GET', '/api/listy', zapisz);
    bramkaNieDziala.koniec(true);
    expect(zapisz.mock.calls.map(([w]) => [w.sciezka, w.stan])).toEqual([['/api/sesja', 'przerwane'], ['/api/listy', 'odeslane']]);
  });

  it('zapisuje ścieżkę bez parametrów i z zasłoniętym adresem e-mail', () => {
    const zapisz = vi.fn();
    rozpocznijPomiar('GET', '/api/osoby/ewa%40iskt.example?token=123456', zapisz).koniec(false);
    expect(zapisz.mock.calls[0]![0].sciezka).toBe('/api/osoby/[zasłonięte]');
  });
});

describe('#108: raport w logu joba', () => {
  it('podaje metodę, ścieżkę, przyjęcie, połączenie z bramką, pierwszy bajt i koniec', () => {
    expect(opiszPomiar(wolne)).toBe(
      'GET /api/listy: przyjęte 2026-12-30T20:19:00.000Z, połączenie z bramką po 1 ms (użyte ponownie), wysłane po 2 ms, '
      + 'pierwszy bajt po 14100 ms (200), koniec po 14102 ms; najdłużej: czekanie na bramkę albo funkcję',
    );
    expect(opiszPomiar(stoi)).toContain('pierwszy bajt brak, koniec po 5003 ms (przerwane przed końcem odpowiedzi); bramka albo funkcja');
  });

  it.each([
    ['bez połączenia', { ...stoi, polaczenie: undefined }, 'brak połączenia z bramką'],
    ['bez końca odpowiedzi', { ...stoi, pierwszyBajt: 20, kod: 200 }, 'odpowiedź zaczęta, ale nieskończona'],
    ['wolny koniec odpowiedzi', { ...wolne, pierwszyBajt: 20 }, 'najdłużej: odsyłanie odpowiedzi'],
    // Próba w CI, przebieg 52853839966: zapytanie wstrzymane w serwerze deweloperskim wyglądało na wolną bramkę.
    ['wolne wysyłanie', { ...wolne, wyslane: 14_000 }, 'najdłużej: wysyłanie zapytania do bramki'],
    ['odpowiedź przed końcem wysyłania', { ...wolne, wyslane: 14_101 }, 'najdłużej: wysyłanie zapytania do bramki'],
    ['niewysłane', { ...stoi, wyslane: undefined }, 'zapytanie nie wyszło w całości do bramki'],
    ['wolne łączenie', { ...wolne, polaczenie: 14_000 }, 'najdłużej: łączenie z bramką'],
  ])('wskazuje warstwę: %s', (_nazwa, pomiar, warstwa) => {
    expect(opiszPomiar(pomiar as PomiarZapytania)).toContain(warstwa);
  });

  it('czerwony test: obok czasów są logi bramki i funkcji z tego samego czasu, ze znacznikami', () => {
    const raport = raportWolnych([stoi], (kontener) =>
      `2026-12-30T20:19:05.004Z ${kontener} 499\n2026-12-30T20:19:20.000Z poza oknem`);
    expect(raport).toContain(opiszPomiar(stoi));
    expect(raport).toContain('2026-12-30T20:19:05.004Z supabase_kong_redacta 499');
    expect(raport).toContain('2026-12-30T20:19:05.004Z supabase_edge_runtime_redacta 499');
    expect(raport).not.toContain('poza oknem');
  });

  it('czerwony test bez wolnych zapytań mówi to wprost', () => {
    expect(raportWolnych([])).toContain('nie przyjął żadnego');
  });

  it('nie wypisuje tokenów, adresów e-mail, kluczy ani parametrów adresu', () => {
    const jwt = ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxMjM0NTY3ODkwIn0', 'c2lnbmF0dXJl'].join('.');
    const klucz = ['sb', 'secret', 'Ab1'.repeat(6)].join('_');
    const wiersz = `2026-12-30T20:19:01.000Z "GET /functions/v1/api/x?kod=KRUGS4Z HTTP/1.1" Bearer ${jwt} ${klucz} ewa@iskt.example`;
    for (const log of [wiersz, `nieudany odczyt ${wiersz.slice(25)}`]) {
      const raport = raportWolnych([{ ...stoi, sciezka: '/api/ewa@iskt.example' }], () => log);
      for (const tajne of ['KRUGS4Z', jwt, klucz, 'ewa@']) expect(raport).not.toContain(tajne);
      expect(raport).toContain('/functions/v1/api/x?[zasłonięte]');
    }
  });

  it('ostrzega o wolnych, a pomija szybkie zapytania przerwane przez przejście na inną stronę', () => {
    expect(ostrzezenia([{ ...stoi, koniec: 40 }, wolne])).toEqual([
      `Ostrzeżenie: zapytanie do API trwało 14102 ms. ${opiszPomiar(wolne)}`,
    ]);
    expect(ostrzezenia([{ ...stoi, koniec: undefined, stan: 'trwa' }])[0]).toContain('trwało ponad 2000 ms');
  });
});

describe('#108: reporter po teście', () => {
  let katalog: string;
  let plik: string;
  let log: ReturnType<typeof vi.spyOn>;
  beforeEach(async () => {
    katalog = await mkdtemp(path.join(tmpdir(), 'redacta-pomiar-'));
    plik = path.join(katalog, 'pomiary.jsonl');
    vi.stubEnv(ZMIENNA_PLIKU, plik);
    log = vi.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    await rm(katalog, { recursive: true, force: true });
  });

  const zakoncz = (reporter: WolneZapytania, status: TestResult['status']) =>
    reporter.onTestEnd({ expectedStatus: 'passed' } as TestCase, { status } as TestResult);
  const wypisane = () => log.mock.calls.map((c: unknown[]) => String(c[0])).join('\n');

  it('zielony test: ostrzeżenie z czasem, raz; czerwony: raport', () => {
    const raport = vi.fn(() => 'RAPORT');
    const reporter = new WolneZapytania({ raport });
    zakoncz(reporter, 'passed');
    expect(log).not.toHaveBeenCalled();

    zapisDoPliku(plik)({ ...wolne, koniec: undefined, stan: 'trwa' });
    zapisDoPliku(plik)(wolne);
    zakoncz(reporter, 'passed');
    expect(log).toHaveBeenCalledTimes(1);
    expect(wypisane()).toContain('Ostrzeżenie: zapytanie do API trwało 14102 ms');
    expect(raport).not.toHaveBeenCalled();

    zapisDoPliku(plik)(stoi);
    zakoncz(reporter, 'failed');
    expect(raport).toHaveBeenCalledWith([stoi]);
    expect(wypisane()).toContain('RAPORT');
  });

  it('na koniec wypisuje zapytania skończone po ostatnim teście i usuwa plik', () => {
    const reporter = new WolneZapytania();
    zapisDoPliku(plik)(wolne);
    reporter.onEnd();
    expect(wypisane()).toContain('14102 ms');
    expect(existsSync(plik)).toBe(false);
  });

  it('wiersz w trakcie zapisu czeka na następny odczyt', () => {
    const nowe = czytnikPomiarow(plik);
    const wiersz = JSON.stringify(wolne);
    appendFileSync(plik, wiersz.slice(0, 20));
    expect(nowe()).toEqual([]);
    appendFileSync(plik, `${wiersz.slice(20)}\n`);
    expect(nowe()).toEqual([wolne]);
  });
});

it('#108: test ekranu czeka dłużej niż 15 s zapytania, a testów się nie ponawia', () => {
  expect(ustawienia.expect?.timeout).toBeGreaterThan(15_000);
  expect(ustawienia.timeout).toBeGreaterThan(ustawienia.expect!.timeout!);
  expect(ustawienia.retries).toBe(0);
});
