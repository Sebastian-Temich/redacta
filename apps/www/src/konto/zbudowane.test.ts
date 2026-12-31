/** Ekrany konta po zbudowaniu (W-17/K1, K2, K4), bez przeglądarki. */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from 'astro';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const FORMULARZE = [
  'rejestracja', 'potwierdz', 'logowanie', 'haslo', 'haslo/nowe', 'dostep/demo', 'dostep/organizacja', 'zapis/potwierdz',
  'zapis/wypisz',
];
const STRONY = [...FORMULARZE, 'dostep', 'konto', 'instalacja', 'regulamin', 'informacja-o-danych'];
/** Tryb demo dla osoby wprowadza W-22, a krok 2 rejestracji #74; pozostałe strony nadal o nim nie mówią. */
const Z_DEMO = ['rejestracja', 'dostep', 'dostep/demo', 'dostep/organizacja', 'konto', 'regulamin', 'informacja-o-danych'];

const wynik = mkdtempSync(path.join(tmpdir(), 'redacta-www-'));
const html = (strona: string) => readFileSync(path.join(wynik, `${strona}.html`), 'utf8');
/** Wszystko, co można przeczytać, razem z atrybutami i ukrytymi stanami, ale bez kodu skryptów i stylów. */
const tresc = (strona: string) => html(strona).replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');
const ile = (tekst: string, wzor: RegExp) => [...tekst.matchAll(wzor)].length;

beforeAll(async () => {
  await build({ root: path.resolve(import.meta.dirname, '../..'), outDir: wynik, logLevel: 'error' });
}, 120_000);
afterAll(() => rmSync(wynik, { recursive: true, force: true }));

describe.each(STRONY)('/%s', (strona) => {
  it('W-17/K1: ma nagłówek z logo, jeden h1 i stopkę z trzema odnośnikami', () => {
    const t = tresc(strona);
    expect(ile(t, /<h1\b/g)).toBe(1);
    expect(t).toMatch(/<header\b[\s\S]*alt="Redacta, strona główna"[\s\S]*<\/header>/);
    const stopka = /<footer\b[\s\S]*<\/footer>/.exec(t)?.[0] ?? '';
    for (const adres of ['/regulamin', '/informacja-o-danych', '/']) expect(stopka).toContain(`href="${adres}"`);
  });

  it('„Przejdź do treści” stoi przed nagłówkiem i prowadzi do main, które przyjmuje fokus', () => {
    const t = tresc(strona);
    expect(t).toMatch(/<body\b[^>]*>\s*<a\b[^>]*href="#tresc"[^>]*>Przejdź do treści<\/a>\s*<header\b/);
    expect(t).toMatch(/<main id="tresc" tabindex="-1">/);
    expect(ile(t, /id="tresc"/g)).toBe(1);
  });

  it('W-17/K4: nie wspomina o anonimizacji, ocenie AI ani sklepie, a o demo tylko tam, gdzie wprowadza je W-22', () => {
    expect(tresc(strona)).not.toMatch(/anonimiz|\bAI\b|sztuczn\w+ inteligencj|marketplace|appsource|sklep/i);
    if (!Z_DEMO.includes(strona)) expect(tresc(strona)).not.toMatch(/\bdemo\b/i);
  });
});

it.each(STRONY)('/%s: odnośnik nie skleja się z poprzednim zdaniem', (strona) => {
  expect(tresc(strona)).not.toMatch(/[.?!:,]<a\b|<\/label>\(/);
});

it('W-22: konto i wybór prowadzą do demo i prośby, a zgoda do punktu regulaminu', () => {
  for (const strona of ['dostep', 'konto']) {
    for (const adres of ['/dostep/organizacja', '/dostep/demo']) expect(tresc(strona), strona).toContain(`href="${adres}"`);
  }
  expect(tresc('dostep/demo')).toContain('href="/regulamin#demo"');
  expect(tresc('regulamin')).toContain('<section id="demo">');
  expect(ile(tresc('dostep/demo'), /type="checkbox"/g)).toBe(3);
});

it.each([...FORMULARZE, 'dostep', 'instalacja'])('W-17/K1: /%s ma opis i białą kartę na zielonym tle', (strona) => {
  expect(tresc(strona)).toMatch(/class="plansza"[\s\S]*class="opis"[\s\S]*<h1\b[\s\S]*class="karta"/);
});

it('W-17/K2: konto prowadzi do instrukcji, która ma kroki z plikiem od ISKT i żadnego obcego adresu', () => {
  expect(tresc('konto')).toMatch(/href="\/instalacja"[^>]*>\s*Jak zainstalować Redactę w Wordzie\s*</);
  const t = tresc('instalacja');
  expect(ile(t, /<li\b/g)).toBeGreaterThanOrEqual(4);
  expect(t).toContain('od ISKT');
  expect(t).not.toMatch(/href="(https?:)?\/\//);
});

it.each([
  ['instalacja', 'Na wstążce otwórz kartę „Redacta” i wybierz „Sprawdź dokument”.'],
  ['konto', 'Na wstążce wybierz kartę „Redacta”, a potem „Sprawdź dokument”.'],
])('#112: /%s podaje nazwę przycisku ze wstążki Worda', (strona, krok) => {
  expect(tresc(strona)).toContain(krok);
});

it.each(['regulamin', 'informacja-o-danych'])('/%s: Wersja robocza, a spis treści prowadzi do istniejących punktów', (strona) => {
  const t = tresc(strona);
  expect(t).toContain('Wersja robocza');
  const cele = [...t.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]!);
  expect(cele.length).toBeGreaterThanOrEqual(5);
  for (const cel of cele) expect(ile(t, new RegExp(`id="${cel}"`, 'g')), cel).toBe(1);
  expect(t).not.toMatch(/\[[^\]]*(prawnik|adres)[^\]]*\]/);
});
