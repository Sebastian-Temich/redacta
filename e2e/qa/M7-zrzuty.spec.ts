/** TYMCZASOWY, tylko na szkicu PR z QA: zrzuty ekranów kamienia 7, celowo czerwony. Przed scaleniem plik znika. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHmac, randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import postgres from 'postgres';
import { plikDocx, zdanie } from '../../apps/panel/src/odczyt/plikTestowy.ts';
import { otworzWAtrapieWorda } from '../atrapy/word.ts';

// Testy zakładają konta i wersje list w lokalnej bazie, więc nie działają na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');
test.skip(({ browserName }) => browserName !== 'chromium', 'zrzuty z jednej przeglądarki');
test.use({ trace: 'off' });

const AUTH = 'http://127.0.0.1:55621/auth/v1';
const SKRZYNKA = 'http://127.0.0.1:55624/api/v1';
const HASLO = 'przykladowe-haslo-1';
const START = 'Co sprawdzić w tym dokumencie?';
const DWA_BRAKI = 'Brakuje 2 zapisów';
const dane = (plik: string) => readFileSync(path.join(import.meta.dirname, '../../packages/silnik/dane', plik), 'utf8');
const TRESC = dane('lista-przykladowa.json');
/** Fikcyjna umowa z 2 brakami: naruszenia i audyt. */
const AKAPITY = (JSON.parse(dane('umowa-przykladowa-2-dwa-braki.json')) as { tekst: string }).tekst.split('\n');

const sql = postgres({
  host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres', max: 1,
  onnotice: () => {},
});

// Baza jest wspólna dla testów i przeglądarek: nie zostaje w niej wydana lista, administrator ani oczekujący z testu.
const wydane: string[] = [];
const adresy: string[] = [];
test.beforeEach(async ({ request }) => {
  // Pierwsze wywołanie funkcji pobiera jej zależności.
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
  const [w] = await sql<{ id: string }[]>`
    insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
    values ('umowa_powierzenia', ${`${randomInt(1000, 10_000)}.${randomInt(0, 10_000)}`}, 'opublikowana', ${TRESC}::text::jsonb, now())
    returning id`;
  wydane.push(w!.id);
});
test.afterEach(async () => {
  const wynik = test.info();
  if (process.env.CI && wynik.status !== wynik.expectedStatus) {
    const { stdout, stderr } = spawnSync('docker', ['logs', '--tail', '60', 'supabase_edge_runtime_redacta'], { encoding: 'utf8' });
    console.log(`Log funkcji API:\n${stdout}\n${stderr}`);
  }
  if (wydane.length) await sql`update redacta.wersje_list set stan = 'wycofana' where stan = 'opublikowana' and id in ${sql(wydane.splice(0))}`;
  if (adresy.length) await sql`delete from redacta.zapisy_na_start where email in ${sql(adresy)}`;
  if (adresy.length) await sql`delete from auth.users where email in ${sql(adresy.splice(0))}`;
});
test.afterAll(() => sql.end());

const naglowek = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const przycisk = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true });
const odnosnik = (page: Page, name: string | RegExp) => page.getByRole('main').getByRole('link', { name, exact: true });

async function zrzut(page: Page, nazwa: string) {
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  await page.mouse.move(0, 0);
  const okno = page.viewportSize()!;
  for (const [width, znak] of okno.width < 600 ? ([[okno.width, 'word']] as const) : ([[1440, 'komputer'], [390, 'telefon']] as const)) {
    await page.setViewportSize({ width, height: 900 });
    await test.info().attach(`${nazwa}-${znak}`, {
      body: await page.screenshot({ fullPage: true, animations: 'disabled' }), contentType: 'image/png',
    });
  }
  await page.setViewportSize(okno);
}

/** Losowy NIP z poprawną cyfrą kontrolną: baza jest wspólna dla obu przeglądarek. */
function losowyNip(): string {
  for (;;) {
    const cyfry = Array.from({ length: 9 }, () => randomInt(1, 10));
    const kontrolna = [6, 5, 7, 2, 3, 4, 5, 6, 7].reduce((s, w, i) => s + w * cyfry[i]!, 0) % 11;
    if (kontrolna < 10) return [...cyfry, kontrolna].join('');
  }
}

async function kodZWiadomosci(request: APIRequestContext, email: string, wzor: RegExp): Promise<string> {
  let kod = '';
  await expect
    .poll(async () => {
      const o = await request.get(`${SKRZYNKA}/search`, { params: { query: `to:${email}` } });
      for (const { ID } of ((await o.json()) as { messages: { ID: string }[] }).messages) {
        const { Text } = (await (await request.get(`${SKRZYNKA}/message/${ID}`)).json()) as { Text: string };
        kod = wzor.exec(Text)?.[1] ?? '';
        if (kod) break;
      }
      return kod;
    }, { message: `${wzor} w wiadomości` })
    .not.toBe('');
  return kod;
}

/** Konto założone na stronie, potwierdzone kodem ze skrzynki, na ekranie wyboru dostępu. */
async function zarejestruj(page: Page, request: APIRequestContext, imie: string): Promise<string> {
  const email = `qa7-${randomUUID()}@example.com`;
  adresy.push(email);
  await page.goto('/rejestracja');
  await page.getByLabel('Imię i nazwisko').fill(imie);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Hasło').fill(HASLO);
  await page.getByLabel('Akceptuję regulamin').check();
  await przycisk(page, 'Załóż konto').click();
  await expect(page).toHaveURL('/potwierdz');
  await page.getByLabel('Kod z wiadomości').fill(await kodZWiadomosci(request, email, /\b(\d{6})\b/));
  await przycisk(page, 'Potwierdź').click();
  await expect(page).toHaveURL('/dostep');
  await expect(naglowek(page, 'Jak chcesz korzystać z Redacty?')).toBeVisible();
  return email;
}

async function wlaczDemo(page: Page) {
  await expect(naglowek(page, 'Wypróbuj Redactę w trybie demo')).toBeVisible();
  await page.getByLabel('Będę używać Redacty do pracy zawodowej').check();
  await page.getByLabel('Akceptuję regulamin trybu demo').check();
  await page.getByLabel('Będę sprawdzać tylko dokumenty fikcyjne').check();
  await zrzut(page, 'dostep-demo');
  await przycisk(page, 'Włącz tryb demo').click();
  await expect(page.locator('#dostep')).toHaveText('Tryb demo');
}

async function popros(page: Page, organizacja: string) {
  await odnosnik(page, /^Przez organizację/).click();
  await page.getByLabel('Nazwa organizacji').fill(organizacja);
  await page.getByLabel('Rodzaj organizacji').selectOption('Samorząd');
  await zrzut(page, 'dostep-organizacja');
  await przycisk(page, 'Wyślij prośbę').click();
  await expect(naglowek(page, 'Konto czeka na dostęp')).toBeVisible();
}

/** Logowanie w panelu Worda na nowym komputerze, z kodem z wiadomości. */
async function zalogujWWordzie(page: Page, request: APIRequestContext, email: string) {
  await page.setViewportSize({ width: 380, height: 800 });
  await otworzWAtrapieWorda(page, {
    akapity: AKAPITY, pakiet: Buffer.from(plikDocx(AKAPITY.map(zdanie).join(''))).toString('base64'),
  });
  await page.goto('/panel/');
  await page.getByLabel('E-mail służbowy').fill(email);
  await page.getByLabel('Hasło', { exact: true }).fill(HASLO);
  await przycisk(page, 'Zaloguj się').click();
  await page
    .getByLabel('Kod z wiadomości')
    .fill(await kodZWiadomosci(request, email, /panelu Redacta w Wordzie:\s*(\d{6})/));
  await przycisk(page, 'Potwierdź').click();
  await expect(naglowek(page, START)).toBeVisible();
  await expect(page.getByRole('radio', { name: /^Umowa powierzenia/ })).toBeChecked();
}

function kluczSystemowy(): string {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) return process.env.SUPABASE_SERVICE_ROLE_KEY;
  const stan = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const klucz = /^SERVICE_ROLE_KEY="?([^"\n]+)"?$/m.exec(stan)?.[1];
  if (!klucz) throw new Error('supabase status nie podaje SERVICE_ROLE_KEY');
  return klucz;
}

/** Kod TOTP (RFC 6238, SHA-1, 30 s, 6 cyfr) z klucza w base32, tak jak liczy go aplikacja w telefonie. */
function kodTotp(sekret: string): string {
  const bity = [...sekret.replace(/=+$/, '')]
    .map((z) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(z).toString(2).padStart(5, '0'))
    .join('');
  const klucz = Buffer.from((bity.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const licznik = Buffer.alloc(8);
  licznik.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const skrot = createHmac('sha1', klucz).update(licznik).digest();
  const przesuniecie = skrot.at(-1)! & 15;
  return String((skrot.readUInt32BE(przesuniecie) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** Administrator ISKT zalogowany w panelu kodem z aplikacji. */
async function zalogujAdministratora(page: Page, request: APIRequestContext, znak: string) {
  const email = `e2e-qa7-${znak}@iskt.example`;
  adresy.push(email);
  const klucz = kluczSystemowy();
  const o = await request.post(`${AUTH}/admin/users`, {
    headers: { apikey: klucz, authorization: `Bearer ${klucz}` },
    data: { email, password: HASLO, email_confirm: true },
  });
  expect(o.status()).toBe(200);
  const { id } = (await o.json()) as { id: string };
  await sql`insert into redacta.konta (user_id, imie_nazwisko) values (${id}, 'Adam Przykładny')`;
  await sql`insert into redacta.role_iskt (user_id, rola) values (${id}, 'administrator')`;
  await page.goto('/iskt/');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Hasło').fill(HASLO);
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await page.getByRole('button', { name: 'Pokaż kod QR' }).click();
  await page.getByLabel('Kod z aplikacji').fill(kodTotp(await page.locator('code').innerText()));
  await page.getByRole('button', { name: 'Potwierdź' }).click();
}

/** Link z najnowszej wiadomości o zapisie, bez adresu serwera. */
async function linkZapisu(request: APIRequestContext, email: string, rodzaj: 'potwierdz' | 'wypisz') {
  return `/zapis/${rodzaj}#${await kodZWiadomosci(request, email, new RegExp(`/zapis/${rodzaj}#([\\w=&-]+)`))}`;
}

test('zrzuty 1: formularz zapisu, potwierdzenie i wypisanie', async ({ page, request }) => {
  test.setTimeout(120_000);
  const email = `qa7-${randomUUID()}@example.com`;
  adresy.push(email);
  const formularz = page.locator('#zapis');
  await page.goto('/klauzula-informacyjna-rodo');
  await zrzut(page, 'poradnik-z-formularzem');
  await page.goto('/');
  await formularz.getByRole('button', { name: 'Zapisz się na listę' }).click();
  await expect(formularz.getByRole('alert')).toBeVisible();
  await zrzut(page, 'zapis-blad');
  await formularz.getByLabel('E-mail').fill(email);
  await formularz.getByLabel('Organizacja (opcjonalnie)').fill('Gmina Zażółcona');
  await formularz.getByLabel('Gdzie użyjesz Redacty?').selectOption({ label: 'W urzędzie lub samorządzie' });
  await formularz.getByRole('button', { name: 'Zapisz się na listę' }).click();
  await expect(formularz.getByRole('status')).toHaveText(/^Sprawdź pocztę/);
  await zrzut(page, 'zapis-wyslany');
  const wypisz = await linkZapisu(request, email, 'wypisz').catch(() => '');
  await page.goto(await linkZapisu(request, email, 'potwierdz'));
  await expect(przycisk(page, 'Potwierdź zapis')).toBeVisible();
  await zrzut(page, 'zapis-potwierdz');
  await przycisk(page, 'Potwierdź zapis').click();
  await expect(page.getByText('Jesteś na liście.')).toBeVisible();
  await zrzut(page, 'zapis-potwierdzony');
  await page.goto('about:blank');
  await page.goto(wypisz);
  await expect(przycisk(page, 'Wypisz się')).toBeVisible();
  await zrzut(page, 'zapis-wypisz');
  await przycisk(page, 'Wypisz się').click();
  await expect(page.getByText('Nie ma Cię już na liście.')).toBeVisible();
  await zrzut(page, 'zapis-wypisany');
  expect('ZRZUTY GOTOWE (celowy błąd)').toBe('');
});

test('zrzuty 2: konto demo i koniec demo w Wordzie z „Powiadom mnie”', async ({ page, request }) => {
  test.setTimeout(180_000);
  const email = await zarejestruj(page, request, 'Ewa Próbna');
  await odnosnik(page, /^Dla siebie/).click();
  await wlaczDemo(page);
  await zrzut(page, 'konto-demo');
  await przycisk(page, 'Powiadom mnie').click();
  await expect(przycisk(page, 'Wypisz mnie')).toBeVisible();
  await przycisk(page, 'Usuń konto').click();
  await zrzut(page, 'konto-zapisane-i-usuwanie');
  await page.reload();
  await przycisk(page, 'Wypisz mnie').click();
  await expect(przycisk(page, 'Powiadom mnie')).toBeVisible();

  await zalogujWWordzie(page, request, email);
  await zrzut(page, 'demo-start');
  for (let n = 1; n <= 5; n += 1) {
    await przycisk(page, 'Sprawdź dokument').click();
    await expect(naglowek(page, DWA_BRAKI)).toBeVisible();
    if (n === 1) {
      await zrzut(page, 'demo-wyniki');
      await page.getByRole('main').getByRole('listitem').getByRole('link').first().click();
      await zrzut(page, 'demo-szczegol');
    }
    await page.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: /^Redacta/ }).click();
    await expect(naglowek(page, START)).toBeVisible();
  }
  await przycisk(page, 'Sprawdź dokument').click();
  await expect(naglowek(page, 'Wykorzystano 5 z 5 sprawdzeń')).toBeVisible();
  await zrzut(page, 'demo-koniec');
  await przycisk(page, 'Powiadom mnie').click();
  await expect(page.getByText(/^Napiszemy na/)).toBeVisible();
  await zrzut(page, 'demo-koniec-zapisany');
  expect('ZRZUTY GOTOWE (celowy błąd)').toBe('');
});

test('zrzuty 3: okna panelu ISKT, dane klienta i zapisy na start', async ({ page, request, browser, baseURL }) => {
  test.setTimeout(180_000);
  const znak = randomUUID().slice(0, 8);
  const imie = `Ewa Próbna ${znak}`;
  const osoba = await (await browser.newContext({ ignoreHTTPSErrors: true, baseURL: baseURL! })).newPage();
  const email = await zarejestruj(osoba, request, imie);
  await popros(osoba, `Gmina QA7 ${znak}`);
  await sql`insert into redacta.zapisy_na_start (email, organizacja, miejsce, strona, zgoda_wersja, potwierdzono)
    values (${email}, 'Gmina Zażółcona', 'urzad', '/klauzula-informacyjna-rodo', 'robocza-1', now())`;
  const jan = await (await browser.newContext({ ignoreHTTPSErrors: true, baseURL: baseURL! })).newPage();
  await zarejestruj(jan, request, `Jan Testowy ${znak}`);
  await odnosnik(jan, /^Dla siebie/).click();
  await wlaczDemo(jan);
  await jan.context().close();

  await zalogujAdministratora(page, request, znak);
  const menu = page.getByRole('navigation', { name: 'Główna' });
  const okno = page.getByRole('dialog');
  const czynnosc = (nazwa: string) => page.getByRole('button', { name: `${nazwa}: ${imie}`, exact: true });
  await menu.getByRole('link', { name: /^Oczekujące/ }).click();
  await czynnosc('Odrzuć').click();
  await expect(okno).toBeVisible();
  await zrzut(page, 'iskt-odrzuc');
  await page.keyboard.press('Escape');
  await czynnosc('Przypisz do organizacji').click();
  await okno.getByLabel('Organizacja', { exact: true }).selectOption({ label: 'Nowa organizacja' });
  await okno.getByLabel('NIP', { exact: true }).fill(losowyNip());
  await okno.getByLabel('Pierwsza jednostka').fill('Urząd Gminy');
  await zrzut(page, 'iskt-przypisz');
  await okno.getByRole('button', { name: 'Przypisz do organizacji' }).click();
  await expect(page.getByText(/^Osoba ma dostęp\./)).toBeVisible();
  await menu.getByRole('link', { name: 'Klienci' }).click();
  await page.getByRole('link', { name: `Gmina QA7 ${znak}` }).click();
  await zrzut(page, 'iskt-klient');
  await menu.getByRole('link', { name: 'Klienci' }).click();
  await page.getByRole('link', { name: `Jan Testowy ${znak}` }).click();
  await expect(naglowek(page, `Jan Testowy ${znak}`)).toBeVisible();
  await zrzut(page, 'iskt-klient-osoba');
  await menu.getByRole('link', { name: 'Zapisy na start' }).click();
  await expect(page.getByRole('row').filter({ hasText: email })).toBeVisible();
  await zrzut(page, 'iskt-zapisy');
  await page.getByRole('button', { name: `Usuń: ${email}` }).click();
  await expect(okno).toBeVisible();
  await zrzut(page, 'iskt-zapisy-usun');
  await osoba.context().close();
  expect('ZRZUTY GOTOWE (celowy błąd)').toBe('');
});
