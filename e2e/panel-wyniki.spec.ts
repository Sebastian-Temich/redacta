/** Wynik sprawdzenia i wzór zapisu w panelu Worda (W-08, W-04, W-03/K5, W-05/K8) przez prawdziwe API i lokalną bazę. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, createHmac, randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import postgres from 'postgres';
import { plikDocx, stopka, zdanie } from '../apps/panel/src/odczyt/plikTestowy.ts';
import { otworzWAtrapieWorda } from './atrapy/word.ts';

// Testy zakładają organizacje i wersje list w lokalnej bazie, więc nie działają na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const AUTH = 'http://127.0.0.1:55621/auth/v1';
const SKRZYNKA = 'http://127.0.0.1:55624/api/v1';
const HASLO = 'przykladowe-haslo-1';
const START = 'Co sprawdzić w tym dokumencie?';
const DWA_BRAKI = 'Brakuje 2 zapisów';
const FRAZA = 'fraza kontrolna Redacty';
const NAZWA_PLIKU = 'umowa-kontrolna-Redacty';
const dane = (plik: string) => readFileSync(path.join(import.meta.dirname, '../packages/silnik/dane', plik), 'utf8');
const TRESC = dane('lista-przykladowa.json');
const WZOR = (JSON.parse(TRESC) as { punkty: { id: string; wzor?: string }[] }).punkty.find((p) => p.id === 'audyt')!.wzor!;
/** Fikcyjna umowa z 2 brakami: naruszenia i audyt. */
const AKAPITY = (JSON.parse(dane('umowa-przykladowa-2-dwa-braki.json')) as { tekst: string }).tekst.split('\n');

const sql = postgres({
  host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres', max: 1,
  onnotice: () => {},
});

/** Wersje wydane przez ten plik. Baza jest wspólna, więc po teście są wycofywane. */
const wydane: string[] = [];
async function wydaj(): Promise<string> {
  const numer = `${randomInt(1000, 10_000)}.${randomInt(0, 10_000)}`;
  await sql`insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
            values ('umowa_powierzenia', ${numer}, 'opublikowana', ${TRESC}::text::jsonb, now())`;
  wydane.push(numer);
  return numer;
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
const dzisWWarszawie = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(new Date());
const zaDni = (dni: number) =>
  new Date(Date.parse(`${dzisWWarszawie()}T00:00:00Z`) + dni * 86_400_000).toISOString().slice(0, 10);

const naglowek = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const przycisk = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true });
const punkty = (page: Page) => page.getByRole('main').getByRole('listitem').getByRole('link');
const punkt = (page: Page, nazwa: string) => punkty(page).filter({ hasText: nazwa });

/** Umowa z 2 brakami w atrapie Worda: ten sam tekst w pliku i w dokumencie, po którym porusza się panel. */
const otworzUmowe = (page: Page) =>
  otworzWAtrapieWorda(page, {
    akapity: [...AKAPITY, FRAZA],
    pakiet: Buffer.from(
      plikDocx([...AKAPITY, FRAZA].map(zdanie).join(''), {
        'word/footer1.xml': stopka(FRAZA),
        'docProps/core.xml': `<a><dc:title>${NAZWA_PLIKU}</dc:title></a>`,
      }),
    ).toString('base64'),
  });

/** Osoba z licencją do podanego dnia, na znanym komputerze, z otwartą umową. */
async function zalogujOsobe(page: Page, request: APIRequestContext, waznaDo: string) {
  const znak = randomUUID().slice(0, 8);
  const email = `wyniki-${znak}@gmina.example`;
  const [o] = await sql<{ id: string }[]>`
    insert into redacta.organizacje (nazwa, nip, typ) values (${`Gmina Wynikowa ${znak}`}, ${losowyNip()}, 'samorzad') returning id`;
  const [j] = await sql<{ id: string }[]>`
    insert into redacta.jednostki (organizacja_id, nazwa) values (${o!.id}, 'Urząd Wynikowy') returning id`;
  await sql`
    insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy)
    values (${o!.id}, 'aktywna', current_date - 100, ${waznaDo}, current_date - 100, array['umowa_powierzenia'])`;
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

  await otworzUmowe(page);
  await page.addInitScript((z) => localStorage.setItem('partycja-redacta-urzadzenie', JSON.stringify(z)), urzadzenie);
  await page.goto('/panel/');
  await page.getByLabel('E-mail służbowy').fill(email);
  await page.getByLabel('Hasło', { exact: true }).fill(HASLO);
  const zapytanie = page.waitForRequest((z) => new URL(z.url()).pathname === '/api/uprawnienia');
  await przycisk(page, 'Zaloguj się').click();
  const { authorization } = await (await zapytanie).allHeaders();
  return { organizacja: o!.id, headers: { authorization: authorization!, 'x-redacta-urzadzenie': urzadzenie } };
}

async function sprawdzDokument(page: Page) {
  await expect(naglowek(page, START)).toBeVisible();
  await expect(page.getByRole('radio', { name: /^Umowa powierzenia/ })).toBeChecked();
  await przycisk(page, 'Sprawdź dokument').click();
  await expect(naglowek(page, DWA_BRAKI)).toBeVisible();
}

async function sprawdzEkran(page: Page) {
  const rozmiar = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'szerokość przy 320 px').toBeLessThanOrEqual(320);
  await page.setViewportSize(rozmiar);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  expect(await page.locator('body').innerText()).not.toMatch(/zgodn\p{L}* z (praw|przepis|rodo)/iu);
}

type Atrapa = { atrapaWorda: { zapisy: string[]; zaznaczenie?: string } };

test('W-08/K1, K3, K5: od „Sprawdź dokument” przez 2 braki do punktu ze wzorem, bez tekstu umowy w ruchu', async ({ page, request }) => {
  const wersja = await wydaj();
  const ruch: string[] = [];
  const zapytania: Promise<void>[] = [];
  page.on('request', (z) => {
    ruch.push(`${z.method()} ${z.url()} ${z.postData() ?? ''}`);
    zapytania.push(z.allHeaders().then((n) => void ruch.push(JSON.stringify(n)), () => {}));
  });
  const { organizacja } = await zalogujOsobe(page, request, zaDni(30));
  const zapis = page.waitForResponse((o) => new URL(o.url()).pathname === '/api/sprawdzenia');
  await sprawdzDokument(page);

  await expect(punkty(page)).toHaveCount(12);
  await expect(punkty(page).filter({ hasText: 'Brakuje zapisu' })).toHaveText([/^Termin zgłaszania naruszeń/, /^Prawo do audytu/]);
  await expect(punkty(page).filter({ hasText: 'Zapis jest, sprawdź treść' })).toHaveCount(10);
  await expect(
    page.getByText(`Lista „Umowa powierzenia”, wersja ${wersja}, stan prawny na 1 stycznia 2026. Wynik nie zastępuje porady prawnej.`),
  ).toBeVisible();
  await sprawdzEkran(page);
  await przycisk(page, 'Brakuje 2').click();
  await expect(punkty(page)).toHaveCount(2);

  await punkt(page, 'Prawo do audytu').click();
  await expect(naglowek(page, 'Prawo do audytu')).toBeVisible();
  await expect(naglowek(page, 'Prawo do audytu')).toBeFocused();
  await expect(page.getByText(WZOR)).toBeVisible();
  await sprawdzEkran(page);

  await page.getByRole('link', { name: 'Wszystkie wyniki' }).click();
  await przycisk(page, 'Wszystkie 12').click();
  await punkt(page, 'Rodzaj danych i osoby').click();
  await expect(page.locator('mark')).toHaveText('kategorie danych');
  await przycisk(page, 'Pokaż w dokumencie: miejsce 1').click();
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Atrapa).atrapaWorda.zaznaczenie))
    .toBe('kategorie danych');
  await sprawdzEkran(page);
  expect(await page.evaluate(() => (globalThis as unknown as Atrapa).atrapaWorda.zapisy), 'polecenia zmieniające dokument').toEqual([]);

  expect((await zapis).status()).toBe(200);
  const zapisane = await sql`
    select l.numer, s.zakres, count(*)::int as punkty, count(*) filter (where w.stan = 'brak')::int as braki
    from redacta.sprawdzenia s join redacta.wersje_list l on l.id = s.wersja_id
      join redacta.wyniki_sprawdzen w on w.osoba_id = s.osoba_id and w.sprawdzenie_id = s.id
    where s.organizacja_id = ${organizacja} group by 1, 2`;
  expect([...zapisane]).toEqual([{ numer: wersja, zakres: 'dokument', punkty: 12, braki: 2 }]);

  await Promise.all(zapytania);
  for (const sciezka of ['/api/sprawdzenia', '/api/wzory/audyt']) {
    expect(ruch.some((z) => z.includes(sciezka)), `nagranie obejmuje ${sciezka}`).toBe(true);
  }
  for (const tekst of [FRAZA, NAZWA_PLIKU, 'dziennika zajęć', 'kategorie danych']) {
    const kodowania = [tekst, encodeURIComponent(tekst), Buffer.from(tekst).toString('base64').slice(0, 16)];
    for (const k of kodowania) expect(ruch.filter((z) => z.includes(k)), k).toEqual([]);
  }
  expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage)))).not.toContain(FRAZA);
});

test('W-04/K1, K2, W-08/K6, W-03/K5: dzień po terminie jest wzór i pasek, a po 15 dniach same braki bez wzoru', async ({ page, request }) => {
  const wersja = await wydaj();
  const { organizacja, headers } = await zalogujOsobe(page, request, zaDni(-1));
  const wzor = () => request.get(`/api/wzory/audyt?lista=umowa_powierzenia&wersja=${wersja}`, { headers });
  await expect(page.getByText(/^Minął termin płatności\. Pełny dostęp działa do /)).toBeVisible();
  await sprawdzDokument(page);
  await punkt(page, 'Prawo do audytu').click();
  await expect(page.getByText(WZOR)).toBeVisible();
  expect((await wzor()).status()).toBe(200);

  await sql`update redacta.licencje set wazna_do = ${zaDni(-15)} where organizacja_id = ${organizacja}`;
  await page.goto('/panel/');
  await expect(page.getByRole('heading', { level: 1, name: /^Licencja wygasła/ })).toBeVisible();
  await przycisk(page, 'Pokaż same braki').click();
  await sprawdzDokument(page);
  await punkt(page, 'Prawo do audytu').click();
  await expect(page.getByText('Art. 28 ust. 3 lit. h RODO')).toBeVisible();
  await expect(page.getByText('Przykładowe zalecenie: dopisz prawo do audytu.')).toBeVisible();
  await expect(page.getByText('Wzory zapisów wrócą po odnowieniu licencji.')).toBeVisible();
  await expect(page.getByText(WZOR)).toHaveCount(0);
  await sprawdzEkran(page);

  const odmowa = await wzor();
  expect(odmowa.status()).toBe(403);
  expect(await odmowa.json()).toEqual({ kod: 'licencja_wygasla' });
});

// W-05/K8 ----------------------------------------------------------------------------------------------------------

/** Kod TOTP (RFC 6238, SHA-1, 30 s, 6 cyfr) z klucza w base32, tak jak liczy go aplikacja w telefonie. */
function kodTotp(sekret: string): string {
  const bity = [...sekret.replace(/=+$/, '')]
    .map((z) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(z).toString(2).padStart(5, '0'))
    .join('');
  const licznik = Buffer.alloc(8);
  licznik.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const skrot = createHmac('sha1', Buffer.from((bity.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)))).update(licznik).digest();
  return String((skrot.readUInt32BE(skrot.at(-1)! & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** Czeka na wiadomość pasującą do wzorca i zwraca jego pierwszą grupę. */
async function zWiadomosci(request: APIRequestContext, adres: string, wzorzec: RegExp): Promise<string> {
  let wynik = '';
  await expect
    .poll(async () => {
      const o = await request.get(`${SKRZYNKA}/search`, { params: { query: `to:${adres}` } });
      for (const { ID } of ((await o.json()) as { messages: { ID: string }[] }).messages) {
        const w = (await (await request.get(`${SKRZYNKA}/message/${ID}`)).json()) as { Text: string; HTML: string };
        wynik = wzorzec.exec(`${w.Text}\n${w.HTML}`)?.[1] ?? '';
        if (wynik) break;
      }
      return wynik;
    }, { message: `${wzorzec} w wiadomości do ${adres}` })
    .not.toBe('');
  return wynik;
}

async function zalogujAdministratora(page: Page) {
  const email = `e2e-wyniki-${randomUUID().slice(0, 8)}@iskt.example`;
  await sql`delete from auth.users where email like 'e2e-%@iskt.example'`;
  const polecenie = spawnSync('node', ['scripts/dev/pierwszy-administrator.ts', '--email', email, '--imie', 'Adam Przykładny'], {
    encoding: 'utf8',
    input: `${HASLO}\n`,
    env: { ...process.env, SUPABASE_SERVICE_ROLE_KEY: kluczSystemowy() },
  });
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

test('W-05/K8: dostęp pokazowy bez umowy na 14 dni wystarcza, żeby osoba sprawdziła fikcyjną umowę', async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  await wydaj();
  await zalogujAdministratora(page);
  const znak = randomUUID().slice(0, 8);
  const email = `pokaz-${znak}@gmina.example`;
  await page.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: 'Klienci' }).click();
  await page.getByRole('link', { name: 'Dodaj organizację' }).click();
  await page.getByLabel('Nazwa organizacji').fill(`Gmina Pokazowa ${znak}`);
  await page.getByLabel('NIP', { exact: true }).fill(losowyNip());
  await page.getByLabel('Typ', { exact: true }).selectOption('samorzad');
  await page.getByLabel('Jednostka 1', { exact: true }).fill('Urząd Pokazowy');
  await page.getByRole('button', { name: 'Dodaj organizację' }).click();
  await expect(naglowek(page, `Gmina Pokazowa ${znak}`)).toBeVisible();

  const licencja = page.getByRole('form', { name: 'Licencja' });
  await licencja.getByLabel('Umowa powierzenia', { exact: true }).check();
  await licencja.getByLabel('Dostęp pokazowy').check();
  await licencja.getByLabel('Ważna do').fill(zaDni(14));
  await licencja.getByRole('button', { name: 'Zapisz licencję' }).click();
  await expect(licencja.getByText('Zapisano.')).toBeVisible();
  await page.getByLabel('Imię i nazwisko', { exact: true }).fill('Ewa Pokazowa');
  await page.getByLabel('E-mail osoby', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Nadaj dostęp' }).click();
  await expect(page.getByText(`Wysłaliśmy zaproszenie na ${email}.`)).toBeVisible();

  const kontekst = await browser.newContext({ ignoreHTTPSErrors: true, baseURL: baseURL! });
  const word = await kontekst.newPage();
  await word.goto(`/rejestracja${await zWiadomosci(request, email, /\/rejestracja(#zaproszenie=[0-9a-f]{64})/)}`);
  await expect(word.getByLabel('E-mail')).toHaveValue(email);
  await word.getByLabel('Hasło').fill(HASLO);
  await word.getByLabel('Akceptuję regulamin').check();
  await przycisk(word, 'Załóż konto').click();
  await expect(word).toHaveURL('/potwierdz');
  await word.getByLabel('Kod z wiadomości').fill(await zWiadomosci(request, email, /\b(\d{6})\b/));
  await przycisk(word, 'Potwierdź').click();
  await expect(word.locator('#dostep')).toBeVisible();

  await otworzUmowe(word);
  await word.goto('/panel/');
  await word.getByLabel('E-mail służbowy').fill(email);
  await word.getByLabel('Hasło', { exact: true }).fill(HASLO);
  await przycisk(word, 'Zaloguj się').click();
  await word.getByLabel('Kod z wiadomości').fill(await zWiadomosci(request, email, /panelu Redacta w Wordzie:\s*(\d{6})/));
  await przycisk(word, 'Potwierdź').click();
  await sprawdzDokument(word);
  await expect(word.getByText('Dostęp pokazowy. Używaj tylko dokumentów fikcyjnych.')).toBeVisible();
  await punkt(word, 'Prawo do audytu').click();
  await expect(word.getByText(WZOR)).toBeVisible();
  await kontekst.close();

  await page.reload();
  await expect(page.locator('.naglowek .stan')).toHaveText('Próbna');
  await expect(licencja.getByLabel('Umowa powierzenia podpisana')).not.toBeChecked();
});
