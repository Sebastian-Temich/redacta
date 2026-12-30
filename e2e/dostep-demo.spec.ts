/** Wybór dostępu po rejestracji: demo i prośba przez organizację (W-22/K1, K2, K7) na prawdziwym API i lokalnej bazie. */
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import postgres from 'postgres';
import { plikDocx, zdanie } from '../apps/panel/src/odczyt/plikTestowy.ts';
import { otworzWAtrapieWorda } from './atrapy/word.ts';
import { pilnujWygladu, SERWIS } from './pomoc/wyglad.ts';

test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const HASLO = 'przykladowe-haslo-1';
const SKRZYNKA = 'http://127.0.0.1:55624/api/v1';
const TRESC = readFileSync(path.join(import.meta.dirname, '../packages/silnik/dane/lista-przykladowa.json'), 'utf8');
const PO_PROSBIE = 'ISKT potwierdzi prośbę z Twoją organizacją i wyśle Ci wiadomość.';
const AWARIA = 'Nie udało się połączyć z serwisem. Spróbuj ponownie za chwilę.';

const sql = postgres({
  host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres', max: 1,
  onnotice: () => {},
});

const wydane: string[] = [];
test.beforeAll(async ({ request }) => {
  // Pierwsze wywołanie funkcji pobiera jej zależności.
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
});
test.afterEach(async () => {
  // Baza jest wspólna dla wszystkich plików, więc wydana wersja listy nie może w niej zostać.
  if (wydane.length) {
    await sql`update redacta.wersje_list set stan = 'wycofana'
              where lista_id = 'umowa_powierzenia' and stan = 'opublikowana' and numer in ${sql(wydane.splice(0))}`;
  }
});
test.afterAll(() => sql.end());

const nowyAdres = () => `dostep-${randomUUID()}@example.com`;
const naglowek = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const przycisk = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true });
const odnosnik = (page: Page, name: string | RegExp) => page.getByRole('main').getByRole('link', { name, exact: true });
const alert = (page: Page) => page.getByRole('main').getByRole('alert').filter({ visible: true });
const odGory = (page: Page) => expect.poll(() => page.evaluate(() => scrollY), 'ekran otwarty od góry').toBe(0);

async function kodZeSkrzynki(request: APIRequestContext, email: string) {
  let id: string | undefined;
  await expect.poll(async () => {
    const o = await request.get(`${SKRZYNKA}/search`, { params: { query: `to:${email}` } });
    id = ((await o.json()) as { messages: { ID: string }[] }).messages[0]?.ID;
    return id;
  }).toBeTruthy();
  const { Text } = (await (await request.get(`${SKRZYNKA}/message/${id!}`)).json()) as { Text: string };
  return /\b\d{6}\b/.exec(Text)![0];
}

async function zarejestruj(page: Page, request: APIRequestContext, email: string) {
  await page.goto('/rejestracja');
  await page.getByLabel('Imię i nazwisko').fill('Maria Przykładna');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Hasło').fill(HASLO);
  await page.getByLabel('Akceptuję regulamin').check();
  await przycisk(page, 'Załóż konto').click();
  await expect(page).toHaveURL('/potwierdz');
  await page.getByLabel('Kod z wiadomości').fill(await kodZeSkrzynki(request, email));
  await przycisk(page, 'Potwierdź').click();
}

/** Losowy NIP z poprawną cyfrą kontrolną: baza jest wspólna dla obu przeglądarek. */
function losowyNip(): string {
  for (;;) {
    const cyfry = Array.from({ length: 9 }, () => randomInt(1, 10));
    const kontrolna = [6, 5, 7, 2, 3, 4, 5, 6, 7].reduce((s, w, i) => s + w * cyfry[i]!, 0) % 11;
    if (kontrolna < 10) return [...cyfry, kontrolna].join('');
  }
}

async function zaznaczZgody(page: Page) {
  for (const zgoda of await page.getByRole('checkbox').all()) await zgoda.check();
}

test('W-22/K1: adres z listy organizacji prowadzi po kodzie od razu do aktywnego konta', async ({ page, request }) => {
  const email = nowyAdres();
  const znak = randomUUID().slice(0, 8);
  const [o] = await sql<{ id: string }[]>`
    insert into redacta.organizacje (nazwa, nip, typ) values (${`Gmina Wybrana ${znak}`}, ${losowyNip()}, 'samorzad') returning id`;
  const [j] = await sql<{ id: string }[]>`
    insert into redacta.jednostki (organizacja_id, nazwa) values (${o!.id}, 'Urząd') returning id`;
  await sql`insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy)
            values (${o!.id}, 'aktywna', current_date - 10, current_date + 30, current_date - 10, array['umowa_powierzenia'])`;
  await sql`insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan)
            values (${o!.id}, ${j!.id}, 'Maria Przykładna', ${email}, 'uzytkownik', 'zaproszona')`;

  const adresy: string[] = [];
  page.on('framenavigated', (r) => adresy.push(new URL(r.url()).pathname));
  await zarejestruj(page, request, email);
  await expect(page.locator('#dostep')).toHaveText('Aktywny');
  await expect(page).toHaveURL('/konto');
  expect(adresy, 'bez ekranu wyboru').not.toContain('/dostep');
  // Kto ma dostęp, nie wybiera go drugi raz.
  await page.goto('/dostep');
  await expect(page).toHaveURL('/konto');
});

test('W-22/K1, K2: osoba spoza list wybiera „Dla siebie”, włącza demo i pracuje w Wordzie bez działania ISKT', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(90_000);
  const numer = `${randomInt(1000, 10_000)}.${randomInt(0, 10_000)}`;
  await sql`insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
            values ('umowa_powierzenia', ${numer}, 'opublikowana', ${TRESC}::text::jsonb, now())`;
  wydane.push(numer);
  const sprawdz = pilnujWygladu(page, SERWIS);
  const email = nowyAdres();
  await zarejestruj(page, request, email);

  await expect(page).toHaveURL('/dostep');
  await expect(naglowek(page, 'Jak chcesz korzystać z Redacty?')).toBeVisible();
  await sprawdz('/dostep');
  await page.setViewportSize({ width: 390, height: 500 });
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await odnosnik(page, /^Dla siebie/).click();
  await expect(naglowek(page, 'Wypróbuj Redactę w trybie demo')).toBeVisible();
  await odGory(page);
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.getByLabel('Będę używać Redacty do pracy zawodowej').check();
  await przycisk(page, 'Włącz tryb demo').click();
  await expect(alert(page)).toHaveText('Zaznacz wszystkie zgody, aby włączyć demo.');
  await expect(page.getByLabel('Akceptuję regulamin trybu demo')).toBeFocused();
  await sprawdz('/dostep/demo z błędem');

  await zaznaczZgody(page);
  await przycisk(page, 'Włącz tryb demo').dblclick();
  await expect(page).toHaveURL('/konto');
  await expect(page.getByText('Tryb demo jest włączony.')).toBeVisible();
  await expect(page.locator('#dostep')).toHaveText('Tryb demo');
  await expect(page.locator('#sprawdzenia')).toHaveText('Wykorzystano 0 z 5');
  await expect(page.getByRole('heading', { name: 'Co po zakończeniu demo?' })).toBeVisible();
  await odGory(page);
  await sprawdz('/konto, demo');

  const [konto] = await sql<{ id: string }[]>`select id from auth.users where email = ${email}`;
  const urzadzenie = randomUUID();
  await sql`insert into redacta.urzadzenia (user_id, znacznik_skrot, potwierdzono)
            values (${konto!.id}, ${createHash('sha256').update(urzadzenie).digest('hex')}, now())`;
  const komputer = await browser.newContext({ ignoreHTTPSErrors: true, baseURL: new URL(page.url()).origin });
  const word = await komputer.newPage();
  const umowa = plikDocx(zdanie('Umowa powierzenia przetwarzania danych'));
  await otworzWAtrapieWorda(word, { pakiet: Buffer.from(umowa).toString('base64') });
  await word.addInitScript((z) => localStorage.setItem('partycja-redacta-urzadzenie', JSON.stringify(z)), urzadzenie);
  await word.goto('/panel/');
  await word.getByLabel('E-mail służbowy').fill(email);
  await word.getByLabel('Hasło', { exact: true }).fill(HASLO);
  await przycisk(word, 'Zaloguj się').click();
  await expect(naglowek(word, 'Co sprawdzić w tym dokumencie?')).toBeVisible();
  await expect(word.getByRole('radio', { name: /^Umowa powierzenia/ })).toBeChecked();
  await przycisk(word, 'Sprawdź dokument').click();
  await expect(word.getByRole('group', { name: 'Pokaż wyniki' })).toBeVisible();
  await komputer.close();

  await expect(async () => {
    await page.reload();
    await expect(page.locator('#sprawdzenia')).toHaveText('Wykorzystano 1 z 5', { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
});

test('W-22/K7: prośba wysłana dwa razy jest jedna, ma ostatnie dane i nie daje dostępu', async ({ page, request }) => {
  const sprawdz = pilnujWygladu(page, SERWIS);
  const email = nowyAdres();
  await zarejestruj(page, request, email);
  await odnosnik(page, /^Przez organizację/).click();
  await expect(naglowek(page, 'Poproś o dostęp')).toBeVisible();
  await przycisk(page, 'Wyślij prośbę').click();
  await expect(alert(page)).toHaveText('Wpisz nazwę organizacji.');
  await expect(page.getByLabel('Nazwa organizacji')).toBeFocused();
  await sprawdz('/dostep/organizacja z błędem');

  const wyslij = async (nazwa: string, rodzaj: string, nip: string) => {
    await page.getByLabel('Nazwa organizacji').fill(nazwa);
    await page.getByLabel('Rodzaj organizacji').selectOption(rodzaj);
    await page.getByLabel('NIP (nieobowiązkowo)').fill(nip);
    await przycisk(page, 'Wyślij prośbę').click();
  };
  await wyslij('Gmina Wzorcowa', 'Samorząd', '1234563219');
  await expect(alert(page)).toHaveText('NIP ma 10 cyfr. Sprawdź numer.');
  await expect(page.getByLabel('NIP (nieobowiązkowo)')).toBeFocused();
  await wyslij('Gmina Wzorcowa', 'Samorząd', '');
  await expect(page).toHaveURL('/konto');
  await expect(naglowek(page, 'Konto czeka na dostęp')).toBeVisible();
  await expect(page.getByText(PO_PROSBIE)).toBeVisible();
  await expect(odnosnik(page, 'Wypróbuj tryb demo')).toHaveAttribute('href', '/dostep/demo');
  await sprawdz('/konto po prośbie');

  await odnosnik(page, 'Poproś o dostęp').click();
  await expect(page).toHaveURL('/dostep/organizacja');
  await wyslij('Firma Wzorcowa', 'Firma', '123-456-32-18');
  await expect(naglowek(page, 'Konto czeka na dostęp')).toBeVisible();
  expect([
    ...(await sql`select p.organizacja, p.rodzaj, p.nip, p.stan from redacta.prosby_o_dostep p
                  join auth.users u on u.id = p.user_id where u.email = ${email}`),
  ]).toEqual([{ organizacja: 'Firma Wzorcowa', rodzaj: 'firma', nip: '1234563218', stan: 'czeka' }]);

  const token = await page.evaluate(() => (JSON.parse(sessionStorage.getItem('redacta.sesja')!) as { token: string }).token);
  for (const sciezka of ['/api/uprawnienia', '/api/listy', '/api/wzory/1']) {
    const o = await request.get(sciezka, { headers: { authorization: `Bearer ${token}` } });
    expect(o.status(), sciezka).toBeGreaterThanOrEqual(400);
  }
});

test('stany z karty: włączanie, awaria i demo wykorzystane na usuniętym koncie', async ({ page }) => {
  const sprawdz = pilnujWygladu(page, SERWIS);
  // Odpowiedzi podstawia test; prawdziwe API sprawdzają testy wyżej i dostep.test.ts.
  await page.goto('/logowanie');
  await page.evaluate(() => sessionStorage.setItem('redacta.sesja', '{"token":"x","token_odnowienia":"x"}'));
  await page.route('**/api/konto', (trasa) =>
    trasa.fulfill({
      json: {
        imie_nazwisko: 'Maria Przykładna', email: 'osoba@example.com', wybor_dostepu: true, prosba: null,
        dostep: { stan: 'czeka', plan: null, listy: [], wazna_do: null, pelny_dostep_do: null, organizacja: null, jednostka: null },
      },
    }),
  );
  await page.route('**/api/zapisy/moje', (trasa) => trasa.fulfill({ json: { zapisany: false } }));
  let pusc = () => {};
  const czekaj = new Promise<void>((ok) => (pusc = ok));
  let odmowa = false;
  await page.route('**/api/dostep/demo', async (trasa) => {
    await czekaj;
    await (odmowa ? trasa.fulfill({ status: 409, json: { kod: 'demo_wykorzystane' } }) : trasa.abort());
  });
  await page.goto('/dostep/demo');
  await zaznaczZgody(page);
  await przycisk(page, 'Włącz tryb demo').click();
  await expect(przycisk(page, 'Włączamy demo…')).toBeDisabled();
  pusc();
  await expect(alert(page)).toHaveText(AWARIA);
  await expect(przycisk(page, 'Włącz tryb demo')).toBeFocused();

  odmowa = true;
  await przycisk(page, 'Włącz tryb demo').click();
  await expect(naglowek(page, 'Konto czeka na dostęp')).toBeVisible();
  await expect(
    page.getByText('Tryb demo był już włączony na koncie z tym adresem e-mail. Możesz poprosić o dostęp przez organizację.'),
  ).toBeVisible();
  await expect(odnosnik(page, 'Poproś o dostęp')).toBeVisible();
  await expect(odnosnik(page, 'Wypróbuj tryb demo')).toHaveCount(0);
  await sprawdz('/konto po odmowie demo');
});

test('„Przejdź do treści” na ekranach dostępu nie zmienia adresu, a bez sesji wraca się do logowania', async ({ page }) => {
  await page.goto('/logowanie');
  await page.evaluate(() => sessionStorage.setItem('redacta.sesja', '{"token":"x","token_odnowienia":"x"}'));
  await page.route('**/api/konto', (trasa) => trasa.abort());
  // Safari na Macu pomija odnośniki przy samym Tab; w CI (Linux) nie.
  const tab = process.platform === 'darwin' && test.info().project.name === 'webkit' ? 'Alt+Tab' : 'Tab';
  const adresy = ['/dostep', '/dostep/demo', '/dostep/organizacja', '/konto#konto'];
  for (const adres of adresy) {
    await page.goto(adres);
    await page.keyboard.press(tab);
    await expect(page.getByRole('link', { name: 'Przejdź do treści', exact: true }), adres).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('main'), adres).toBeFocused();
    await expect(page).toHaveURL(adres);
  }
  await page.unroute('**/api/konto');
  for (const adres of adresy) {
    await page.evaluate(() => sessionStorage.clear());
    await page.goto(adres);
    await expect(page, adres).toHaveURL('/logowanie');
  }
});
