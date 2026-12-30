/** Droga od ekranu startowego panelu do wyniku (W-18) i fikcyjne listy, wspólne dla testów panelu Worda. */
import { spawnSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';
import type { Sql } from 'postgres';

export const START = 'Co chcesz zrobić z tym dokumentem?';
export const WYBOR = 'Jak sprawdzić ten dokument?';
export const WYNIK = 'Wynik sprawdzenia';
export const PRZEGLAD = 'Przegląd RODO i AI Act';

const dane = (plik: string) =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, '../../packages/silnik/dane', plik), 'utf8')) as object;
/** Lista „Umowa powierzenia” z rozpoznawaniem po tytule. Zastępuje punkt przeglądu „Opiekun księgi” (W-18/R6). */
export const TRESC_LISTY = JSON.stringify({
  ...dane('lista-przykladowa.json'),
  rozpoznanie: {
    tytul: ['umowa powierzenia', 'umowa o powierzenie', 'powierzenie przetwarzania'],
    tresc: ['podmiot przetwarzający', 'dalsze powierzenie', 'administrator powierza'],
  },
  zastepuje: ['przyklad-opiekun'],
});

const nowyNumer = () => `${randomInt(1000, 10_000)}.${randomInt(0, 10_000)}`;

/** Przeglądy i umowy najmu wydane w tym pliku testów. Baza jest wspólna, więc po teście wycofuje je `wycofajPrzeglad`. */
const wydane: string[] = [];
/** Druga lista szczegółowa, rozpoznawana po tytule (W-18/K14). Zwraca jej identyfikator do licencji. */
export async function wydajNajem(sql: Sql): Promise<string> {
  await sql`insert into redacta.listy (id, nazwa) values ('e2e_umowa_najmu', 'Umowa najmu') on conflict do nothing`;
  const tresc = JSON.stringify({ ...dane('lista-przykladowa.json'), rozpoznanie: { tytul: ['umowa najmu'], tresc: [] } });
  const [w] = await sql<{ id: string }[]>`
    insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
    values ('e2e_umowa_najmu', ${nowyNumer()}, 'opublikowana', ${tresc}::text::jsonb, now()) returning id`;
  wydane.push(w!.id);
  return 'e2e_umowa_najmu';
}
/** Publikuje przegląd ogólny o klubie sportowym. Samej listy nie da się usunąć, a może być tylko jedna. */
export async function wydajPrzeglad(sql: Sql): Promise<string> {
  await sql`insert into redacta.listy (id, nazwa, rodzaj) values ('przeglad_ogolny', 'Przegląd ogólny', 'ogolna')
            on conflict do nothing`;
  const numer = nowyNumer();
  const [w] = await sql<{ id: string }[]>`
    insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
    select id, ${numer}, 'opublikowana', ${JSON.stringify(dane('lista-ogolna-przykladowa.json'))}::text::jsonb, now()
    from redacta.listy where rodzaj = 'ogolna' returning id`;
  wydane.push(w!.id);
  return numer;
}
export async function wycofajPrzeglad(sql: Sql) {
  if (wydane.length === 0) return;
  await sql`update redacta.wersje_list set stan = 'wycofana' where stan = 'opublikowana' and id in ${sql(wydane.splice(0))}`;
}

/** Logi wszystkich kontenerów lokalnego Supabase tego projektu. */
export function logi(): string {
  const { stdout } = spawnSync('docker', ['ps', '--filter', 'name=_redacta', '--format', '{{.Names}}'], { encoding: 'utf8' });
  const kontenery = stdout.split('\n').filter(Boolean);
  expect(kontenery).toContain('supabase_edge_runtime_redacta');
  return kontenery
    .map((k) => {
      const l = spawnSync('docker', ['logs', '--since', '10m', k], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
      expect(l.status, k).toBe(0);
      return l.stdout + l.stderr;
    })
    .join('\n');
}

const naglowek = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
export const opcja = (page: Page, nazwa: 'Ogólnie' | 'Szczegółowo') =>
  page.getByRole('radio', { name: new RegExp(`^${nazwa}`) });
export const rodzaj = (page: Page) => page.getByRole('combobox', { name: 'Rodzaj dokumentu' });
export const przyciskSprawdz = (page: Page) => page.getByRole('main').getByRole('button', { name: 'Sprawdź', exact: true });
/** Część wyniku: nazwa listy szczegółowej albo `PRZEGLAD`. */
export const czesc = (page: Page, nazwa: string) => page.getByRole('region', { name: nazwa, exact: true });

/** Od ekranu startowego do wyboru sposobu. */
export async function otworzWybor(page: Page) {
  await expect(naglowek(page, START)).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Sprawdź dokument', exact: true }).click();
  await expect(naglowek(page, WYBOR)).toBeVisible();
}

/** Wybór klawiaturą, także opcji już zaznaczonej przez podpowiedź. */
export async function zaznacz(page: Page, nazwa: 'Ogólnie' | 'Szczegółowo') {
  await expect(opcja(page, nazwa)).toBeEnabled();
  await opcja(page, nazwa).focus();
  await page.keyboard.press('Space');
  await expect(opcja(page, nazwa)).toBeChecked();
}

/** Wybiera rodzaj ręcznie, więc działa też dla dokumentu i listy bez rozpoznawania. */
export async function wybierzUmowe(page: Page, lista = 'Umowa powierzenia') {
  await zaznacz(page, 'Szczegółowo');
  await rodzaj(page).selectOption({ label: lista });
}

/** Rozwija grupy wyniku, żeby było widać każdy punkt. Panel pamięta to do następnego sprawdzenia. */
export async function rozwin(page: Page) {
  for (const name of [/^Pozostałe zapisy: \d+$/, /^Pokaż wszystkie ?: /]) {
    const zwiniete = page.getByRole('button', { name, expanded: false });
    while ((await zwiniete.count()) > 0) await zwiniete.first().click();
  }
}

/** Bez opublikowanej listy ekran wyboru też działa: podaje jej nazwę w wyjaśnieniu, że jest niedostępna. */
export async function widacWybor(page: Page) {
  await otworzWybor(page);
  await expect(page.getByRole('radiogroup', { name: WYBOR })).toBeVisible();
  await expect(page.getByRole('main')).toContainText(/umowa powierzenia/i);
}
/** Logo w nagłówku prowadzi na ekran startowy. */
export async function wrocNaStart(page: Page) {
  await page.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: /^Redacta/ }).click();
  await expect(naglowek(page, START)).toBeVisible();
}

/** Zdanie o brakach pod nazwą listy. */
export const braki = (page: Page, ile: number) =>
  expect(czesc(page, 'Umowa powierzenia').getByText(`Brakuje ${ile} ${ile === 1 ? 'zapisu' : 'zapisów'}`, { exact: true })).toBeVisible();

/** Od ekranu startowego do wyniku na liście „Umowa powierzenia”, z rozwiniętymi grupami. */
export async function sprawdzUmowe(page: Page, ile = 2) {
  await otworzWybor(page);
  await wybierzUmowe(page);
  await przyciskSprawdz(page).click();
  await expect(naglowek(page, WYNIK)).toBeVisible();
  await braki(page, ile);
  await rozwin(page);
}
