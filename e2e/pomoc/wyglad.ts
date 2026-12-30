/**
 * Wspólna kontrola wyglądu każdego ekranu (W-25/K1, K2, K3). Wywołanie przed pierwszym `goto`:
 *
 *   const sprawdz = pilnujWygladu(page, SERWIS);
 *   await page.goto('/');
 *   await sprawdz('/');
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

export interface Aplikacja {
  /** Szerokości okna, przy których nic nie może wychodzić poza ekran w poziomie. */
  szerokosci: number[];
  /** Obce serwery, z którymi strona może się łączyć. */
  dozwolone: string[];
}

export const SERWIS: Aplikacja = { szerokosci: [390], dozwolone: [] };
export const PANEL_ISKT: Aplikacja = { szerokosci: [], dozwolone: [] };
/** Office.js musi pochodzić z serwera Microsoftu. */
export const PANEL_WORDA: Aplikacja = { szerokosci: [320, 380], dozwolone: ['https://appsforoffice.microsoft.com'] };

/** Bez naruszeń WCAG 2.1 A i AA. */
async function bezNaruszen(page: Page, ekran: string) {
  // Fluent zmienia kolory przycisku płynnie, a axe w trakcie zmierzyłby kolor pośredni. Animacje bez końca pomijamy.
  await page.evaluate(() =>
    Promise.allSettled(
      document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Infinity).map((a) => a.finished),
    ).then(() => {}),
  );
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect.soft(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`), ekran).toEqual([]);
}

/** Nic nie wychodzi poza ekran w poziomie. Po sprawdzeniu okno wraca do poprzedniego rozmiaru. */
async function miesciSie(page: Page, ekran: string, szerokosci: number[]) {
  const rozmiar = page.viewportSize();
  for (const width of szerokosci) {
    await page.setViewportSize({ width, height: 800 });
    const wystajace = () =>
      page.evaluate((oczekiwana) => {
        const { clientWidth, scrollWidth } = document.documentElement;
        if (innerWidth !== oczekiwana) return [`okno ma jeszcze ${innerWidth} px`];
        if (scrollWidth <= clientWidth) return [];
        const elementy = [...document.body.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > clientWidth + 1);
        return [`strona ma ${scrollWidth} px`, ...elementy.slice(0, 5).map((e) => `${e.tagName} ${e.className}`)];
      }, width);
    await expect.configure({ soft: true }).poll(wystajace, { message: `${ekran}, ${width} px`, timeout: 2_000 }).toEqual([]);
  }
  if (rozmiar && szerokosci.length) await page.setViewportSize(rozmiar);
}

/** Tekst jest pisany czcionką z Redacty, a nie zastępczą z systemu. */
async function maCzcionke(page: Page, ekran: string) {
  const wczytane = () =>
    page.evaluate(() => [...document.fonts].some((f) => f.family.includes('Wix Madefor Text') && f.status === 'loaded'));
  await expect.configure({ soft: true }).poll(wczytane, { message: `czcionka: ${ekran}` }).toBe(true);
}

/** Od tej chwili zbiera połączenia strony i zwraca kontrolę ekranu, który jest właśnie otwarty. */
export function pilnujWygladu(page: Page, { szerokosci, dozwolone }: Aplikacja): (ekran: string) => Promise<void> {
  const wlasny = new URL(test.info().project.use.baseURL!).host;
  const obce = new Set<string>();
  const zapisz = (adres: string) => {
    const { protocol, host, origin } = new URL(adres);
    // data: i blob: nie wychodzą poza przeglądarkę.
    if (/^(https?|wss?):$/.test(protocol) && host !== wlasny && !dozwolone.includes(origin)) obce.add(adres);
  };
  page.on('request', (zadanie) => zapisz(zadanie.url()));
  page.on('websocket', (gniazdo) => zapisz(gniazdo.url()));

  return async (ekran) => {
    await maCzcionke(page, ekran);
    await bezNaruszen(page, ekran);
    await miesciSie(page, ekran, szerokosci);
    expect.soft([...obce], `połączenia z cudzymi serwerami: ${ekran}`).toEqual([]);
  };
}
