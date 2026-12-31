import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, createHmac, randomInt, randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import postgres from 'postgres';
import { START, widacWybor } from './atrapy/sprawdzenie.ts';
import { otworzWAtrapieWorda } from './atrapy/word.ts';

// Test zakłada administratora w lokalnej bazie, więc nie działa na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const AUTH = 'http://127.0.0.1:55621/auth/v1';
const SKRZYNKA = 'http://127.0.0.1:55624/api/v1';
const HASLO = 'przykladowe-haslo-1';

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

function kluczSystemowy(): string {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) return process.env.SUPABASE_SERVICE_ROLE_KEY;
  const stan = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const klucz = /^SERVICE_ROLE_KEY="?([^"\n]+)"?$/m.exec(stan)?.[1];
  if (!klucz) throw new Error('supabase status nie podaje SERVICE_ROLE_KEY');
  return klucz;
}

/** Kod TOTP (RFC 6238, SHA-1, 30 s, 6 cyfr) z klucza w base32, tak jak liczy go aplikacja w telefonie. */
function kodTotp(sekret: string, okno = 0): string {
  const bity = [...sekret.replace(/=+$/, '')]
    .map((z) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(z).toString(2).padStart(5, '0'))
    .join('');
  const klucz = Buffer.from((bity.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const licznik = Buffer.alloc(8);
  licznik.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + okno));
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

async function wiadomoscDo(request: APIRequestContext, adres: string): Promise<string> {
  let id = '';
  await expect
    .poll(async () => {
      const o = await request.get(`${SKRZYNKA}/search`, { params: { query: `to:${adres}` } });
      id = ((await o.json()) as { messages: { ID: string }[] }).messages[0]?.ID ?? '';
      return id;
    }, { message: `wiadomość do ${adres}` })
    .not.toBe('');
  return ((await (await request.get(`${SKRZYNKA}/message/${id}`)).json()) as { Text: string }).Text;
}

/** Czeka, aż najnowsza wiadomość pasuje do wzorca, i zwraca jego pierwszą grupę. */
async function zWiadomosci(request: APIRequestContext, adres: string, wzor: RegExp): Promise<string> {
  let wynik = '';
  await expect
    .poll(async () => {
      const o = await request.get(`${SKRZYNKA}/search`, { params: { query: `to:${adres}` } });
      const id = ((await o.json()) as { messages: { ID: string }[] }).messages[0]?.ID;
      if (!id) return '';
      const w = (await (await request.get(`${SKRZYNKA}/message/${id}`)).json()) as { Text: string; HTML: string };
      wynik = wzor.exec(`${w.Text}\n${w.HTML}`)?.[1] ?? '';
      return wynik;
    }, { message: `${wzor} w wiadomości do ${adres}` })
    .not.toBe('');
  return wynik;
}

async function bezBledowDostepnosci(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

const naglowek = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });

async function dodajOsobe(page: Page, imie: string, email: string) {
  await page.getByLabel('Imię i nazwisko', { exact: true }).fill(imie);
  await page.getByLabel('E-mail osoby', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Nadaj dostęp' }).click();
}

test('administrator prowadzi klienta od pierwszego konta do cofnięcia dostępu', async ({ page, request, browser, baseURL }) => {
  test.setTimeout(240_000);
  const klucz = kluczSystemowy();
  const znak = randomUUID().slice(0, 8);
  const admin = `e2e-admin-${znak}@iskt.example`;
  // Zostają po poprzedniej przeglądarce; polecenie działa tylko bez administratora.
  await sql`delete from auth.users where email like 'e2e-%@iskt.example'`;

  const polecenie = (email: string) =>
    spawnSync('node', ['scripts/dev/pierwszy-administrator.ts', '--email', email, '--imie', 'Adam Przykładny'], {
      encoding: 'utf8', input: `${HASLO}\n`, env: { ...process.env, SUPABASE_SERVICE_ROLE_KEY: klucz },
    });
  // Pierwsze wywołanie funkcji pobiera jej zależności.
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);

  await test.step('pierwsze konto zakłada polecenie, a drugi raz odmawia', async () => {
    const pierwsze = polecenie(admin);
    expect(pierwsze.status, pierwsze.stderr).toBe(0);
    const drugie = polecenie(`e2e-drugi-${znak}@iskt.example`);
    expect(drugie.status).toBe(1);
    expect(drugie.stderr).toContain('Administrator już istnieje');
  });

  const menu = page.getByRole('navigation', { name: 'Główna' });
  const zaloguj = async () => {
    await page.getByLabel('E-mail').fill(admin);
    await page.getByLabel('Hasło').fill(HASLO);
    await page.getByRole('button', { name: 'Zaloguj się' }).click();
  };
  let sekret = '';

  await test.step('W-05/K5: samo hasło nie daje dostępu ani w panelu, ani w API', async () => {
    await page.goto('/iskt/');
    await expect(page.getByRole('heading', { name: 'Zaloguj się' })).toBeVisible();
    await bezBledowDostepnosci(page);
    await zaloguj();
    await expect(page.getByRole('heading', { name: 'Włącz logowanie z kodem' })).toBeVisible();
    await expect(menu.getByRole('link')).toHaveText(['Start']);
    const { token } = await page.evaluate(
      () => JSON.parse(sessionStorage.getItem('redacta.iskt.sesja')!) as { token: string },
    );
    const o = await request.get('/api/admin/organizacje', { headers: { authorization: `Bearer ${token}` } });
    expect(o.status()).toBe(403);
    expect(await o.json()).toEqual({ kod: 'brak_drugiego_skladnika' });
  });

  await test.step('konfiguracja kodu, wylogowanie i logowanie z kodem', async () => {
    await page.getByRole('button', { name: 'Pokaż kod QR' }).click();
    const qr = page.getByAltText('Kod QR do aplikacji z kodami');
    await expect.poll(() => qr.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
    sekret = await page.locator('code').innerText();
    await bezBledowDostepnosci(page);
    await page.getByLabel('Kod z aplikacji').fill(kodTotp(sekret));
    await page.getByRole('button', { name: 'Potwierdź' }).click();
    // Baza jest wspólna dla wszystkich plików, więc liczba oczekujących bywa różna.
    await expect(menu.getByRole('link')).toHaveText(['Start', 'Klienci', /^Oczekujące/, 'Zapisy na start', 'Konta ISKT', 'Dziennik']);

    await page.getByRole('button', { name: 'Wyloguj się' }).click();
    await zaloguj();
    await expect(page.getByRole('heading', { name: 'Wpisz kod' })).toBeVisible();
    // Kod z następnego okna: ten z konfiguracji mógł już zostać zużyty, a Auth przyjmuje okna sąsiednie.
    await page.getByLabel('Kod z aplikacji').fill(kodTotp(sekret, 1));
    await page.getByRole('button', { name: 'Potwierdź' }).click();
    await expect(menu.getByRole('link', { name: 'Klienci' })).toBeVisible();
  });

  await test.step('W-21/K1: strony z menu otwierają się, mają bieżącą pozycję i mieszczą się na telefonie', async () => {
    await expect(menu.getByRole('link', { name: 'Start', exact: true })).toHaveAttribute('aria-current', 'page');
    for (const [pozycja, tytul, sciezka] of [
      ['Dziennik', 'Dziennik', '/iskt/dziennik'],
      ['Konta ISKT', 'Konta ISKT', '/iskt/konta'],
      ['Klienci', 'Klienci i licencje', '/iskt/klienci'],
    ] as const) {
      await menu.getByRole('link', { name: pozycja }).click();
      await expect(naglowek(page, tytul)).toBeVisible();
      await expect(page).toHaveURL((url) => url.pathname === sciezka);
      await expect(menu.locator('[aria-current="page"]')).toHaveText([pozycja]);
      await expect(page.getByRole('table')).toBeVisible();
      await bezBledowDostepnosci(page);
      await page.setViewportSize({ width: 375, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
      await page.setViewportSize({ width: 1280, height: 800 });
    }
  });

  const klient = `Gmina Testowa ${znak}`;
  const osoba = (nr: number) => `osoba-${nr}-${znak}@gmina.example`;
  const licencja = page.getByRole('form', { name: 'Licencja' });
  const wiersz = (tekst: string) => page.getByRole('row').filter({ hasText: tekst });

  await test.step('W-05/K2: nowa organizacja jest szkicem', async () => {
    await page.getByRole('link', { name: 'Dodaj organizację' }).click();
    await page.getByLabel('Nazwa organizacji').fill(klient);
    await page.getByLabel('NIP', { exact: true }).fill(losowyNip());
    await page.getByLabel('Typ', { exact: true }).selectOption('samorzad');
    await page.getByLabel('Jednostka 1', { exact: true }).fill('Urząd Testowy');
    await page.getByRole('button', { name: 'Dodaj organizację' }).click();
    await expect(naglowek(page, klient)).toBeVisible();
    await expect(page).toHaveURL(/\/iskt\/klienci\/[0-9a-f-]{36}$/);
    await expect(page.getByText('Zapisano jako szkic. Szkic nie daje dostępu.')).toBeVisible();
    await bezBledowDostepnosci(page);
  });

  await test.step('W-05/K9: pokaz na 31 dni odrzucony, a licencja z umową zapisana', async () => {
    await licencja.getByLabel('Umowa powierzenia', { exact: true }).check();
    await licencja.getByLabel('Dostęp pokazowy').check();
    await licencja.getByLabel('Ważna do').fill(zaDni(31));
    await licencja.getByRole('button', { name: 'Zapisz licencję' }).click();
    await expect(licencja.getByText('Dostęp pokazowy może trwać najwyżej 30 dni.')).toBeVisible();

    await licencja.getByLabel('Dostęp pokazowy').uncheck();
    await licencja.getByLabel('Stan licencji').selectOption('aktywna');
    await licencja.getByLabel('Umowa powierzenia podpisana').check();
    await licencja.getByLabel('Ważna do').fill(zaDni(365));
    await licencja.getByRole('button', { name: 'Zapisz licencję' }).click();
    await expect(licencja.getByText('Zapisano.')).toBeVisible();
    await expect(page.locator('.naglowek .stan')).toHaveText('Aktywna');
  });

  await test.step('W-21: na szerokim ekranie licencja stoi na prawo od osób, a na telefonie strona się mieści', async () => {
    const osoby = (await page.getByRole('region', { name: 'Osoby z dostępem' }).first().boundingBox())!;
    const ramka = (await licencja.boundingBox())!;
    expect(ramka.x).toBeGreaterThanOrEqual(osoby.x + osoby.width);
    await page.setViewportSize({ width: 375, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await page.setViewportSize({ width: 1280, height: 800 });
  });

  await test.step('#78: okno „Zablokować” na stronie klienta jest na środku ekranu przy 1440 i 390 px', async () => {
    await page.getByRole('button', { name: 'Zablokuj', exact: true }).click();
    const okno = page.getByRole('dialog', { name: `Zablokować: ${klient}?` });
    await expect(okno).toBeVisible();
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
      const odstepy = await okno.evaluate((e) => {
        const { left, right, top, bottom } = e.getBoundingClientRect();
        const { clientWidth, clientHeight } = document.documentElement;
        return { lewy: left, prawy: clientWidth - right, gorny: top, dolny: clientHeight - bottom };
      });
      const opis = `${width} px: ${JSON.stringify(odstepy)}`;
      expect.soft(Math.abs(odstepy.lewy - odstepy.prawy), opis).toBeLessThanOrEqual(2);
      expect.soft(Math.min(...Object.values(odstepy)), opis).toBeGreaterThanOrEqual(0);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await okno.getByRole('button', { name: 'Anuluj' }).click();
    await expect(okno).toHaveCount(0);
  });

  await test.step('W-21/K2: część nazwy i stan zawężają listę, a filtr zostaje w adresie', async () => {
    const szkic = `Firma Testowa ${znak}`;
    const [o] = await sql<{ id: string }[]>`
      insert into redacta.organizacje (nazwa, nip, typ) values (${szkic}, ${losowyNip()}, 'firma') returning id`;
    await sql`insert into redacta.licencje (organizacja_id) values (${o!.id})`;
    await menu.getByRole('link', { name: 'Klienci' }).click();
    const klienci = page.getByRole('rowheader');
    const nazwa = page.getByLabel('Szukaj klienta');
    const stan = page.getByLabel('Stan licencji');
    await nazwa.fill(`TESTOWA ${znak.toUpperCase()}`);
    await expect(klienci).toHaveText([szkic, klient]);
    await stan.selectOption('aktywna');
    await expect(klienci).toHaveText([klient]);
    const zFiltrem = (url: URL) =>
      url.searchParams.get('szukaj') === `TESTOWA ${znak.toUpperCase()}` && url.searchParams.get('stan') === 'aktywna';
    await expect(page).toHaveURL(zFiltrem);
    await bezBledowDostepnosci(page);

    await page.reload();
    await expect(klienci).toHaveText([klient]);
    await expect(nazwa).toHaveValue(`TESTOWA ${znak.toUpperCase()}`);
    await stan.selectOption('wygasla');
    await expect(page.getByText('Nie ma takiego klienta. Zmień nazwę albo stan licencji.')).toBeVisible();
    await stan.selectOption('aktywna');
    await page.getByRole('link', { name: klient }).click();
    await expect(naglowek(page, klient)).toBeVisible();
    await expect(menu.getByRole('link', { name: 'Klienci' })).toHaveAttribute('aria-current', 'page');
    await page.goBack();
    await expect(page).toHaveURL(zFiltrem);
    await expect(klienci).toHaveText([klient]);
    await page.getByRole('link', { name: klient }).click();
    await expect(naglowek(page, klient)).toBeVisible();
  });

  await test.step('„Przejdź do treści” z klawiatury: widoczne po Tab, przenosi fokus i zostawia filtr w adresie', async () => {
    // WebKit na macOS przechodzi po odnośnikach dopiero z klawiszem Alt.
    const tab = process.platform === 'darwin' && test.info().project.name === 'webkit' ? 'Alt+Tab' : 'Tab';
    const pomin = page.getByRole('link', { name: 'Przejdź do treści', exact: true });
    const tresc = page.getByRole('main');
    const adres = `/iskt/klienci?szukaj=${znak}&stan=aktywna`;
    await page.goto(adres);
    await expect(page.getByRole('rowheader')).toHaveText([klient]);
    await expect(pomin).not.toBeInViewport();
    await page.keyboard.press(tab);
    await expect(pomin).toBeFocused();
    await expect(pomin).toBeInViewport({ ratio: 1 });
    await bezBledowDostepnosci(page);
    await page.keyboard.press('Enter');
    await expect(tresc).toBeFocused();
    await expect(pomin).not.toBeInViewport();
    await expect(page).toHaveURL(adres);
    await expect(page.getByRole('rowheader')).toHaveText([klient]);
    await page.keyboard.press(tab);
    await expect(tresc.locator(':focus')).toHaveCount(1);
  });

  await test.step('po zmianie strony ekran zaczyna się od góry', async () => {
    const przewiniecie = () => page.evaluate(() => window.scrollY);
    await page.setViewportSize({ width: 375, height: 300 });
    await page.evaluate(() => window.scrollTo(0, 150));
    expect(await przewiniecie()).toBe(150);
    // Zwykłe kliknięcie samo przewinęłoby stronę do odnośnika.
    await page.getByRole('link', { name: 'Dodaj organizację' }).dispatchEvent('click');
    await expect(naglowek(page, 'Nowa organizacja')).toBeVisible();
    await expect.poll(przewiniecie).toBe(0);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goBack();
    await page.getByRole('link', { name: klient }).click();
    await expect(naglowek(page, klient)).toBeVisible();
  });

  await test.step('#111: powrót z menu na „Klienci” przy API po 2 s pokazuje od razu poprzednie dane, a potem nowe', async () => {
    const dawna = `Firma Testowa ${znak}`;
    const nowa = `Firma Zmieniona ${znak}`;
    const klienci = page.getByRole('rowheader');
    await menu.getByRole('link', { name: 'Klienci' }).click();
    await expect(klienci.filter({ hasText: dawna })).toBeVisible();
    await menu.getByRole('link', { name: 'Start', exact: true }).click();
    await expect(naglowek(page, 'Panel ISKT')).toBeVisible();
    // Zmiana innej osoby, o której ta karta jeszcze nie wie.
    await sql`update redacta.organizacje set nazwa = ${nowa} where nazwa = ${dawna}`;
    let zwolnij = () => {};
    const sprawdzone = new Promise<void>((ok) => (zwolnij = ok));
    const adres = '**/api/admin/organizacje';
    await page.route(adres, async (trasa) => {
      await Promise.all([sprawdzone, new Promise((ok) => setTimeout(ok, 2_000))]);
      await trasa.continue();
    });
    const odpowiedz = page.waitForResponse(adres);
    await menu.getByRole('link', { name: 'Klienci' }).click();
    // Odpowiedź nie wyjdzie przed tym sprawdzeniem, więc to na pewno dane z pamięci.
    await expect(klienci.filter({ hasText: dawna })).toBeVisible();
    await expect(page.getByText('Wczytujemy…')).toHaveCount(0);
    zwolnij();
    await odpowiedz;
    await expect(klienci.filter({ hasText: nowa })).toBeVisible();
    await expect(klienci.filter({ hasText: dawna })).toHaveCount(0);
    await page.unroute(adres);
    await page.getByRole('link', { name: klient }).click();
    await expect(naglowek(page, klient)).toBeVisible();
  });

  await test.step('W-05/K3: trzy osoby zajmują stanowiska, czwarta dostaje odmowę', async () => {
    for (const nr of [1, 2, 3]) {
      await dodajOsobe(page, `Osoba ${nr}`, osoba(nr));
      await expect(page.getByText(`Wysłaliśmy zaproszenie na ${osoba(nr)}.`)).toBeVisible();
    }
    await dodajOsobe(page, 'Osoba 4', osoba(4));
    await expect(page.getByText('Brak wolnych stanowisk. Cofnij komuś dostęp albo zwiększ licencję.')).toBeVisible();
    await page.reload();
    await expect(wiersz(osoba(3))).toBeVisible();
    await expect(wiersz(osoba(4))).toHaveCount(0);
    expect(await wiadomoscDo(request, osoba(1))).toMatch(
      /https:\/\/localhost:3443\/rejestracja#zaproszenie=[0-9a-f]{64}(?![0-9a-f])/,
    );
  });

  await test.step('link z zaproszenia wypełnia rejestrację, a osoba po kodzie ma dostęp', async () => {
    const hash = await zWiadomosci(request, osoba(2), /\/rejestracja(#zaproszenie=[0-9a-f]{64})/);
    const kontekst = await browser.newContext({ ignoreHTTPSErrors: true, baseURL });
    const strona = await kontekst.newPage();
    await strona.goto(`/rejestracja${hash}`);
    await expect(strona.getByLabel('Imię i nazwisko')).toHaveValue('Osoba 2');
    await expect(strona.getByLabel('E-mail')).toHaveValue(osoba(2));
    await strona.getByLabel('Hasło').fill(HASLO);
    await strona.getByLabel('Akceptuję regulamin').check();
    await strona.getByRole('button', { name: 'Załóż konto' }).click();
    await expect(strona).toHaveURL('/potwierdz');
    await strona.getByLabel('Kod z wiadomości').fill(await zWiadomosci(request, osoba(2), /\b(\d{6})\b/));
    await strona.getByRole('button', { name: 'Potwierdź' }).click();
    await expect(strona.locator('#dostep')).toHaveText('Aktywny');
    await expect(strona.getByRole('main').locator('dl')).toContainText(klient);

    // W-05/K1: ta sama osoba loguje się w panelu Worda i widzi swój plan.
    await otworzWAtrapieWorda(strona);
    await strona.goto('/panel/');
    await strona.getByLabel('E-mail służbowy').fill(osoba(2));
    await strona.getByLabel('Hasło', { exact: true }).fill(HASLO);
    await strona.getByRole('main').getByRole('button', { name: 'Zaloguj się' }).click();
    await strona
      .getByLabel('Kod z wiadomości')
      .fill(await zWiadomosci(request, osoba(2), /panelu Redacta w Wordzie:\s*(\d{6})/));
    await strona.getByRole('button', { name: 'Potwierdź' }).click();
    await expect(naglowek(strona, START)).toBeVisible();
    await expect(strona.getByRole('main')).toContainText(klient);
    await expect(strona.getByRole('main')).toContainText('Licencja organizacji');
    await widacWybor(strona);
    await kontekst.close();
  });

  await test.step('W-05/K4: „Cofnij” działa od następnego zapytania osoby i zwalnia stanowisko', async () => {
    const zalozone = await request.post(`${AUTH}/admin/users`, {
      headers: { apikey: klucz, authorization: `Bearer ${klucz}` },
      data: { email: osoba(1), password: HASLO, email_confirm: true },
    });
    expect(zalozone.status()).toBe(200);
    const { id } = (await zalozone.json()) as { id: string };
    const urzadzenie = randomUUID();
    await sql`insert into redacta.urzadzenia (user_id, znacznik_skrot, potwierdzono)
              values (${id}, ${createHash('sha256').update(urzadzenie).digest('hex')}, now())`;
    const headers = { 'x-redacta-urzadzenie': urzadzenie };
    const wejscie = await request.post('/api/sesja/zaloguj', { headers, data: { email: osoba(1), haslo: HASLO } });
    const { token } = (await wejscie.json()) as { token: string };
    const uprawnienia = async () =>
      (await request.get('/api/uprawnienia', { headers: { ...headers, authorization: `Bearer ${token}` } })).status();
    expect(await uprawnienia()).toBe(200);

    await page.reload();
    await expect(wiersz(osoba(1))).toContainText('Aktywne');
    await page.getByRole('button', { name: 'Cofnij: Osoba 1' }).click();
    await bezBledowDostepnosci(page);
    await page.getByRole('dialog').getByRole('button', { name: 'Cofnij dostęp' }).click();
    await expect(wiersz(osoba(1))).toContainText('Dostęp cofnięty');
    expect(await uprawnienia()).toBe(403);

    await dodajOsobe(page, 'Osoba 4', osoba(4));
    await expect(page.getByText(`Wysłaliśmy zaproszenie na ${osoba(4)}.`)).toBeVisible();
  });

  await test.step('W-05/K6: zmiana stanowisk z 3 na 5 jest w dzienniku', async () => {
    const formularz = page.getByRole('form', { name: 'Dane organizacji' });
    await formularz.getByLabel('Stanowiska, jednostka 1').fill('5');

    // #40: awaria odczytu po udanym zapisie nie zabiera strony ani zmiany wpisanej w innym formularzu.
    await licencja.getByLabel('Ważna do').fill(zaDni(400));
    const odczyt = /\/api\/admin\/organizacje\/[0-9a-f-]{36}$/;
    await page.route(odczyt, (trasa) =>
      trasa.request().method() === 'GET' ? trasa.fulfill({ status: 500, json: { kod: 'blad_serwera' } }) : trasa.fallback());
    await formularz.getByRole('button', { name: 'Zapisz organizację' }).click();
    await expect(formularz.getByText('Zapisano.')).toBeVisible();
    const awaria = page.getByRole('alert').filter({ hasText: 'Nie udało się pobrać danych.' });
    await expect(awaria).toBeInViewport();
    await bezBledowDostepnosci(page);
    await page.unroute(odczyt);
    await awaria.getByRole('button', { name: 'Spróbuj ponownie' }).click();
    await expect(awaria).toHaveCount(0);
    await expect(formularz.getByText('Zapisano.')).toBeVisible();
    await expect(licencja.getByLabel('Ważna do')).toHaveValue(zaDni(400));
    await page.getByRole('link', { name: 'Dziennik zmian tej organizacji' }).click();
    const wpis = wiersz('stanowiska: 3 → 5');
    await expect(wpis).toContainText('Adam Przykładny');
    await expect(wpis).toContainText(/\d{2}\.\d{2}\.\d{4}, \d{2}:\d{2}:\d{2}/);
  });

  await test.step('#74: przy 1440 px data w dzienniku jest w jednym wierszu, a długa nazwa i adres mieszczą się w tabelach', async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    // Dopiero długi wpis ścieśnia kolumnę z datą.
    const uzasadnienie = `Uzasadnienie ${znak} `.repeat(20).trim();
    const organizacja = new URL(page.url()).searchParams.get('organizacja')!;
    await sql`insert into redacta.dziennik (zdarzenie, organizacja_id, po)
              values ('lista.publikacja', ${organizacja}, ${sql.json({ uzasadnienie })})`;
    await page.reload();
    await expect(wiersz(uzasadnienie)).toBeVisible();
    const wierszeTekstu = await page.getByRole('rowheader').evaluateAll((komorki) =>
      komorki.map((k) => {
        const zakres = document.createRange();
        zakres.selectNodeContents(k);
        return new Set([...zakres.getClientRects()].map((r) => Math.round(r.top))).size;
      }),
    );
    expect(wierszeTekstu.length).toBeGreaterThan(1);
    expect(wierszeTekstu).toEqual(wierszeTekstu.map(() => 1));

    const dluga = `${'Przedsiebiorstwo'.repeat(8)}-${znak}`;
    const [o] = await sql<{ id: string }[]>`
      insert into redacta.organizacje (nazwa, nip, typ) values (${dluga}, ${losowyNip()}, 'firma') returning id`;
    await sql`insert into redacta.licencje (organizacja_id) values (${o!.id})`;
    for (const [pozycja, opis, tekst] of [['Klienci', 'Klienci', dluga], ['Konta ISKT', 'Konta ISKT', admin]] as const) {
      await menu.getByRole('link', { name: pozycja }).click();
      await expect(wiersz(tekst)).toBeVisible();
      const nadmiar = await page.getByRole('region', { name: opis, exact: true }).evaluate((e) => e.scrollWidth - e.clientWidth);
      expect(nadmiar, `tabela ${opis}`).toBeLessThanOrEqual(0);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
  });

  await test.step('nowe konto ISKT dostaje zaproszenie, a ostatni administrator zostaje', async () => {
    const ekspert = `e2e-ekspert-${znak}@iskt.example`;
    // Ktoś obcy zakłada wcześniej konto na ten adres. Jego hasło nie może zadziałać w żadnym momencie.
    const obce = 'haslo-obcej-osoby';
    const zarejestrujObcego = async () => {
      const o = await request.post('/api/konto/rejestracja', {
        data: { imie_nazwisko: 'Obca Osoba', email: ekspert, haslo: obce, regulamin: true, klucz: 'obcy-klucz' },
      });
      expect(o.status()).toBe(200);
      expect(await o.json()).toEqual({ stan: 'kod_wyslany' });
    };
    const logowanie = (haslo: string) => request.post('/api/sesja/zaloguj', { data: { email: ekspert, haslo } });
    const obceNieDziala = async () => expect(await (await logowanie(obce)).json()).toEqual({ kod: 'zle_dane' });
    await zarejestrujObcego();
    await menu.getByRole('link', { name: 'Konta ISKT' }).click();
    await page.getByLabel('Imię i nazwisko', { exact: true }).fill('Ewa Ekspercka');
    await page.getByLabel('E-mail', { exact: true }).fill(ekspert);
    await page.getByLabel('Ekspert', { exact: true }).check();
    await page.getByRole('button', { name: 'Dodaj konto' }).click();
    await expect(page.getByText(`Wysłaliśmy zaproszenie na ${ekspert}.`)).toBeVisible();
    await expect(wiersz(ekspert)).toContainText('Czeka na ustawienie hasła');
    const hash = await zWiadomosci(request, ekspert, /\/haslo\/nowe(#zaproszenie=[^"\s]+)"/);
    await obceNieDziala();
    await zarejestrujObcego();
    await obceNieDziala();

    const kontekst = await browser.newContext({ ignoreHTTPSErrors: true, baseURL });
    const strona = await kontekst.newPage();
    await strona.goto(`/haslo/nowe${hash}`);
    await strona.getByLabel('Nowe hasło').fill(HASLO);
    await strona.getByRole('button', { name: 'Zapisz hasło' }).click();
    await expect(strona).toHaveURL('/iskt/');
    await kontekst.close();
    await obceNieDziala();
    expect((await logowanie(HASLO)).status()).toBe(200);

    await page.getByRole('button', { name: 'Zmień: Adam Przykładny' }).click();
    const okno = page.getByRole('dialog');
    await okno.getByLabel('Administrator').uncheck();
    await okno.getByRole('button', { name: 'Zapisz' }).click();
    await expect(okno.getByText('Ostatniego administratora nie można wyłączyć.')).toBeVisible();
  });
});
