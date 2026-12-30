/** Strona główna i 404 (W-16/K2, K5, W-25/K1–K3). Zbudowany HTML sprawdza apps/www/src/strona/strona.test.ts. */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { pilnujWygladu, SERWIS } from './pomoc/wyglad.ts';

const SEKCJE = [
  ['Anonimizacja', 'Anonimizacja dokumentów: ukryj dane osób i firm'],
  ['Sprawdzanie dokumentów', 'Sprawdzanie dokumentów pod kątem RODO i AI Act'],
  ['Ochrona danych', 'Najpierw ukrywasz dane, dopiero potem coś wysyłasz'],
  ['Dla kogo', 'Komu pomaga Redacta?'],
  ['Pytania', 'Pytania o Redactę'],
] as const;

const menu = (page: Page) => page.getByRole('navigation', { name: 'Główna' });
const przyklad = (page: Page, name: string) => page.getByRole('group', { name, exact: true });
const przycisk = (gdzie: Locator, name: string) => gdzie.getByRole('button', { name, exact: true });

for (const width of [390, 1440]) {
  test(`${width} px: sekcje, menu do sekcji i logowania oraz stopka`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    for (const naglowek of ['Co to jest Redacta?', 'Jakie dokumenty sprawdzisz?', 'Po miesiącach nadal wiesz, kto sprawdził dokument']) {
      await expect(page.getByRole('heading', { level: 2, name: naglowek, exact: true })).toBeVisible();
    }
    for (const [pozycja, naglowek] of SEKCJE) {
      await menu(page).getByRole('link', { name: pozycja, exact: true }).click();
      await expect(page.getByRole('heading', { level: 2, name: naglowek, exact: true })).toBeInViewport();
    }

    const stopka = page.getByRole('contentinfo');
    for (const kolumna of ['Produkt', 'Ochrona danych', 'Dokumenty']) {
      await expect(stopka.getByRole('heading', { name: kolumna, exact: true })).toBeVisible();
    }
    await stopka.getByRole('link', { name: 'Polityka prywatności' }).click();
    await expect(page).toHaveURL('/informacja-o-danych');

    await page.goto('/');
    await stopka.getByRole('link', { name: 'Lista oczekujących', exact: true }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Zapisz się na listę oczekujących', exact: true })).toBeInViewport();
    await menu(page).getByRole('link', { name: 'Zaloguj się', exact: true }).click();
    await expect(page).toHaveURL('/logowanie');
  });
}

// Strona główna ma pełny nagłówek, a 404 prosty, ten sam co strony konta.
for (const adres of ['/', '/nie-ma-takiej-strony']) {
  test(`${adres}: „Przejdź do treści” omija nagłówek klawiszami Tab i Enter`, async ({ page, browserName }) => {
    // Safari na Macu pomija odnośniki przy samym Tab; w CI (Linux) nie.
    const tab = process.platform === 'darwin' && browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
    await page.goto(adres);
    const odnosnik = page.getByRole('link', { name: 'Przejdź do treści', exact: true });
    await expect(odnosnik).not.toBeInViewport();
    await page.keyboard.press(tab);
    await expect(odnosnik).toBeFocused();
    await expect(odnosnik).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
    await expect(odnosnik).not.toBeInViewport();
    await page.keyboard.press(tab);
    await expect(page.getByRole('main').locator(':focus')).toHaveCount(1);
  });
}

test('W-16/K2: anonimizacja myszą: wersje dokumentu i odznaczenie danych', async ({ page }) => {
  await page.goto('/');
  const p = przyklad(page, 'Przykład anonimizacji');
  await expect(p.getByText('OSOBA_1', { exact: true })).toBeVisible();
  await przycisk(p, 'Kopia do publikacji').click();
  await expect(p.getByText('dane osoby', { exact: true })).toBeVisible();
  await expect(p.getByText('OSOBA_1', { exact: true })).toHaveCount(0);
  await p.getByRole('checkbox', { name: /^Jan Testowy/ }).uncheck();
  await expect(p.getByText('Do ukrycia: 6 z 7')).toBeVisible();
  await expect(p.getByText('dane osoby', { exact: true })).toHaveCount(0);
  await przycisk(p, 'Oryginał').click();
  await expect(p.getByRole('heading', { name: 'Dane znalezione w dokumencie' })).toBeVisible();
  await expect(p.getByText('FIRMA_1', { exact: true })).toHaveCount(0);
});

test('W-16/K2: sprawdzanie myszą: zapis z dokumentu, wstawienie, komentarz i cofnięcie', async ({ page }) => {
  await page.goto('/');
  const p = przyklad(page, 'Przykład sprawdzania umowy');
  const wstawka = p.locator('ins').filter({ hasText: 'wyłącznie za uprzednią pisemną zgodą' });
  await p.getByRole('link', { name: 'Podmiot przetwarzający może korzystać z usług podwykonawców.' }).click();
  await expect(przycisk(p, 'Dalsze powierzenie Sprawdź treść')).toHaveAttribute('aria-expanded', 'true');
  await przycisk(p, 'Wstaw zapis').click();
  await expect(wstawka).toBeVisible();
  await expect(p.getByText('Do decyzji: 3')).toBeVisible();
  await przycisk(p, 'Cofnij').click();
  await expect(wstawka).toBeHidden();
  await przycisk(p, 'Dodaj komentarz').click();
  await expect(p.getByText('Komentarz: do przeglądu').filter({ visible: true })).toHaveCount(1);
});

test('W-16/K2: oba przykłady samą klawiaturą', async ({ page }) => {
  await page.goto('/');
  const a = przyklad(page, 'Przykład anonimizacji');
  await przycisk(a, 'Kopia do publikacji').focus();
  await page.keyboard.press('Enter');
  await expect(a.getByText('nazwa firmy', { exact: true })).toBeVisible();
  await a.getByRole('checkbox', { name: /^Przykładowe Systemy/ }).focus();
  await page.keyboard.press('Space');
  await expect(a.getByText('nazwa firmy', { exact: true })).toHaveCount(0);

  const s = przyklad(page, 'Przykład sprawdzania umowy');
  const luka = s.getByRole('link', { name: 'Tu brakuje zapisu o usunięciu lub zwrocie danych' });
  await przycisk(s, 'Wstaw zapis').focus();
  await page.keyboard.press('Enter');
  await expect(luka).toBeHidden();
  // Fokus przechodzi na przycisk, który zastąpił kliknięty.
  await expect(przycisk(s, 'Cofnij')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(luka).toBeVisible();
  await expect(przycisk(s, 'Wstaw zapis')).toBeFocused();
});

test('W-16/K2: pokaz obok nagłówka przełącza funkcje, ukrywa dane i wstawia zapis', async ({ page }) => {
  await page.goto('/');
  const p = przyklad(page, 'Pokaz dwóch funkcji Redacty');
  await przycisk(p, 'Ukryj dane').click();
  await expect(p.getByText('NIP_1', { exact: true })).toBeVisible();
  await przycisk(p, 'Przywróć dane').click();
  await expect(p.getByText('123-456-32-18')).toBeVisible();
  await przycisk(p, 'Sprawdzanie dokumentów').click();
  await przycisk(p, 'Wstaw zapis: Zgłaszanie naruszeń').click();
  await expect(p.getByText('Do decyzji: 1')).toBeVisible();
  await przycisk(p, 'Cofnij: Zgłaszanie naruszeń').click();
  await expect(p.getByText('Do decyzji: 2')).toBeVisible();
});

test('W-16/K2: bez skryptów widać całą treść i pierwszy widok przykładów', async ({ browser, baseURL }) => {
  const kontekst = await browser.newContext({ javaScriptEnabled: false, ignoreHTTPSErrors: true, baseURL });
  const page = await kontekst.newPage();
  await page.goto('/');
  for (const [, naglowek] of SEKCJE) await expect(page.getByRole('heading', { level: 2, name: naglowek, exact: true })).toBeVisible();
  await expect(przyklad(page, 'Pokaz dwóch funkcji Redacty').getByText('Znalezione dane: 5')).toBeVisible();
  await expect(przyklad(page, 'Przykład anonimizacji').getByText('OSOBA_1', { exact: true })).toBeVisible();
  const s = przyklad(page, 'Przykład sprawdzania umowy');
  await expect(s.getByText('Do decyzji: 4')).toBeVisible();
  await expect(s.getByText(/^Po zakończeniu usług Podmiot przetwarzający/).filter({ visible: true })).toHaveCount(1);
  const pytanie = page.getByText('Czy Redacta zastępuje prawnika?');
  await pytanie.click();
  await expect(page.getByText(/^Nie\. Redacta wskazuje braki i ryzyka/)).toBeVisible();
  await kontekst.close();
});

test('W-16/K5: nieistniejący adres daje 404 i stronę z odnośnikami dalej', async ({ page }) => {
  const sprawdz = pilnujWygladu(page, SERWIS);
  expect((await page.goto('/nie-ma-takiej-strony'))?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1, name: 'Nie ma takiej strony', exact: true })).toBeVisible();
  await expect(page.getByText('Adres mógł się zmienić albo ma literówkę.')).toBeVisible();
  await sprawdz('404');
  const tresc = page.getByRole('main');
  await expect(tresc.getByRole('link', { name: 'Zaloguj się do konta' })).toHaveAttribute('href', '/logowanie');
  await tresc.getByRole('link', { name: 'Strona główna' }).click();
  await expect(page).toHaveURL('/');
});

test('W-25/K1, K2, K3: strona główna w pierwszym widoku i po zmianach w przykładach', async ({ page }) => {
  test.setTimeout(60_000);
  const sprawdz = pilnujWygladu(page, SERWIS);
  await page.goto('/');
  await sprawdz('/');

  const a = przyklad(page, 'Przykład anonimizacji');
  await a.getByRole('checkbox', { name: /^ul\. Wzorcowa/ }).uncheck();
  await przycisk(a, 'Kopia do publikacji').click();
  const s = przyklad(page, 'Przykład sprawdzania umowy');
  await przycisk(s, 'Wstaw zapis').click();
  await s.getByRole('link', { name: /^Kopie zapasowe/ }).click();
  await przycisk(s, 'Dodaj komentarz').click();
  await s.getByRole('link', { name: /w rozsądnym terminie/ }).click();
  await przycisk(s, 'Wstaw zapis').click();
  const p = przyklad(page, 'Pokaz dwóch funkcji Redacty');
  await przycisk(p, 'Sprawdzanie dokumentów').click();
  await przycisk(p, 'Wstaw zapis: Dalsze powierzenie').click();
  await sprawdz('/, po zmianach');

  await przycisk(a, 'Oryginał').click();
  await sprawdz('/, oryginał');
});
