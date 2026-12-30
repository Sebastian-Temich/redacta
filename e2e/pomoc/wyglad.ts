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
  /** Przy tych samych szerokościach żadne dwa widoczne bloki tekstu nie mogą na siebie nachodzić (#74). */
  bezNakladania?: boolean;
}

export const SERWIS: Aplikacja = { szerokosci: [390], dozwolone: [] };
export const PANEL_ISKT: Aplikacja = { szerokosci: [], dozwolone: [] };
/** Office.js musi pochodzić z serwera Microsoftu. */
export const PANEL_WORDA: Aplikacja = {
  szerokosci: [320, 380], dozwolone: ['https://appsforoffice.microsoft.com'], bezNakladania: true,
};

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

/** Pary bloków, których wiersze tekstu nachodzą na siebie. Porównuje położenie samych liter, a nie ramek elementów. */
const nakladajaceSie = (page: Page) =>
  page.evaluate(() => {
    /** Najbliższy przodek, który sam układa wiersze; tekst w `strong` albo `a` należy do swojego akapitu. */
    const blokZ = (e: Element): Element =>
      /^(inline|contents)$/.test(getComputedStyle(e).display) && e.parentElement ? blokZ(e.parentElement) : e;
    /** Przyklejony pasek celowo zasłania przewijaną treść, więc porównujemy go tylko z nim samym. */
    const warstwaZ = (e: Element | null): Element | null =>
      !e || /^(sticky|fixed)$/.test(getComputedStyle(e).position) ? e : warstwaZ(e.parentElement);
    /** Tekst tylko dla czytnika ekranu jest przycięty do zera. */
    const przyciety = (e: Element | null): boolean =>
      e !== null && (getComputedStyle(e).clipPath !== 'none' || przyciety(e.parentElement));

    const wiersze: { blok: Element; warstwa: Element | null; r: DOMRect }[] = [];
    const teksty = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (teksty.nextNode()) {
      const wezel = teksty.currentNode;
      const rodzic = wezel.parentElement!;
      if (!wezel.textContent?.trim() || rodzic.closest('script, style, option, textarea')) continue;
      if (getComputedStyle(rodzic).visibility !== 'visible' || przyciety(rodzic)) continue;
      const zakres = document.createRange();
      zakres.selectNodeContents(wezel);
      for (const r of zakres.getClientRects()) wiersze.push({ blok: blokZ(rodzic), warstwa: warstwaZ(rodzic), r });
    }
    // Litery mają zapas nad i pod sobą, więc zetknięcie do 2 px nie jest jeszcze nałożeniem.
    const ZAPAS = 2;
    const opis = (e: Element) => `„${e.textContent!.trim().slice(0, 40)}”`;
    const pary = new Set<string>();
    wiersze.forEach((a, i) => {
      for (const b of wiersze.slice(i + 1)) {
        if (a.blok === b.blok || a.warstwa !== b.warstwa) continue;
        const wPoziomie = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const wPionie = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (wPoziomie > ZAPAS && wPionie > ZAPAS) pary.add(`${opis(a.blok)} i ${opis(b.blok)}`);
      }
    });
    return [...pary].slice(0, 5);
  });

/**
 * Nic nie wychodzi poza ekran w poziomie, a z `bezNakladania` także żaden tekst nie leży na innym. Po sprawdzeniu okno
 * wraca do poprzedniego rozmiaru.
 */
async function miesciSie(page: Page, ekran: string, szerokosci: number[], bezNakladania: boolean) {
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
    if (!bezNakladania) continue;
    await expect
      .configure({ soft: true })
      .poll(() => nakladajaceSie(page), { message: `nachodzące teksty: ${ekran}, ${width} px`, timeout: 2_000 })
      .toEqual([]);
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
export function pilnujWygladu(
  page: Page,
  { szerokosci, dozwolone, bezNakladania = false }: Aplikacja,
): (ekran: string) => Promise<void> {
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
    await miesciSie(page, ekran, szerokosci, bezNakladania);
    expect.soft([...obce], `połączenia z cudzymi serwerami: ${ekran}`).toEqual([]);
  };
}
