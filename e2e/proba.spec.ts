import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { otworzWAtrapieWorda } from './atrapy/word.ts';

// Drugi serwer z playwright.config.ts: `pnpm dev`, czyli tryb deweloperski.
const DEV = 'https://localhost:3444';
const NAGLOWEK = 'Próba możliwości Worda';

test.skip(Boolean(process.env.BASE_URL), 'Ekran jest tylko w trybie deweloperskim, którego nie ma pod BASE_URL.');

const manifest = readFileSync(path.join(import.meta.dirname, '../apps/panel/manifest/redacta.xml'), 'utf8');

/** Adres, który otwiera przycisk o danej etykiecie na karcie Redacta. */
function adresPrzycisku(etykieta: string): string {
  const zasob = (id: string | undefined) =>
    new RegExp(`<bt:\\w+ id="${id?.replace('.', '\\.')}" DefaultValue="([^"]*)"`).exec(manifest)?.[1];
  const karta = /<CustomTab [\s\S]*<\/CustomTab>/.exec(manifest)?.[0] ?? '';
  const przycisk = [...karta.matchAll(/<Control [\s\S]*?<\/Control>/g)]
    .map(([p]) => p)
    .find((p) => zasob(/<Label resid="([^"]+)"/.exec(p)?.[1]) === etykieta);
  return zasob(/<SourceLocation resid="([^"]+)"/.exec(przycisk ?? '')?.[1]) ?? '';
}

const proba = (page: Page, nazwa: string) => page.getByRole('listitem', { name: nazwa, exact: true });

async function uruchom(page: Page, nazwa: string) {
  await proba(page, nazwa).getByRole('button', { name: 'Uruchom' }).click();
}

test('przycisk Próba z karty Redacta otwiera ekran próby, a adres /panel/#/proba ten sam ekran', async ({ page }) => {
  await otworzWAtrapieWorda(page);
  const adres = new URL(adresPrzycisku('Próba'));
  await page.goto(`${DEV}${adres.pathname}${adres.search}`);
  await expect(page.getByRole('heading', { level: 1, name: NAGLOWEK })).toBeVisible();

  await page.goto(`${DEV}/panel/#/proba`);
  await expect(page.getByRole('heading', { level: 1, name: NAGLOWEK })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Próba' })).toHaveAttribute('aria-current', 'page');
});

test('w zwykłym buildzie nie ma ekranu Próba ani pozycji w nawigacji', async ({ page }) => {
  for (const adres of ['/panel/#/proba', '/panel/?ekran=proba']) {
    await page.goto(adres);
    await expect(page.getByRole('heading', { level: 1, name: 'Zaloguj się do Redacty' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Próba' })).toHaveCount(0);
  }
});

test('próby zapisują wyniki w tabeli, która przetrwa ponowne otwarcie panelu', async ({ page }) => {
  await otworzWAtrapieWorda(page);
  await page.goto(`${DEV}/panel/#/proba`);
  const tabela = page.getByRole('textbox', { name: 'Tabela wyników' });

  await uruchom(page, 'Połączenie z iMakiem');
  await expect(proba(page, 'Połączenie z iMakiem').getByRole('status')).toContainText('działa');

  await uruchom(page, 'Odczyt dokumentu');
  await expect(proba(page, 'Odczyt dokumentu').getByRole('status')).toContainText(/czas: .*pominięte: .*przypisy dolne/);

  await uruchom(page, 'Wstawienie śledzonej zmiany');
  await proba(page, 'Wstawienie śledzonej zmiany').getByRole('button', { name: 'Tak' }).click();
  await uruchom(page, 'Cofnięcie śledzonej zmiany');
  await proba(page, 'Cofnięcie śledzonej zmiany').getByRole('button', { name: 'Nie' }).click();

  await uruchom(page, 'Sesja po ponownym uruchomieniu');
  await expect(proba(page, 'Sesja po ponownym uruchomieniu').getByRole('status')).toContainText('Znacznik zapisany');
  await page.reload();
  await uruchom(page, 'Sesja po ponownym uruchomieniu');
  await expect(proba(page, 'Sesja po ponownym uruchomieniu').getByRole('status')).toContainText('panel pamięta');

  await expect(tabela).toHaveValue(/\| Word w przeglądarce \| 16\.0\.przyklad .*\| Połączenie z iMakiem \| działa \|/);
  await expect(tabela).toHaveValue(/\| Wstawienie śledzonej zmiany \| działa \|/);
  await expect(tabela).toHaveValue(/\| Cofnięcie śledzonej zmiany \| błąd \| brak_skutku: /);
  await expect(tabela).toHaveValue(/\| Word na Macu \| - \| - \| wszystkie próby \| niesprawdzone \|/);
});

test('sesja: gdy pamięć panelu zniknęła, odpowiedź „Tak” zapisuje w tabeli błąd sesja_utracona', async ({ page }) => {
  await otworzWAtrapieWorda(page);
  await page.goto(`${DEV}/panel/#/proba`);
  const sesja = proba(page, 'Sesja po ponownym uruchomieniu');

  await uruchom(page, 'Sesja po ponownym uruchomieniu');
  await sesja.getByRole('button', { name: 'Nie' }).click();
  await expect(sesja.getByRole('button', { name: 'Tak' })).toHaveCount(0);
  await expect(sesja.getByRole('status')).toContainText('Znacznik zapisany');

  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await uruchom(page, 'Sesja po ponownym uruchomieniu');
  await sesja.getByRole('button', { name: 'Tak' }).click();
  await expect(sesja.getByRole('status')).toContainText('sesja_utracona');
  await expect(page.getByRole('textbox', { name: 'Tabela wyników' })).toHaveValue(
    /\| Sesja po ponownym uruchomieniu \| błąd \| sesja_utracona: /,
  );
});

test('sesja: „Nie” po odczytaniu znacznika prosi o powtórzenie i zostawia „niesprawdzone”', async ({ page }) => {
  await otworzWAtrapieWorda(page);
  await page.goto(`${DEV}/panel/#/proba`);
  const sesja = proba(page, 'Sesja po ponownym uruchomieniu');
  await uruchom(page, 'Sesja po ponownym uruchomieniu');
  await expect(sesja.getByRole('status')).toContainText('Znacznik zapisany');
  await page.reload();
  await uruchom(page, 'Sesja po ponownym uruchomieniu');
  await expect(sesja.getByRole('status')).toContainText('panel pamięta');
  await sesja.getByRole('button', { name: 'Nie' }).click();
  await expect(sesja.getByRole('status')).toContainText('jeszcze raz');
  await expect(page.getByRole('textbox', { name: 'Tabela wyników' })).toHaveValue(
    /\| Sesja po ponownym uruchomieniu \| niesprawdzone \|/,
  );
});

test('panel pobiera PDF na komputer', async ({ page }) => {
  await otworzWAtrapieWorda(page);
  await page.goto(`${DEV}/panel/#/proba`);
  const pobranie = page.waitForEvent('download');
  await uruchom(page, 'Pobranie pliku PDF z panelu');
  const plik = await pobranie;
  expect(plik.suggestedFilename()).toBe('redacta-proba.pdf');
  expect(readFileSync(await plik.path()).subarray(0, 5).toString()).toBe('%PDF-');
});

test('podwójne kliknięcie wstawia zapis raz', async ({ page }) => {
  await otworzWAtrapieWorda(page);
  await page.goto(`${DEV}/panel/#/proba`);
  await proba(page, 'Wstawienie śledzonej zmiany').getByRole('button', { name: 'Uruchom' }).dblclick();
  await expect(proba(page, 'Wstawienie śledzonej zmiany').getByRole('status')).not.toContainText('niesprawdzone');
  const liczba = await page.evaluate(() => {
    const { akapity } = (globalThis as unknown as { atrapaWorda: { akapity: string[] } }).atrapaWorda;
    return akapity.join('\n').split('Zapis próbny Redacty').length - 1;
  });
  expect(liczba).toBe(1);
});
