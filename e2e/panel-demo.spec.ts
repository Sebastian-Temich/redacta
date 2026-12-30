/** Demo osoby w panelu Worda (W-22/K4, K5) przez prawdziwe API i lokalną bazę. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import postgres from 'postgres';
import { plikDocx, zdanie } from '../apps/panel/src/odczyt/plikTestowy.ts';
import {
  braki, czesc, ID_PRZEGLADU, opcja, otworzWybor, posprzatajListy, przyciskSprawdz, PRZEGLAD, START, TRESC_LISTY, wrocNaStart,
  wydajPrzeglad, WYNIK,
} from './atrapy/sprawdzenie.ts';
import { otworzWAtrapieWorda } from './atrapy/word.ts';
import { PANEL_WORDA, pilnujWygladu } from './pomoc/wyglad.ts';

// Testy zakładają konta i wersje list w lokalnej bazie, więc nie działają na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const HASLO = 'przykladowe-haslo-1';
const KONIEC = 'Wykorzystano 5 z 5 sprawdzeń';
const dane = (plik: string) => readFileSync(path.join(import.meta.dirname, '../packages/silnik/dane', plik), 'utf8');
/** Fikcyjna umowa z 2 brakami: naruszenia i audyt. Ostatni akapit daje jeden punkt „Zwróć uwagę” z przeglądu. */
const AKAPITY = [
  ...(JSON.parse(dane('umowa-przykladowa-2-dwa-braki.json')) as { tekst: string }).tekst.split('\n'), 'Numer koszulki jest na karcie.',
];

const sql = postgres({
  host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres', max: 1,
  onnotice: () => {},
});

test.beforeAll(async ({ request }) => {
  // Pierwsze wywołanie funkcji pobiera jej zależności.
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
});
/** Baza jest wspólna, więc po teście wersje list są wycofywane. */
const wydane: string[] = [];
test.afterEach(async () => {
  await posprzatajListy(sql);
  if (wydane.length) {
    await sql`update redacta.wersje_list set stan = 'wycofana' where stan = 'opublikowana' and id in ${sql(wydane.splice(0))}`;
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

const naglowek = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const przycisk = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true });
const odnosnik = (page: Page, name: string) => page.getByRole('main').getByRole('link', { name, exact: true });
const punkt = (page: Page, nazwa: string) =>
  page.getByRole('main').getByRole('listitem').getByRole('link').filter({ hasText: nazwa });
/** Obszar, z którego czytnik ekranu czyta zmianę licznika. */
const licznik = (page: Page, n: number) =>
  expect(page.locator('[role="status"][aria-live="polite"]')).toHaveText(
    `Tryb demo. Używaj tylko dokumentów fikcyjnych. Wykorzystano ${n} z 5`,
  );

/** Potwierdzone konto bez organizacji, zalogowane od `/panel/` na znanym komputerze. */
async function zaloguj(page: Page, request: APIRequestContext, { demo = true, wykorzystane = 0 } = {}) {
  const email = `panel-demo-${randomUUID()}@example.com`;
  const [w] = await sql<{ id: string }[]>`
    insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
    values ('umowa_powierzenia', ${`${randomInt(1000, 10_000)}.${randomInt(0, 10_000)}`}, 'opublikowana', ${TRESC_LISTY}::text::jsonb, now())
    returning id`;
  wydane.push(w!.id);
  await wydajPrzeglad(sql);
  const konto = await request.post('http://127.0.0.1:55621/auth/v1/admin/users', {
    headers: { apikey: kluczSystemowy(), authorization: `Bearer ${kluczSystemowy()}` },
    data: { email, password: HASLO, email_confirm: true },
  });
  expect(konto.status()).toBe(200);
  const { id } = (await konto.json()) as { id: string };
  await sql`insert into redacta.konta (user_id, imie_nazwisko) values (${id}, 'Maria Przykładna')
            on conflict (user_id) do update set imie_nazwisko = excluded.imie_nazwisko`;
  if (demo) {
    const sesja = await request.post('/api/sesja/zaloguj', { data: { email, haslo: HASLO } });
    expect(sesja.status()).toBe(200);
    const { token } = (await sesja.json()) as { token: string };
    const o = await request.post('/api/dostep/demo', {
      headers: { authorization: `Bearer ${token}` },
      data: { zgody: ['praca_zawodowa', 'regulamin_demo', 'dokumenty_fikcyjne'] },
    });
    expect(o.status()).toBe(200);
    await sql`insert into redacta.uzycia_demo (organizacja_id, sprawdzenie_id)
              select o.organizacja_id, gen_random_uuid() from redacta.osoby o cross join generate_series(1, ${wykorzystane}::int)
              where o.user_id = ${id}`;
  }

  const urzadzenie = randomUUID();
  await sql`insert into redacta.urzadzenia (user_id, znacznik_skrot, potwierdzono)
            values (${id}, ${createHash('sha256').update(urzadzenie).digest('hex')}, now())`;
  await page.addInitScript((z) => localStorage.setItem('partycja-redacta-urzadzenie', JSON.stringify(z)), urzadzenie);
  await otworzWAtrapieWorda(page, {
    akapity: AKAPITY, pakiet: Buffer.from(plikDocx(AKAPITY.map(zdanie).join(''))).toString('base64'),
  });
  await page.goto('/panel/');
  await page.getByLabel('E-mail służbowy').fill(email);
  await page.getByLabel('Hasło', { exact: true }).fill(HASLO);
  await przycisk(page, 'Zaloguj się').click();
  return {
    email,
    zuzyte: async () =>
      (await sql<{ ile: number }[]>`
        select count(*)::int as ile from redacta.uzycia_demo u join redacta.osoby o on o.organizacja_id = u.organizacja_id
        where o.user_id = ${id}`)[0]!.ile,
  };
}

async function gotowyWybor(page: Page) {
  await otworzWybor(page);
  await expect(opcja(page, 'Szczegółowo')).toBeChecked();
}
async function wynikUmowy(page: Page) {
  await expect(naglowek(page, WYNIK)).toBeVisible();
  await braki(page, 2);
  await expect(czesc(page, PRZEGLAD).getByRole('link')).toHaveText([/^Numer koszulki/]);
}

test('od /panel/: start przed zapisem dwóch list z tą samą grupą, licznik i przypomnienie na wyborze i w „Moim koncie”', async ({
  page, request,
}) => {
  test.setTimeout(90_000);
  const sprawdz = pilnujWygladu(page, PANEL_WORDA);
  const wyslane: { trasa: string; id: string; lista: string; grupa?: string }[] = [];
  page.on('request', (z) => {
    const trasa = new URL(z.url()).pathname;
    if (z.method() !== 'POST' || !trasa.startsWith('/api/sprawdzenia')) return;
    const { id, lista, grupa } = z.postDataJSON() as { id: string; lista: string; grupa?: string };
    wyslane.push({ trasa, id, lista, ...(grupa && { grupa }) });
  });
  const { zuzyte } = await zaloguj(page, request);
  await expect(naglowek(page, START)).toBeVisible();
  await licznik(page, 0);
  await sprawdz('start w demo');
  await gotowyWybor(page);
  await licznik(page, 0);
  await sprawdz('wybór sposobu w demo');

  await przyciskSprawdz(page).click();
  await wynikUmowy(page);
  await licznik(page, 1);
  // W-18/K6: dwa zapisy jednej grupy to jedno sprawdzenie, to samo, które zgłosił start.
  await expect.poll(() => wyslane.map((w) => [w.trasa, w.lista])).toEqual([
    ['/api/sprawdzenia/start', 'umowa_powierzenia'], ['/api/sprawdzenia', 'umowa_powierzenia'], ['/api/sprawdzenia', ID_PRZEGLADU],
  ]);
  expect(wyslane.slice(1).map((w) => w.grupa)).toEqual([wyslane[0]!.id, wyslane[0]!.id]);
  expect(await zuzyte()).toBe(1);

  await page.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: 'Moje konto' }).click();
  await expect(naglowek(page, 'Moje konto')).toBeVisible();
  await licznik(page, 1);
  await expect(page.locator('dl > div').filter({ hasText: 'Sprawdzenia' })).toContainText('Wykorzystano 1 z 5');
  await expect(page.getByRole('heading', { level: 2, name: 'Zmiany w listach' })).toBeVisible();
  await sprawdz('konto w demo');
  await page.getByRole('main').getByRole('link', { name: /^Wróć/ }).click();
  await wynikUmowy(page);
});

test('W-22/K4, K5: utracona odpowiedź liczy się raz, a po piątym sprawdzeniu wynik działa i nowe kończy demo', async ({
  page, request,
}) => {
  test.setTimeout(120_000);
  const sprawdz = pilnujWygladu(page, PANEL_WORDA);
  const { zuzyte, email } = await zaloguj(page, request, { wykorzystane: 4 });
  await gotowyWybor(page);
  await licznik(page, 4);

  // Serwer policzył sprawdzenie, ale odpowiedź zginęła.
  await page.route('**/api/sprawdzenia/start', async (trasa) => {
    await trasa.fetch();
    await trasa.abort();
  });
  await przyciskSprawdz(page).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Nie udało się połączyć z serwisem. Spróbuj ponownie za chwilę.' })).toBeVisible();
  expect(await zuzyte()).toBe(5);
  await page.unroute('**/api/sprawdzenia/start');
  await przyciskSprawdz(page).click();
  await wynikUmowy(page);
  await licznik(page, 5);
  expect(await zuzyte()).toBe(5);

  await wrocNaStart(page);
  await gotowyWybor(page);
  await page.setViewportSize({ width: 380, height: 500 });
  await przyciskSprawdz(page).click();
  await expect(naglowek(page, KONIEC)).toBeFocused();
  await expect.poll(() => page.evaluate(() => scrollY), 'ekran otwarty od góry').toBe(0);
  await page.setViewportSize({ width: 380, height: 800 });
  await expect(page.getByText('To był ostatni dokument w trybie demo. Zapisane raporty zostają u Ciebie.')).toBeVisible();
  await expect(przycisk(page, 'Powiadom mnie')).toBeVisible();
  await sprawdz('koniec demo');
  // W-24/K6
  await przycisk(page, 'Powiadom mnie').click();
  await expect(page.getByText(`Napiszemy na ${email}`, { exact: true })).toBeVisible();
  await expect(przycisk(page, 'Powiadom mnie')).toHaveCount(0);
  await sprawdz('koniec demo, na liście');
  expect(await sql`delete from redacta.zapisy_na_start where email = ${email} and potwierdzono is not null returning strona`).toMatchObject([
    { strona: 'word' },
  ]);
  const adres = page.url();
  expect(new URL(adres).hash).toBe('#/koniec-demo');
  await page.getByRole('link', { name: 'Przejdź do treści' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page).toHaveURL(adres);
  expect(await zuzyte()).toBe(5);

  // Ostatni wynik: wzór z serwera, decyzja i raport.
  await odnosnik(page, 'Wszystkie wyniki').click();
  await wynikUmowy(page);
  await punkt(page, 'Termin zgłaszania naruszeń').click();
  await przycisk(page, 'Wstaw zapis').click();
  await expect(page.getByText(/^Zapis wstawiony/)).toBeVisible();
  await expect(przycisk(page, 'Cofnij')).toBeEnabled();
  await page.getByRole('link', { name: 'Wszystkie wyniki' }).click();
  await expect(page.getByText('Podjęte decyzje: 1 z 13.')).toBeVisible();
  await odnosnik(page, 'Utwórz raport').click();
  await expect(naglowek(page, 'Raport ze sprawdzenia')).toBeVisible();
  const pobranie = page.waitForEvent('download');
  await przycisk(page, 'Zapisz PDF').click();
  expect((await pobranie).suggestedFilename()).toMatch(/^redacta-raport-.*\.pdf$/);
});

test('konto bez dostępu ma w Wordzie odnośnik do wyboru dostępu w serwisie', async ({ page, request }) => {
  const sprawdz = pilnujWygladu(page, PANEL_WORDA);
  await zaloguj(page, request, { demo: false });
  await expect(naglowek(page, 'Konto czeka na dostęp')).toBeVisible();
  await sprawdz('konto czeka na dostęp');
  const nowaKarta = page.context().waitForEvent('page');
  await odnosnik(page, 'Włącz tryb demo w serwisie').click();
  // Serwis ma własną sesję, więc bez niej najpierw prosi o zalogowanie.
  await expect(await nowaKarta).toHaveURL(/\/(dostep|logowanie)$/);
});
