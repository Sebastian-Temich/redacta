/** Logowanie w panelu Worda i ekrany dostępu (W-03) przez prawdziwe API, Supabase Auth i lokalną skrzynkę. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import postgres from 'postgres';
import { otworzWAtrapieWorda } from './atrapy/word.ts';

// Testy zakładają organizacje i konta w lokalnej bazie, więc nie działają na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const AUTH = 'http://127.0.0.1:55621/auth/v1';
const SKRZYNKA = 'http://127.0.0.1:55624/api/v1';
const HASLO = 'przykladowe-haslo-1';
const LOGOWANIE = 'Zaloguj się do Redacty';
const START = 'Co sprawdzić w tym dokumencie?';

const sql = postgres({
  host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres', max: 1,
  onnotice: () => {},
});
test.afterAll(() => sql.end());

test.beforeAll(async ({ request }) => {
  // Pierwsze wywołanie funkcji pobiera jej zależności.
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
});

// API odpowiada na awarię samym identyfikatorem, a przyczynę zapisuje w logu funkcji, którego nie ma w raporcie.
test.afterEach(() => {
  const wynik = test.info();
  if (!process.env.CI || wynik.status === wynik.expectedStatus) return;
  const { stdout, stderr } = spawnSync('docker', ['logs', '--tail', '60', 'supabase_edge_runtime_redacta'], { encoding: 'utf8' });
  console.log(`Log funkcji API:\n${stdout}\n${stderr}`);
});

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

const skrot = (tekst: string) => createHash('sha256').update(tekst).digest('hex');

interface Osoba {
  email: string;
  organizacja: string;
  id: string;
}

/** Nowa organizacja z jednostką, licencją i zaproszoną osobą. `konczySie`: za ile dni; ujemne to przeszłość. */
async function organizacja(rodzaj: 'aktywna' | 'pokazowa' = 'aktywna', konczySie = 30): Promise<Osoba> {
  const znak = randomUUID().slice(0, 8);
  const email = `panel-${znak}@gmina.example`;
  const nazwa = `Gmina Panelowa ${znak}`;
  const [o] = await sql<{ id: string }[]>`
    insert into redacta.organizacje (nazwa, nip, typ) values (${nazwa}, ${losowyNip()}, 'samorzad') returning id`;
  const id = o!.id;
  const [j] = await sql<{ id: string }[]>`
    insert into redacta.jednostki (organizacja_id, nazwa) values (${id}, 'Urząd Panelowy') returning id`;
  await sql`
    insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, pokaz_od, listy)
    select ${id}::uuid, ${rodzaj}::text, dzis - 100, dzis + ${konczySie}::int,
      case when ${rodzaj}::text = 'aktywna' then dzis - 100 end,
      case when ${rodzaj}::text = 'pokazowa' then dzis end,
      array['umowa_powierzenia']
    from (select (now() at time zone 'Europe/Warsaw')::date as dzis) d`;
  await sql`
    insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan)
    values (${id}, ${j!.id}, 'Ewa Próbna', ${email}, 'uzytkownik', 'zaproszona')`;
  return { email, organizacja: nazwa, id };
}

/** Konto z potwierdzonym adresem, bez przechodzenia przez rejestrację. */
async function zalozKonto(request: APIRequestContext, email: string): Promise<string> {
  const o = await request.post(`${AUTH}/admin/users`, {
    headers: { apikey: kluczSystemowy(), authorization: `Bearer ${kluczSystemowy()}` },
    data: { email, password: HASLO, email_confirm: true },
  });
  expect(o.status()).toBe(200);
  return ((await o.json()) as { id: string }).id;
}

/** Panel osoby zalogowanej na znanym komputerze. */
async function zalogowany(page: Page, request: APIRequestContext, osoba: Osoba): Promise<string> {
  const konto = await zalozKonto(request, osoba.email);
  const urzadzenie = randomUUID();
  await sql`insert into redacta.urzadzenia (user_id, znacznik_skrot, potwierdzono)
            values (${konto}, ${skrot(urzadzenie)}, now())`;
  await otworzWAtrapieWorda(page);
  await page.addInitScript((z) => localStorage.setItem('partycja-redacta-urzadzenie', JSON.stringify(z)), urzadzenie);
  await page.goto('/panel/');
  await zaloguj(page, osoba.email);
  return konto;
}

const naglowek = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name, exact: true });
const przycisk = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true });
const alarm = (page: Page) => page.getByRole('main').getByRole('alert');

async function zaloguj(page: Page, email: string, haslo = HASLO) {
  await expect(naglowek(page, LOGOWANIE)).toBeVisible();
  await page.getByLabel('E-mail służbowy').fill(email);
  await page.getByLabel('Hasło', { exact: true }).fill(haslo);
  await przycisk(page, 'Zaloguj się').click();
}

/** Czeka na wiadomość pasującą do wzorca i zwraca jego pierwszą grupę. */
async function zWiadomosci(request: APIRequestContext, adres: string, wzor: RegExp): Promise<string> {
  let wynik = '';
  await expect
    .poll(async () => {
      const o = await request.get(`${SKRZYNKA}/search`, { params: { query: `to:${adres}` } });
      for (const { ID } of ((await o.json()) as { messages: { ID: string }[] }).messages) {
        const w = (await (await request.get(`${SKRZYNKA}/message/${ID}`)).json()) as { Text: string };
        wynik = wzor.exec(w.Text)?.[1] ?? '';
        if (wynik) break;
      }
      return wynik;
    }, { message: `${wzor} w wiadomości do ${adres}` })
    .not.toBe('');
  return wynik;
}
const KOD_KOMPUTERA = /panelu Redacta w Wordzie:\s*(\d{6})/;

/** Powrót do panelu po minucie pracy w dokumencie. */
const wrocDoPanelu = (page: Page) =>
  page.evaluate(() => {
    const teraz = Date.now.bind(Date);
    Date.now = () => teraz() + 60_000;
    window.dispatchEvent(new Event('focus'));
  });

async function sprawdzEkran(page: Page) {
  const rozmiar = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'szerokość przy 320 px').toBeLessThanOrEqual(320);
  await page.setViewportSize(rozmiar);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test('W-03/K1, K7: zaproszona osoba zakłada konto i z przycisku na wstążce dochodzi po kodzie do wyboru listy', async ({
  page,
  request,
}) => {
  const osoba = await organizacja();
  const token = randomBytes(32).toString('hex');
  await sql`insert into redacta.zaproszenia (osoba_id, token_skrot)
            select id, ${skrot(token)} from redacta.osoby where email = ${osoba.email}`;

  await test.step('dane z zaproszenia wygrywają z adresem zapamiętanym w karcie', async () => {
    const wypelnij = async () => {
      await page.getByLabel('Hasło').fill(HASLO);
      await page.getByLabel('Akceptuję regulamin').check();
      await przycisk(page, 'Załóż konto').click();
      await expect(page).toHaveURL('/potwierdz');
    };
    await page.goto('/rejestracja');
    await page.getByLabel('Imię i nazwisko').fill('Inna Osoba');
    await page.getByLabel('E-mail').fill(`inna-${randomUUID()}@example.com`);
    await wypelnij();
    await page.goto(`/rejestracja#zaproszenie=${token}`);
    await expect(page.getByLabel('E-mail')).toHaveValue(osoba.email);
    await expect(page.getByLabel('Imię i nazwisko')).toHaveValue('Ewa Próbna');
    await wypelnij();
    await page.getByLabel('Kod z wiadomości').fill(await zWiadomosci(request, osoba.email, /\b(\d{6})\b/));
    await przycisk(page, 'Potwierdź').click();
    await expect(page.locator('#dostep')).toHaveText('Aktywny');
  });

  await test.step('przycisk „Sprawdź zgodność” otwiera logowanie', async () => {
    const manifest = readFileSync(path.join(import.meta.dirname, '../apps/panel/manifest/redacta.xml'), 'utf8');
    const zasob = (wzor: RegExp) => wzor.exec(manifest)?.[1];
    expect(zasob(/DefaultValue="(Sprawdź zgodność)"/)).toBeTruthy();
    const adres = new URL(zasob(/<bt:Url id="[^"]+" DefaultValue="([^"]*\/panel\/)"/)!);
    await otworzWAtrapieWorda(page);
    await page.goto(`${adres.pathname}${adres.search}`);
    await expect(naglowek(page, LOGOWANIE)).toBeVisible();
    await sprawdzEkran(page);
  });

  await test.step('złe hasło, a potem kod na nowym komputerze', async () => {
    await zaloguj(page, osoba.email, 'zle-haslo-przykladowe');
    await expect(alarm(page)).toHaveText('E-mail lub hasło są nieprawidłowe.');
    await zaloguj(page, osoba.email);
    await expect(naglowek(page, 'Potwierdź e-mail')).toBeFocused();
    await expect(page.getByText(`Wysłaliśmy 6-cyfrowy kod na adres ${osoba.email}. Kod jest ważny 15 minut.`)).toBeVisible();
    await sprawdzEkran(page);
  });

  await test.step('K7: sesja z samego hasła nie działa w API', async () => {
    const headers = { 'x-redacta-urzadzenie': randomUUID() };
    const wejscie = await request.post('/api/sesja/zaloguj', { headers, data: { email: osoba.email, haslo: HASLO } });
    expect(wejscie.status()).toBe(200);
    const { token: sesja } = (await wejscie.json()) as { token: string };
    const o = await request.get('/api/uprawnienia', { headers: { ...headers, authorization: `Bearer ${sesja}` } });
    expect(o.status()).toBe(403);
    expect(await o.json()).toEqual({ kod: 'kod_wymagany' });
  });

  await test.step('zły kod nic nie daje, a dobry otwiera wybór listy z planem', async () => {
    const kod = await zWiadomosci(request, osoba.email, KOD_KOMPUTERA);
    const pole = page.getByLabel('Kod z wiadomości');
    await pole.fill(kod === '000000' ? '000001' : '000000');
    await przycisk(page, 'Potwierdź').click();
    await expect(alarm(page)).toHaveText('Kod jest nieprawidłowy albo wygasł. Sprawdź go lub wyślij nowy.');
    await expect(pole).toBeFocused();
    await pole.fill(kod);
    await przycisk(page, 'Potwierdź').click();
    await expect(naglowek(page, START)).toBeVisible();
    // Lista z licencji jest do wyboru albo, bez opublikowanej wersji, z wyjaśnieniem (panel-start.spec.ts).
    await expect(page.getByRole('radiogroup', { name: 'Listy kontrolne' })).toBeVisible();
    await expect(page.getByRole('main')).toContainText('Umowa powierzenia');
    await expect(page.getByRole('main')).toContainText(osoba.organizacja);
    await expect(page.getByRole('main')).toContainText('Licencja organizacji');
    await sprawdzEkran(page);
  });

  await test.step('K2: ponowne otwarcie panelu nie wymaga logowania', async () => {
    await page.reload();
    await expect(naglowek(page, START)).toBeVisible();
  });
});

test('W-03/K3: sesja starsza niż 30 dni prosi o logowanie, a znany komputer nie potrzebuje kodu', async ({
  page,
  request,
}) => {
  const osoba = await organizacja();
  const konto = await zalogowany(page, request, osoba);
  await expect(naglowek(page, START)).toBeVisible();
  await sql`update auth.sessions set created_at = now() - interval '31 days' where user_id = ${konto}`;
  await page.reload();
  await zaloguj(page, osoba.email);
  await expect(naglowek(page, START)).toBeVisible();
});

test('W-03/K4: cofnięcie dostępu i blokada organizacji przy otwartym panelu dają ekran blokady', async ({ page, request }) => {
  const osoba = await organizacja();
  await zalogowany(page, request, osoba);
  await expect(naglowek(page, START)).toBeVisible();
  const tresc = page.getByText('Dostęp do Redacty jest wstrzymany. Skontaktuj się z ISKT.');

  await sql`update redacta.osoby set stan = 'cofnieta' where email = ${osoba.email}`;
  await wrocDoPanelu(page);
  await expect(tresc).toBeVisible();
  await expect(naglowek(page, START)).toHaveCount(0);
  await sprawdzEkran(page);

  await sql`update redacta.osoby set stan = 'aktywna' where email = ${osoba.email}`;
  await przycisk(page, 'Sprawdź ponownie').click();
  await expect(naglowek(page, START)).toBeVisible();

  await sql`insert into redacta.blokady (organizacja_id, powod) values (${osoba.id}, 'Test blokady')`;
  await page.reload();
  await expect(tresc).toBeVisible();
});

test('konto spoza listy czeka na dostęp i może się wylogować', async ({ page, request }) => {
  const email = `bez-dostepu-${randomUUID().slice(0, 8)}@example.com`;
  await zalogowany(page, request, { email, organizacja: '', id: '' });
  await expect(naglowek(page, 'Konto czeka na dostęp')).toBeVisible();
  await expect(page.getByText(`Konto ${email} działa, ale nie jest jeszcze przypisane do licencji organizacji.`)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Poproś o dostęp' })).toHaveAttribute('href', /^mailto:.+subject=.+body=/);
  await sprawdzEkran(page);
  await przycisk(page, 'Sprawdź ponownie').click();
  await expect(page.getByText('Dostęp nie został jeszcze nadany.')).toBeVisible();
  await przycisk(page, 'Wyloguj').click();
  await expect(naglowek(page, LOGOWANIE)).toBeVisible();
  await page.reload();
  await expect(naglowek(page, LOGOWANIE)).toBeVisible();
});

test('dostęp pokazowy, zaległa płatność i wygasła licencja mają treść z kart', async ({ page, request }) => {
  const osoba = await organizacja('pokazowa', 14);
  await zalogowany(page, request, osoba);
  await expect(naglowek(page, START)).toBeVisible();
  const pasek = page.getByRole('status');
  await expect(pasek.getByText('Dostęp pokazowy. Używaj tylko dokumentów fikcyjnych.')).toBeVisible();
  await sprawdzEkran(page);

  const konczySie = (dni: number) => sql`
    update redacta.licencje
    set rodzaj = 'aktywna', pokaz_od = null, umowa_data = wazna_od,
        wazna_do = (now() at time zone 'Europe/Warsaw')::date + ${dni}::int
    where organizacja_id = ${osoba.id}`;
  await konczySie(-1);
  await page.reload();
  await expect(naglowek(page, START)).toBeVisible();
  await expect(pasek.getByText(/^Minął termin płatności\. Pełny dostęp działa do \d{1,2} \p{L}+ \d{4}/u)).toBeVisible();
  await sprawdzEkran(page);

  await konczySie(-20);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: /^Licencja wygasła \d{1,2} \p{L}+ \d{4}$/u })).toBeVisible();
  await expect(page.getByText('Twoje dokumenty i zapisane raporty zostają bez zmian.')).toBeVisible();
  await sprawdzEkran(page);
  await przycisk(page, 'Pokaż same braki').click();
  await expect(naglowek(page, START)).toBeVisible();
});

test('bez połączenia: komunikat przy logowaniu, a po zalogowaniu praca przez 24 godziny (R5)', async ({ page, request }) => {
  const osoba = await organizacja();
  await zalogowany(page, request, osoba);
  await expect(naglowek(page, START)).toBeVisible();

  await page.route('**/api/**', (trasa) => trasa.abort());
  await page.reload();
  await expect(naglowek(page, START)).toBeVisible();
  await expect(
    page.getByText('Nie udało się sprawdzić dostępu. Braki nadal możesz sprawdzać. Spróbuj ponownie.'),
  ).toBeVisible();

  const POLACZENIE = 'Nie możemy połączyć się z Redactą. Sprawdź internet i spróbuj ponownie.';
  await page.evaluate(() => {
    const nazwa = 'partycja-redacta-uprawnienia';
    const zapis = JSON.parse(localStorage.getItem(nazwa)!) as { kiedy: number };
    localStorage.setItem(nazwa, JSON.stringify({ ...zapis, kiedy: zapis.kiedy - 25 * 60 * 60 * 1000 }));
  });
  await page.reload();
  await expect(alarm(page)).toHaveText(POLACZENIE);
  await expect(naglowek(page, START)).toHaveCount(0);

  await page.evaluate(() => localStorage.removeItem('partycja-redacta-sesja'));
  await page.reload();
  await zaloguj(page, osoba.email);
  await expect(alarm(page)).toHaveText(POLACZENIE);
  await expect(page.getByLabel('Hasło', { exact: true })).toHaveValue(HASLO);
});

test('szósta próba z błędnym hasłem pokazuje „Za dużo prób”', async ({ page }) => {
  const email = `proby-${randomUUID().slice(0, 8)}@example.com`;
  await otworzWAtrapieWorda(page);
  await page.goto('/panel/');
  for (let i = 0; i < 5; i += 1) {
    await zaloguj(page, email);
    await expect(alarm(page)).toHaveText('E-mail lub hasło są nieprawidłowe.');
  }
  await zaloguj(page, email);
  await expect(alarm(page)).toHaveText('Za dużo prób. Spróbuj ponownie za 15 minut.');
});

test('W-03/K6: Word bez WordApi 1.6 pokazuje „Za stary Word”, bez błędów i zapytań do API', async ({ page }) => {
  const bledy: string[] = [];
  page.on('pageerror', (b) => bledy.push(b.message));
  page.on('request', (z) => {
    if (new URL(z.url()).pathname.startsWith('/api/')) bledy.push(z.url());
  });
  await otworzWAtrapieWorda(page, { wordApi: 5 });
  await page.goto('/panel/');
  await expect(naglowek(page, 'Za stary Word')).toBeVisible();
  await expect(page.getByText(/^Ta wersja Worda nie obsługuje Redacty\. Potrzebny jest Microsoft 365 od wersji 2308/)).toBeVisible();
  await sprawdzEkran(page);
  expect(bledy).toEqual([]);
});

test('E-001: rejestracja istniejącego adresu wysyła na niego „Masz już konto”', async ({ request }) => {
  const email = `istnieje-${randomUUID().slice(0, 8)}@example.com`;
  await zalozKonto(request, email);
  const o = await request.post('/api/konto/rejestracja', {
    data: { imie_nazwisko: 'Obca Osoba', email, haslo: 'haslo-obcej-osoby', regulamin: true, klucz: randomUUID() },
  });
  expect(o.status()).toBe(200);
  expect(await o.json()).toEqual({ stan: 'kod_wyslany' });
  expect(await zWiadomosci(request, email, /(https:\/\/localhost:3443\/haslo)(?![\w/])/)).toBeTruthy();
});
