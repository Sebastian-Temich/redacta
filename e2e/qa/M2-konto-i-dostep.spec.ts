/** QA kamienia 2: scenariusze odbioru O-2, O-3 i O-4 przez panel ISKT, serwis i panel Worda, bez skrótów przez bazę. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHmac, randomInt, randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import postgres from 'postgres';
import { otworzWAtrapieWorda } from '../atrapy/word.ts';

// Test zakłada administratora w lokalnej bazie, więc nie działa na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const SUPABASE = 'http://127.0.0.1:55621';
const SKRZYNKA = 'http://127.0.0.1:55624/api/v1';
const HASLO = 'przykladowe-haslo-1';
const START = 'Co sprawdzić w tym dokumencie?';
const POKAZ = 'Dostęp pokazowy. Używaj tylko dokumentów fikcyjnych.';
const WSTRZYMANY = 'Dostęp do Redacty jest wstrzymany. Skontaktuj się z ISKT.';

const sql = postgres({
  host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres', max: 1,
  onnotice: () => {},
});
test.afterAll(() => sql.end());

// API odpowiada na awarię samym identyfikatorem, a przyczynę zapisuje w logu funkcji, którego nie ma w raporcie.
test.afterEach(() => {
  const wynik = test.info();
  if (!process.env.CI || wynik.status === wynik.expectedStatus) return;
  const { stdout, stderr } = spawnSync('docker', ['logs', '--tail', '60', 'supabase_edge_runtime_redacta'], { encoding: 'utf8' });
  console.log(`Log funkcji API:\n${stdout}\n${stderr}`);
});

function kluczSupabase(nazwa: 'SERVICE_ROLE_KEY' | 'ANON_KEY'): string {
  const zeSrodowiska = process.env[`SUPABASE_${nazwa}`];
  if (zeSrodowiska) return zeSrodowiska;
  const stan = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const klucz = new RegExp(`^${nazwa}="?([^"\\n]+)"?$`, 'm').exec(stan)?.[1];
  if (!klucz) throw new Error(`supabase status nie podaje ${nazwa}`);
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

/** Losowy NIP z poprawną cyfrą kontrolną: baza jest wspólna dla obu przeglądarek. */
function losowyNip(): string {
  for (;;) {
    const cyfry = Array.from({ length: 9 }, () => randomInt(1, 10));
    const kontrolna = [6, 5, 7, 2, 3, 4, 5, 6, 7].reduce((s, w, i) => s + w * cyfry[i]!, 0) % 11;
    if (kontrolna < 10) return [...cyfry, kontrolna].join('');
  }
}

const zaDni = (dni: number) => {
  const dzis = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(new Date());
  return new Date(Date.parse(`${dzis}T00:00:00Z`) + dni * 86_400_000).toISOString().slice(0, 10);
};

/** Czeka na wiadomość pasującą do wzorca i zwraca jego pierwszą grupę. */
async function zWiadomosci(request: APIRequestContext, adres: string, wzor: RegExp): Promise<string> {
  let wynik = '';
  await expect
    .poll(async () => {
      const o = await request.get(`${SKRZYNKA}/search`, { params: { query: `to:${adres}` } });
      for (const { ID } of ((await o.json()) as { messages: { ID: string }[] }).messages) {
        const w = (await (await request.get(`${SKRZYNKA}/message/${ID}`)).json()) as { Text: string; HTML: string };
        wynik = wzor.exec(`${w.Text}\n${w.HTML}`)?.[1] ?? '';
        if (wynik) break;
      }
      return wynik;
    }, { message: `${wzor} w wiadomości do ${adres}` })
    .not.toBe('');
  return wynik;
}

const naglowek = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const wiersz = (page: Page, tekst: string) => page.getByRole('row').filter({ hasText: tekst });
const przycisk = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true });

interface Klient {
  nazwa: string;
  osoba: string;
  email: string;
  id: string;
}

async function zalogujAdministratora(page: Page, email: string) {
  await sql`delete from auth.users where email like 'e2e-%@iskt.example'`;
  const polecenie = spawnSync(
    'node',
    ['scripts/dev/pierwszy-administrator.ts', '--email', email, '--imie', 'Adam Przykładny'],
    {
      encoding: 'utf8',
      input: `${HASLO}\n`,
      env: { ...process.env, SUPABASE_SERVICE_ROLE_KEY: kluczSupabase('SERVICE_ROLE_KEY') },
    },
  );
  expect(polecenie.status, polecenie.stderr).toBe(0);
  await page.goto('/iskt/');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Hasło').fill(HASLO);
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await page.getByRole('button', { name: 'Pokaż kod QR' }).click();
  await page.getByLabel('Kod z aplikacji').fill(kodTotp(await page.locator('code').innerText()));
  await page.getByRole('button', { name: 'Potwierdź' }).click();
  await expect(page.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: 'Klienci' })).toBeVisible();
}

/** Organizacja z dostępem pokazowym na 14 dni i zaproszoną osobą, w całości przez panel ISKT. */
async function dodajKlienta(page: Page, litera: string): Promise<Klient> {
  const znak = randomUUID().slice(0, 8);
  const nazwa = `Gmina ${litera} ${znak}`;
  const osoba = `Osoba ${litera} ${znak}`;
  const email = `qa-${znak}@gmina.example`;
  await page.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: 'Klienci' }).click();
  await page.getByRole('link', { name: 'Dodaj organizację' }).click();
  await page.getByLabel('Nazwa organizacji').fill(nazwa);
  await page.getByLabel('NIP', { exact: true }).fill(losowyNip());
  await page.getByLabel('Typ', { exact: true }).selectOption('samorzad');
  await page.getByLabel('Jednostka 1', { exact: true }).fill('Urząd Pokazowy');
  await page.getByRole('button', { name: 'Dodaj organizację' }).click();
  await expect(naglowek(page, nazwa)).toBeVisible();
  await expect(page).toHaveURL(/\/iskt\/klienci\/[0-9a-f-]{36}$/);
  const id = new URL(page.url()).pathname.split('/').at(-1)!;

  const licencja = page.getByRole('form', { name: 'Licencja' });
  await licencja.getByLabel('Umowa powierzenia', { exact: true }).check();
  await licencja.getByLabel('Dostęp pokazowy').check();
  await licencja.getByLabel('Ważna do').fill(zaDni(14));
  await licencja.getByRole('button', { name: 'Zapisz licencję' }).click();
  await expect(licencja.getByText('Zapisano.')).toBeVisible();

  await page.getByLabel('Imię i nazwisko', { exact: true }).fill(osoba);
  await page.getByLabel('E-mail osoby', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Nadaj dostęp' }).click();
  await expect(page.getByText(`Wysłaliśmy zaproszenie na ${email}.`)).toBeVisible();
  return { nazwa, osoba, email, id };
}

/** Osoba na własnym komputerze: konto z linku, kod z wiadomości i logowanie w Wordzie z kodem komputera. */
async function osobaWWordzie(browser: Browser, request: APIRequestContext, baseURL: string, k: Klient) {
  const kontekst = await browser.newContext({ ignoreHTTPSErrors: true, baseURL });
  const page = await kontekst.newPage();
  await page.goto(`/rejestracja${await zWiadomosci(request, k.email, /\/rejestracja(#zaproszenie=[0-9a-f]{64})/)}`);
  await expect(page.getByLabel('E-mail')).toHaveValue(k.email);
  await page.getByLabel('Hasło').fill(HASLO);
  await page.getByLabel('Akceptuję regulamin').check();
  await przycisk(page, 'Załóż konto').click();
  await expect(page).toHaveURL('/potwierdz');
  await page.getByLabel('Kod z wiadomości').fill(await zWiadomosci(request, k.email, /\b(\d{6})\b/));
  await przycisk(page, 'Potwierdź').click();
  await expect(page.locator('#dostep')).toBeVisible();

  await otworzWAtrapieWorda(page);
  await page.goto('/panel/');
  await page.getByLabel('E-mail służbowy').fill(k.email);
  await page.getByLabel('Hasło', { exact: true }).fill(HASLO);
  await przycisk(page, 'Zaloguj się').click();
  await page
    .getByLabel('Kod z wiadomości')
    .fill(await zWiadomosci(request, k.email, /panelu Redacta w Wordzie:\s*(\d{6})/));
  const zapytanie = page.waitForRequest((z) => new URL(z.url()).pathname === '/api/uprawnienia');
  await przycisk(page, 'Potwierdź').click();
  const naglowki = await (await zapytanie).allHeaders();
  await expect(naglowek(page, START)).toBeVisible();
  // Tożsamość tej osoby do zapytań z pominięciem panelu.
  const headers = {
    authorization: naglowki.authorization!,
    'x-redacta-urzadzenie': naglowki['x-redacta-urzadzenie']!,
  };
  return { page, headers, zamknij: () => kontekst.close() };
}

test('O-2, O-3, O-4: dwaj klienci pokazowi od założenia w panelu ISKT do cofnięcia dostępu w otwartym Wordzie', async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  test.setTimeout(240_000);
  // Pierwsze wywołanie funkcji pobiera jej zależności.
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
  await zalogujAdministratora(page, `e2e-qa-${randomUUID().slice(0, 8)}@iskt.example`);

  const a = await dodajKlienta(page, 'A');
  await test.step('O-2: licencja jest próbna, a umowa nie jest oznaczona jako podpisana', async () => {
    await page.reload();
    await expect(page.locator('.naglowek .stan')).toHaveText('Próbna');
    const licencja = page.getByRole('form', { name: 'Licencja' });
    await expect(licencja.getByLabel('Ważna do')).toHaveValue(zaDni(14));
    await expect(licencja.getByLabel('Umowa powierzenia podpisana')).not.toBeChecked();
  });
  const b = await dodajKlienta(page, 'B');

  const wordA = await osobaWWordzie(browser, request, baseURL!, a);
  const wordB = await osobaWWordzie(browser, request, baseURL!, b);
  const pary = [
    { word: wordA, swoj: a, obcy: b },
    { word: wordB, swoj: b, obcy: a },
  ];

  await test.step('O-2: w Wordzie widać wybór listy i pasek dostępu pokazowego', async () => {
    for (const { word } of pary) {
      await expect(word.page.getByRole('radiogroup', { name: 'Listy kontrolne' })).toBeVisible();
      await expect(word.page.getByRole('main')).toContainText('Umowa powierzenia');
      await expect(word.page.getByRole('status').getByText(POKAZ)).toBeVisible();
    }
  });

  await test.step('O-4: osoba widzi swoją organizację i nic z cudzej, także z pominięciem panelu', async () => {
    const anon = kluczSupabase('ANON_KEY');
    for (const { word, swoj, obcy } of pary) {
      const bezCudzych = (tekst: string, gdzie: string) => {
        for (const dana of [obcy.nazwa, obcy.osoba, obcy.email]) expect(tekst, gdzie).not.toContain(dana);
      };
      await expect(word.page.getByRole('main')).toContainText(swoj.nazwa);
      bezCudzych(await word.page.locator('body').innerText(), 'panel');

      for (const sciezka of ['/api/uprawnienia', '/api/konto']) {
        const o = await request.get(sciezka, { headers: word.headers });
        expect(o.status(), sciezka).toBe(200);
        const tresc = await o.text();
        expect(tresc, sciezka).toContain(swoj.nazwa);
        bezCudzych(tresc, sciezka);
      }
      for (const sciezka of [
        '/api/admin/organizacje',
        `/api/admin/organizacje/${obcy.id}`,
        `/api/admin/dziennik?organizacja=${obcy.id}`,
      ]) {
        const o = await request.get(sciezka, { headers: word.headers });
        expect(o.status(), sciezka).toBe(403);
        bezCudzych(await o.text(), sciezka);
      }
      // Schemat z danymi klientów nie jest wystawiony przez REST Supabase.
      for (const tabela of ['organizacje', 'osoby', 'licencje', 'dziennik']) {
        const o = await request.get(`${SUPABASE}/rest/v1/${tabela}`, {
          headers: { apikey: anon, authorization: word.headers.authorization, 'accept-profile': 'redacta' },
        });
        expect(o.status(), tabela).toBe(406);
        bezCudzych(await o.text(), tabela);
      }
    }
  });

  await test.step('O-3: „Cofnij” przy otwartym panelu odbiera dostęp od razu, a stanowisko jest wolne', async () => {
    await page.reload();
    await expect(naglowek(page, b.nazwa)).toBeVisible();
    await expect(wiersz(page, b.email)).toContainText('Aktywne');
    const jednostka = page.getByRole('form', { name: 'Dodaj osobę' }).getByLabel('Jednostka');
    await expect(jednostka).toContainText('(zajęte 1 z ');
    await page.getByRole('button', { name: `Cofnij: ${b.osoba}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cofnij dostęp' }).click();
    await expect(wiersz(page, b.email)).toContainText('Dostęp cofnięty');
    await expect(jednostka).toContainText('(zajęte 0 z ');

    expect((await request.get('/api/uprawnienia', { headers: wordB.headers })).status()).toBe(403);
    // Powrót do panelu po minucie pracy w dokumencie.
    await wordB.page.evaluate(() => {
      const teraz = Date.now.bind(Date);
      Date.now = () => teraz() + 60_000;
      window.dispatchEvent(new Event('focus'));
    });
    await expect(wordB.page.getByText(WSTRZYMANY)).toBeVisible();
    await expect(naglowek(wordB.page, START)).toHaveCount(0);
  });

  await test.step('O-3: dziennik ma autora i zmianę, a drugi klient pracuje dalej', async () => {
    await page.getByRole('link', { name: 'Dziennik zmian tej organizacji' }).click();
    const wpis = wiersz(page, 'Cofnięcie dostępu');
    await expect(wpis).toHaveCount(1);
    await expect(wpis).toContainText('Adam Przykładny');
    await expect(wpis).toContainText('stan: Aktywna → Cofnięta');
    // Nazwy wszystkich klientów są w polu wyboru organizacji, a wpisy są tylko jednego.
    await expect(page.getByLabel('Organizacja')).toHaveValue(b.id);
    await expect(page.getByRole('table')).not.toContainText(a.nazwa);

    await wordA.page.reload();
    await expect(naglowek(wordA.page, START)).toBeVisible();
  });

  await wordA.zamknij();
  await wordB.zamknij();
});
