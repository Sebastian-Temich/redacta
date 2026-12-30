/** Pięć poradników (W-16/K1, W-25/K1–K4). Teksty i dane strukturalne: apps/www/src/seo/zbudowane.test.ts. */
import { expect, test, type Page } from '@playwright/test';
import { pilnujWygladu, SERWIS } from './pomoc/wyglad.ts';

const PORADNIKI = [
  { adres: '/anonimizacja-dokumentow-bip', menu: 'Anonimizacja BIP', stopka: 'Anonimizacja w BIP', h1: 'Jak zanonimizować dokument przed publikacją w BIP?' },
  { adres: '/sprawdzenie-dokumentu-rodo-ai-act', menu: 'Dokument a RODO i AI', stopka: 'Dokument a RODO i AI Act', h1: 'Jak sprawdzić dokument pod kątem RODO i AI Act?' },
  { adres: '/umowa-powierzenia-rodo', menu: 'Umowa powierzenia', stopka: 'Umowa powierzenia RODO', h1: 'Co musi zawierać umowa powierzenia danych osobowych?' },
  { adres: '/klauzula-informacyjna-rodo', menu: 'Klauzula informacyjna', stopka: 'Klauzula informacyjna', h1: 'Co musi zawierać klauzula informacyjna RODO?' },
  { adres: '/polityka-korzystania-z-ai', menu: 'Polityka AI', stopka: 'Polityka korzystania z AI', h1: 'Co powinna zawierać polityka korzystania z AI?' },
];

const menu = (page: Page) => page.getByRole('navigation', { name: 'Główna' });
const naglowek = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });

for (const width of [390, 1440]) {
  test(`W-16/K1, ${width} px: ze strony głównej stopką do poradnika, menu do pozostałych i do logowania`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const { adres, stopka, h1 } of PORADNIKI) {
      await page.goto('/');
      await page.getByRole('contentinfo').getByRole('link', { name: stopka, exact: true }).click();
      await expect(page).toHaveURL(adres);
      await expect(naglowek(page, h1)).toBeVisible();
    }
    for (const p of PORADNIKI) {
      await menu(page).getByRole('link', { name: p.menu, exact: true }).click();
      await expect(page).toHaveURL(p.adres);
      await expect(naglowek(page, p.h1)).toBeVisible();
      await expect(menu(page).locator('[aria-current]')).toHaveText(p.menu);
    }
    await menu(page).getByRole('link', { name: 'Zaloguj się', exact: true }).click();
    await expect(page).toHaveURL('/logowanie');
  });
}

test('W-16/K1: żaden odnośnik wewnętrzny dostępny ze strony głównej nie prowadzi do 404', async ({ page }) => {
  test.setTimeout(60_000);
  const doSprawdzenia = ['/'];
  const sprawdzone = new Set<string>();
  while (doSprawdzenia.length) {
    const sciezka = doSprawdzenia.shift()!;
    if (sprawdzone.has(sciezka)) continue;
    sprawdzone.add(sciezka);
    const odpowiedz = await page.request.get(sciezka);
    expect.soft(odpowiedz.status(), sciezka).toBe(200);
    const { odnosniki, kotwice } = await page.evaluate(
      ({ html, baza }) => {
        const d = new DOMParser().parseFromString(html, 'text/html');
        const adresy = [...d.querySelectorAll('a[href]')].map((a) => new URL(a.getAttribute('href')!, baza));
        return {
          odnosniki: adresy.filter((a) => a.origin === new URL(baza).origin).map((a) => a.pathname),
          kotwice: adresy
            .filter((a) => a.href.startsWith(`${baza}#`) && !d.getElementById(a.hash.slice(1)))
            .map((a) => a.hash),
        };
      },
      { html: await odpowiedz.text(), baza: new URL(sciezka, test.info().project.use.baseURL).href },
    );
    expect.soft(kotwice, `brakujące sekcje: ${sciezka}`).toEqual([]);
    doSprawdzenia.push(...odnosniki);
  }
  expect([...sprawdzone]).toEqual(expect.arrayContaining(['/logowanie', ...PORADNIKI.map((p) => p.adres)]));
});

for (const { adres, h1 } of PORADNIKI) {
  test(`W-25/K1, K2, K3: ${adres}`, async ({ page }) => {
    const sprawdz = pilnujWygladu(page, SERWIS);
    await page.goto(adres);
    await expect(naglowek(page, h1)).toBeVisible();
    await sprawdz(adres);
    // Pierwsze pytanie jest otwarte od początku.
    for (const pytanie of (await page.locator('#pytania summary').all()).slice(1)) await pytanie.click();
    await expect(page.locator('#pytania details:not([open])')).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 800 });
    await sprawdz(`${adres}, 390 px, otwarte pytania`);
  });
}

test('W-25/K4: poradnik bez skryptów pokazuje treść i otwiera odpowiedzi', async ({ browser, baseURL }) => {
  const kontekst = await browser.newContext({ javaScriptEnabled: false, ignoreHTTPSErrors: true, baseURL });
  const page = await kontekst.newPage();
  await page.goto('/umowa-powierzenia-rodo');
  await expect(page.getByRole('rowheader', { name: 'Udokumentowane polecenie', exact: true })).toBeVisible();
  await page.getByText('Jaka kara grozi za brak umowy powierzenia?').click();
  await expect(page.getByText('Za naruszenie art. 28 RODO grozi kara')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ustawa o ochronie danych osobowych, art. 102' })).toBeVisible();
  await kontekst.close();
});
