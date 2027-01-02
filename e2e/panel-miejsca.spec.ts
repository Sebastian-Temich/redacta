/** Niedokończone miejsca w panelu Worda (W-27) przez prawdziwe API i lokalną bazę. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import postgres from 'postgres';
import { akapit, bieg, plikDocx, zdanie } from '../apps/panel/src/odczyt/plikTestowy.ts';
import { tekstStron } from '../apps/panel/src/raport/tekstPdf.ts';
import { logi, sprawdzUmowe, wrocNaStart } from './atrapy/sprawdzenie.ts';
import { otworzWAtrapieWorda } from './atrapy/word.ts';

// Testy zakładają organizacje i wersje list w lokalnej bazie, więc nie działają na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const AUTH = 'http://127.0.0.1:55621/auth/v1';
const HASLO = 'przykladowe-haslo-1';
const NARUSZENIA = 'Termin zgłaszania naruszeń';
const dane = (plik: string) => readFileSync(path.join(import.meta.dirname, '../packages/silnik/dane', plik), 'utf8');
const TRESC = dane('lista-przykladowa.json');
/** Wzór z nawiasem „[liczba]”. */
const WZOR = (JSON.parse(TRESC) as { punkty: { id: string; wzor?: string }[] }).punkty.find((p) => p.id === 'naruszenia')!.wzor!;
/** Fikcyjna umowa z 2 brakami (naruszenia i audyt), bez niedokończonych miejsc. */
const AKAPITY = (JSON.parse(dane('umowa-przykladowa-2-dwa-braki.json')) as { tekst: string }).tekst.split('\n');

const sql = postgres({
  host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres', max: 1,
  onnotice: () => {},
});

/** Wersje wydane przez ten plik. Baza jest wspólna, więc po teście są wycofywane. */
const wydane: string[] = [];
async function wydaj() {
  const numer = `${randomInt(1000, 10_000)}.${randomInt(0, 10_000)}`;
  await sql`insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
            values ('umowa_powierzenia', ${numer}, 'opublikowana', ${TRESC}::text::jsonb, now())`;
  wydane.push(numer);
}

test.beforeAll(async ({ request }) => {
  // Pierwsze wywołanie funkcji pobiera jej zależności.
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
});
test.afterEach(async () => {
  if (wydane.length) {
    await sql`update redacta.wersje_list set stan = 'wycofana'
              where lista_id = 'umowa_powierzenia' and stan = 'opublikowana' and numer in ${sql(wydane.splice(0))}`;
  }
  const wynik = test.info();
  if (!process.env.CI || wynik.status === wynik.expectedStatus) return;
  const { stdout, stderr } = spawnSync('docker', ['logs', '--tail', '60', 'supabase_edge_runtime_redacta'], { encoding: 'utf8' });
  console.log(`Log funkcji API:\n${stdout}\n${stderr}`);
});
test.afterAll(() => sql.end());

let klucz = '';
function kluczSystemowy(): string {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) return process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (klucz) return klucz;
  const stan = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  klucz = /^SERVICE_ROLE_KEY="?([^"\n]+)"?$/m.exec(stan)?.[1] ?? '';
  if (!klucz) throw new Error('supabase status nie podaje SERVICE_ROLE_KEY');
  return klucz;
}

/** Losowy NIP z poprawną cyfrą kontrolną: baza jest wspólna dla obu przeglądarek. */
function losowyNip(): string {
  for (;;) {
    const cyfry = Array.from({ length: 9 }, () => randomInt(1, 10));
    const kontrolna = [6, 5, 7, 2, 3, 4, 5, 6, 7].reduce((s, w, i) => s + w * cyfry[i]!, 0) % 11;
    if (kontrolna < 10) return [...cyfry, kontrolna].join('');
  }
}

const przycisk = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true });
const przejdz = (page: Page, numer: number) => przycisk(page, `Pokaż w dokumencie: niedokończone miejsce ${numer}`);
const sekcja = (page: Page, ile: number) => page.getByRole('region', { name: `Niedokończone miejsca: ${ile}`, exact: true });
const naPakiet = (tresc: string) => Buffer.from(plikDocx(tresc)).toString('base64');

interface Word {
  akapity: string[];
  pakiet: string;
  zmiany: { text: string }[];
  kursor: { akapit: number; start: number; dlugosc: number };
  zapisy: string[];
}
type Okno = { atrapaWorda: Word };
const word = (page: Page) =>
  page.evaluate(() => {
    const { akapity, zmiany, kursor, zapisy } = (globalThis as unknown as Okno).atrapaWorda;
    return { akapity, zmiany: zmiany.map((z) => z.text), kursor, zapisy };
  });
const zmienDokument = (page: Page, nowy: { akapity: string[]; pakiet?: string }) =>
  page.evaluate((d) => void Object.assign((globalThis as unknown as Okno).atrapaWorda, d), nowy);

/** Osoba z licencją na znanym komputerze, na ekranie startowym panelu z otwartą umową. */
async function zaloguj(page: Page, request: APIRequestContext, akapity: string[]) {
  await wydaj();
  const znak = randomUUID().slice(0, 8);
  const email = `miejsca-${znak}@gmina.example`;
  const [o] = await sql<{ id: string }[]>`
    insert into redacta.organizacje (nazwa, nip, typ) values (${`Gmina Miejscowa ${znak}`}, ${losowyNip()}, 'samorzad') returning id`;
  const [j] = await sql<{ id: string }[]>`
    insert into redacta.jednostki (organizacja_id, nazwa) values (${o!.id}, 'Urząd Miejscowy') returning id`;
  await sql`
    insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy)
    values (${o!.id}, 'aktywna', current_date - 100, current_date + 30, current_date - 100, array['umowa_powierzenia'])`;
  await sql`
    insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan)
    values (${o!.id}, ${j!.id}, 'Ewa Próbna', ${email}, 'uzytkownik', 'zaproszona')`;
  const konto = await request.post(`${AUTH}/admin/users`, {
    headers: { apikey: kluczSystemowy(), authorization: `Bearer ${kluczSystemowy()}` },
    data: { email, password: HASLO, email_confirm: true },
  });
  expect(konto.status()).toBe(200);
  const urzadzenie = randomUUID();
  await sql`insert into redacta.urzadzenia (user_id, znacznik_skrot, potwierdzono)
            values (${((await konto.json()) as { id: string }).id}, ${createHash('sha256').update(urzadzenie).digest('hex')}, now())`;

  await otworzWAtrapieWorda(page, { akapity, pakiet: naPakiet(akapity.map(zdanie).join('')) });
  await page.addInitScript((z) => localStorage.setItem('partycja-redacta-urzadzenie', JSON.stringify(z)), urzadzenie);
  await page.goto('/panel/');
  await page.getByLabel('E-mail służbowy').fill(email);
  await page.getByLabel('Hasło', { exact: true }).fill(HASLO);
  await przycisk(page, 'Zaloguj się').click();
}

async function sprawdzEkran(page: Page) {
  const rozmiar = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'szerokość przy 320 px').toBeLessThanOrEqual(320);
  await page.setViewportSize(rozmiar);
  // Fluent zmienia kolory przycisku płynnie, a axe w trakcie zmierzyłby kolor pośredni. Animacje bez końca pomijamy.
  await page.evaluate(() =>
    Promise.allSettled(
      document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Infinity).map((a) => a.finished),
    ).then(() => {}),
  );
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test('W-27/K1, K3: od ekranu startowego do listy miejsc, przejście do właściwego i komunikat po zmianie tekstu', async ({ page, request }) => {
  const poczatek = AKAPITY.length;
  const akapity = [
    ...AKAPITY, 'Usługa [nazwa usługi] trwa od [data] do [data].', 'Cena: ____ zł, art. 28 ust. 3 lit. a [RODO], przypis [1].',
    '____________', '(podpis Administratora)',
  ];
  await zaloguj(page, request, akapity);
  await sprawdzUmowe(page);

  const lista = sekcja(page, 4);
  await expect(lista).toContainText('Uzupełnij je przed podpisaniem.');
  await expect(lista.locator('mark')).toHaveText(['[nazwa usługi]', '[data]', '[data]', '____']);
  const nazwy = await page.getByRole('main').getByRole('heading', { level: 2 }).allTextContents();
  expect(nazwy.at(-1), 'sekcja jest pod wynikami').toBe('Niedokończone miejsca: 4');
  await sprawdzEkran(page);

  await przejdz(page, 3).focus();
  await page.keyboard.press('Enter');
  const start = akapity[poczatek]!.lastIndexOf('[data]');
  await expect.poll(async () => (await word(page)).kursor).toEqual({ akapit: poczatek, start, dlugosc: 6 });
  await expect(przejdz(page, 3)).toBeFocused();
  await przejdz(page, 4).click();
  await expect.poll(async () => (await word(page)).kursor).toMatchObject({ akapit: poczatek + 1, dlugosc: 4 });
  expect((await word(page)).zapisy, 'przejście nie zmienia dokumentu').toEqual([]);

  await zmienDokument(page, { akapity: akapity.map((a) => a.replace('[nazwa usługi]', 'kadrowa')) });
  await przejdz(page, 1).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Tekst się zmienił. Sprawdź dokument ponownie.' })).toBeVisible();
  await sprawdzEkran(page);
});

test('W-27/K2: nieuzupełniony nawias ze wstawionego wzoru jest na liście, a po uzupełnieniu znika razem z sekcją', async ({ page, request }) => {
  test.setTimeout(60_000);
  await zaloguj(page, request, AKAPITY);
  await sprawdzUmowe(page);
  await expect(page.getByText(/^Niedokończone miejsca/)).toHaveCount(0);

  await page.getByRole('main').getByRole('listitem').getByRole('link').filter({ hasText: NARUSZENIA }).click();
  await przycisk(page, 'Wstaw zapis').click();
  await expect(page.getByText('Zapis wstawiony jako śledzona zmiana.')).toBeVisible();
  await expect(przycisk(page, 'Cofnij')).toBeEnabled();
  const { akapity, zmiany } = await word(page);
  expect(zmiany).toEqual([WZOR]);

  /** Plik, jaki zapisze Word: wstawiony zapis jest śledzoną zmianą. */
  const pakiet = (tresc: string[], zapis: string) =>
    naPakiet(tresc.map((a) => {
      const i = a.indexOf(zapis);
      if (i < 0) return zdanie(a);
      const zmiana = `<w:ins w:id="1" w:author="Osoba przykładowa">${bieg(zapis)}</w:ins>`;
      return akapit(bieg(a.slice(0, i)) + zmiana + bieg(a.slice(i + zapis.length)));
    }).join(''));
  await zmienDokument(page, { akapity, pakiet: pakiet(akapity, WZOR) });
  await wrocNaStart(page);
  await sprawdzUmowe(page);
  await expect(sekcja(page, 1).locator('mark')).toHaveText('[liczba]');
  await przejdz(page, 1).click();
  await expect.poll(async () => (await word(page)).kursor.dlugosc).toBe('[liczba]'.length);

  const gotowy = WZOR.replace('[liczba]', '24');
  const uzupelnione = akapity.map((a) => a.replace(WZOR, gotowy));
  await zmienDokument(page, { akapity: uzupelnione, pakiet: pakiet(uzupelnione, gotowy) });
  await wrocNaStart(page);
  await sprawdzUmowe(page);
  await expect(page.getByText(/^Niedokończone miejsca/)).toHaveCount(0);
});

test('W-27/K4, K5: raport podaje liczbę miejsc, a ich treść nie opuszcza komputera', async ({ page, request, context }) => {
  test.setTimeout(90_000);
  const znak = randomUUID().slice(0, 8);
  const ruch: string[] = [];
  const zapytania: Promise<void>[] = [];
  const konsola: string[] = [];
  context.on('request', (z) => {
    ruch.push(`${z.method()} ${z.url()} ${z.postData() ?? ''}`);
    zapytania.push(z.allHeaders().then((n) => void ruch.push(JSON.stringify(n)), () => {}));
  });
  page.on('console', (k) => void konsola.push(k.text()));
  page.on('pageerror', (b) => void konsola.push(String(b)));

  await zaloguj(page, request, [...AKAPITY, `Usługa [nazwa usługi ${znak}] za ____ zł.`]);
  const zapis = page.waitForResponse((z) => new URL(z.url()).pathname === '/api/sprawdzenia' && z.request().method() === 'POST');
  await sprawdzUmowe(page);
  expect((await zapis).status()).toBe(200);
  await expect(sekcja(page, 2)).toContainText(znak);
  await przejdz(page, 1).click();
  await expect.poll(async () => (await word(page)).kursor.dlugosc).toBe(`[nazwa usługi ${znak}]`.length);

  await page.getByRole('link', { name: 'Utwórz raport' }).click();
  await expect(page.getByText('W dokumencie zostały 2 niedokończone miejsca. Zapiszemy to w raporcie.')).toBeVisible();
  await sprawdzEkran(page);
  const pobranie = page.waitForEvent('download');
  await przycisk(page, 'Zapisz PDF').click();
  const tekst = (await tekstStron(readFileSync(await (await pobranie).path()))).join(' ');
  expect(tekst).toContain('Niedokończone miejsca: 2');

  await Promise.all(zapytania);
  expect(ruch.some((z) => z.startsWith('POST') && z.includes('/api/sprawdzenia')), 'nagranie obejmuje sprawdzenie').toBe(true);
  expect(ruch.some((z) => z.includes('/api/konto')), 'nagranie obejmuje raport').toBe(true);
  const dziennik = logi();
  for (const t of [znak, `[nazwa usługi ${znak}]`, 'nazwa usługi']) {
    for (const k of new Set([t, encodeURIComponent(t), Buffer.from(t).toString('base64').replace(/.=*$/, '')])) {
      expect(ruch.filter((z) => z.includes(k)), `ruch: ${k}`).toEqual([]);
      expect(konsola.filter((z) => z.includes(k)), `konsola: ${k}`).toEqual([]);
      // Sama „nazwa usługi” jest też we wzorze listy, więc w logach szukamy tylko tekstu z dokumentu.
      if (t.includes(znak)) expect(dziennik.includes(k), `logi: ${k}`).toBe(false);
    }
  }
  expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage)))).not.toContain(znak);
});
