/** Decyzje przy wynikach w panelu Worda (W-11, W-08/K4) przez prawdziwe API i lokalną bazę. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import postgres from 'postgres';
import { plikDocx, zdanie } from '../apps/panel/src/odczyt/plikTestowy.ts';
import { otworzWAtrapieWorda } from './atrapy/word.ts';

// Testy zakładają organizacje i wersje list w lokalnej bazie, więc nie działają na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const AUTH = 'http://127.0.0.1:55621/auth/v1';
const HASLO = 'przykladowe-haslo-1';
const START = 'Co sprawdzić w tym dokumencie?';
const DWA_BRAKI = 'Brakuje 2 zapisów';
const AUDYT = 'Prawo do audytu';
const KRYTYCZNY = 'Rodzaj danych i osoby';
const FRAZA = 'fraza kontrolna Redacty';
const WSTAWIONO = 'Zapis wstawiony jako śledzona zmiana.';
const dane = (plik: string) => readFileSync(path.join(import.meta.dirname, '../packages/silnik/dane', plik), 'utf8');
const TRESC = dane('lista-przykladowa.json');
const WZOR = (JSON.parse(TRESC) as { punkty: { id: string; wzor?: string }[] }).punkty.find((p) => p.id === 'audyt')!.wzor!;
/** Fikcyjna umowa z 2 brakami: naruszenia i audyt. */
const AKAPITY = [...(JSON.parse(dane('umowa-przykladowa-2-dwa-braki.json')) as { tekst: string }).tekst.split('\n'), FRAZA];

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

const naglowek = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const przycisk = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true });
const punkt = (page: Page, nazwa: string) =>
  page.getByRole('main').getByRole('listitem').getByRole('link').filter({ hasText: nazwa });
const wszystkieWyniki = (page: Page) => page.getByRole('link', { name: 'Wszystkie wyniki' }).click();

/** Osoba z licencją, na znanym komputerze, z otwartą umową i zapisanym sprawdzeniem. */
async function sprawdzUmowe(page: Page, request: APIRequestContext) {
  await wydaj();
  const znak = randomUUID().slice(0, 8);
  const email = `decyzje-${znak}@gmina.example`;
  const [o] = await sql<{ id: string }[]>`
    insert into redacta.organizacje (nazwa, nip, typ) values (${`Gmina Decyzyjna ${znak}`}, ${losowyNip()}, 'samorzad') returning id`;
  const [j] = await sql<{ id: string }[]>`
    insert into redacta.jednostki (organizacja_id, nazwa) values (${o!.id}, 'Urząd Decyzyjny') returning id`;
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

  await otworzWAtrapieWorda(page, {
    akapity: AKAPITY,
    pakiet: Buffer.from(plikDocx(AKAPITY.map(zdanie).join(''))).toString('base64'),
  });
  await page.addInitScript((z) => localStorage.setItem('partycja-redacta-urzadzenie', JSON.stringify(z)), urzadzenie);
  await page.goto('/panel/');
  await page.getByLabel('E-mail służbowy').fill(email);
  await page.getByLabel('Hasło', { exact: true }).fill(HASLO);
  const zapytanie = page.waitForRequest((z) => new URL(z.url()).pathname === '/api/uprawnienia');
  await przycisk(page, 'Zaloguj się').click();
  const { authorization } = await (await zapytanie).allHeaders();

  const zapis = page.waitForResponse((z) => new URL(z.url()).pathname === '/api/sprawdzenia' && z.request().method() === 'POST');
  await expect(naglowek(page, START)).toBeVisible();
  await expect(page.getByRole('radio', { name: /^Umowa powierzenia/ })).toBeChecked();
  await przycisk(page, 'Sprawdź dokument').click();
  await expect(naglowek(page, DWA_BRAKI)).toBeVisible();
  const odpowiedz = await zapis;
  expect(odpowiedz.status()).toBe(200);
  const { id } = (await odpowiedz.json()) as { id: string };
  return { id, headers: { authorization: authorization!, 'x-redacta-urzadzenie': urzadzenie } };
}

const decyzje = async (sprawdzenie: string) => [
  ...(await sql<{ punkt_id: string; decyzja: string | null; powod: string | null; numer: number }[]>`
    select punkt_id, decyzja, powod, numer from redacta.decyzje where sprawdzenie_id = ${sprawdzenie} order by punkt_id`),
];

interface Word {
  akapity: string[];
  zmiany: { type: string; text: string }[];
  komentarze: { content: string }[];
  tryb: string;
  zapisy: string[];
  ochrona: string;
  pulpit: number;
}
type Okno = { atrapaWorda: Word };
const word = (page: Page) =>
  page.evaluate(() => {
    const { akapity, zmiany, tryb, zapisy } = (globalThis as unknown as Okno).atrapaWorda;
    return { akapity, zmiany: zmiany.map(({ type, text }) => ({ type, text })), tryb, zapisy };
  });

const KOMENTARZ =
  'Redacta: Prawo do audytu. Przykładowe zalecenie: dopisz prawo do audytu. Podstawa: Art. 28 ust. 3 lit. h RODO.';
const trescKomentarzy = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as Okno).atrapaWorda.komentarze.map((k) => k.content));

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

test('W-11/K1, K2, K3, K6, K8: od wyniku przez punkt do decyzji, wstawienie raz i cofnięcie', async ({ page, request }) => {
  const ruch: string[] = [];
  page.on('request', (z) => void ruch.push(`${z.method()} ${z.url()} ${z.postData() ?? ''}`));
  const { id } = await sprawdzUmowe(page, request);

  await punkt(page, AUDYT).click();
  await expect(przycisk(page, 'Wstaw zapis')).toBeVisible();
  await expect(przycisk(page, 'Pomiń')).toBeVisible();
  await expect(przycisk(page, 'Treść wystarcza')).toHaveCount(0);
  await sprawdzEkran(page);
  expect((await word(page)).zapisy, 'bez decyzji nic nie zmienia dokumentu').toEqual([]);

  await przycisk(page, 'Wstaw zapis').dblclick();
  await expect(page.getByText(WSTAWIONO)).toBeFocused();
  const poWstawieniu = await word(page);
  expect(poWstawieniu.zmiany).toEqual([{ type: 'Added', text: WZOR }]);
  expect(poWstawieniu.tryb).toBe('Off');
  await expect.poll(() => decyzje(id)).toEqual([{ punkt_id: 'audyt', decyzja: 'wstawiono', powod: null, numer: 1 }]);
  await expect(przycisk(page, 'Cofnij')).toBeEnabled();
  await sprawdzEkran(page);

  await przycisk(page, 'Cofnij').click();
  await expect(przycisk(page, 'Wstaw zapis')).toBeVisible();
  expect(await word(page)).toMatchObject({ akapity: AKAPITY, zmiany: [], tryb: 'Off' });
  await expect.poll(async () => (await decyzje(id))[0]!.decyzja).toBeNull();

  await wszystkieWyniki(page);
  await punkt(page, KRYTYCZNY).click();
  await przycisk(page, 'Treść wystarcza').click();
  await expect(page.getByText('Oznaczono jako sprawdzone przez Ciebie.')).toBeVisible();
  await expect.poll(async () => (await decyzje(id)).find((d) => d.punkt_id === 'rodzaj-danych')?.decyzja).toBe('sprawdzone');
  await page.getByRole('link', { name: 'Następny wynik' }).click();
  await expect(naglowek(page, KRYTYCZNY)).toHaveCount(0);
  await expect(przycisk(page, 'Pomiń')).toBeVisible();

  expect(ruch.some((z) => z.startsWith('PUT') && z.includes('/decyzje/audyt')), 'nagranie obejmuje decyzje').toBe(true);
  for (const tekst of [FRAZA, 'kategorie danych', WZOR]) {
    for (const k of [tekst, encodeURIComponent(tekst)]) expect(ruch.filter((z) => z.includes(k)), k).toEqual([]);
  }
});

test('W-11/K3, E-003: komentarz ma treść z listy, powstaje raz, a „Cofnij” go usuwa', async ({ page, request }) => {
  const ruch: string[] = [];
  page.on('request', (z) => void ruch.push(`${z.url()} ${z.postData() ?? ''}`));
  const { id } = await sprawdzUmowe(page, request);
  await punkt(page, AUDYT).click();
  await przycisk(page, 'Dodaj komentarz').dblclick();
  await expect(page.getByText('Komentarz dodany. W raporcie: do przeglądu.')).toBeFocused();
  expect(await trescKomentarzy(page)).toEqual([KOMENTARZ]);
  await expect.poll(() => decyzje(id)).toEqual([{ punkt_id: 'audyt', decyzja: 'komentarz', powod: null, numer: 1 }]);
  await sprawdzEkran(page);

  await przycisk(page, 'Cofnij').click();
  await expect(przycisk(page, 'Dodaj komentarz')).toBeVisible();
  expect(await trescKomentarzy(page)).toEqual([]);
  expect(await word(page)).toMatchObject({ akapity: AKAPITY, zmiany: [], tryb: 'Off' });
  await expect.poll(async () => (await decyzje(id))[0]!.decyzja).toBeNull();
  expect(ruch.filter((z) => z.includes(KOMENTARZ) || z.includes(FRAZA))).toEqual([]);
});

test('W-11/K4: krytycznego wyniku nie da się pominąć bez powodu, także przez API', async ({ page, request }) => {
  const { id, headers } = await sprawdzUmowe(page, request);
  await punkt(page, KRYTYCZNY).click();
  await przycisk(page, 'Pomiń').click();
  const powod = page.getByLabel('Dlaczego pomijasz krytyczny wynik?');
  await expect(powod).toBeFocused();
  await przycisk(page, 'Pomiń wynik').click();
  await expect(page.getByText('Wybierz powód. Zapiszemy go w raporcie.')).toBeVisible();
  await sprawdzEkran(page);

  const zapisz = (data: unknown) => request.put(`/api/sprawdzenia/${id}/decyzje/rodzaj-danych`, { headers, data });
  const odmowa = await zapisz({ numer: 1, decyzja: 'pominieto' });
  expect(odmowa.status()).toBe(422);
  expect(await odmowa.json()).toEqual({ kod: 'brak_powodu' });
  expect((await zapisz({ numer: 1, decyzja: 'pominieto', powod: 'własny powód' })).status()).toBe(422);
  expect(await decyzje(id)).toEqual([]);

  await powod.selectOption('Strony uzgodniły inaczej');
  await przycisk(page, 'Pomiń wynik').click();
  await expect(page.getByText('Wynik pominięty. Zapiszemy to w raporcie.')).toBeFocused();
  expect(await decyzje(id)).toEqual([{ punkt_id: 'rodzaj-danych', decyzja: 'pominieto', powod: 'uzgodnienie', numer: 1 }]);
});

test('W-11/K7: po przerwanym połączeniu i zgubionej odpowiedzi decyzja zapisuje się raz', async ({ page, request, context }) => {
  const { id } = await sprawdzUmowe(page, request);
  await punkt(page, AUDYT).click();
  await expect(przycisk(page, 'Wstaw zapis')).toBeVisible();
  await context.setOffline(true);
  await przycisk(page, 'Wstaw zapis').click();
  await expect(page.getByText('Zapis jest w dokumencie. Decyzję zapiszemy, gdy wróci połączenie.')).toBeVisible();
  await sprawdzEkran(page);
  expect(await decyzje(id)).toEqual([]);

  // Pierwsza odpowiedź po powrocie ginie w drodze: serwer decyzję zapisał, a panel o tym nie wie.
  let proby = 0;
  await page.route('**/decyzje/**', async (trasa) => {
    proby += 1;
    if (proby > 1) return trasa.continue();
    await trasa.fetch();
    return trasa.abort();
  });
  await context.setOffline(false);
  await expect.poll(() => decyzje(id)).toHaveLength(1);
  const [pierwsza] = await sql`select kiedy from redacta.decyzje where sprawdzenie_id = ${id}`;
  const ponow = przycisk(page, 'Spróbuj ponownie');
  await expect(ponow).toBeEnabled();
  await ponow.click();
  await expect(page.getByText(WSTAWIONO)).toBeVisible();
  expect(proby).toBe(2);
  expect(await decyzje(id)).toEqual([{ punkt_id: 'audyt', decyzja: 'wstawiono', powod: null, numer: 1 }]);
  expect((await sql`select kiedy from redacta.decyzje where sprawdzenie_id = ${id}`)[0]).toEqual(pierwsza);
  expect((await word(page)).zmiany).toEqual([{ type: 'Added', text: WZOR }]);
});

test('W-11/K5: w chronionym dokumencie nie da się wstawić zapisu ani komentarza, a pominąć można', async ({ page, request }) => {
  const { id } = await sprawdzUmowe(page, request);
  await page.evaluate(() => Object.assign((globalThis as unknown as Okno).atrapaWorda, { ochrona: 'AllowOnlyReading', pulpit: 4 }));
  await punkt(page, AUDYT).click();
  await expect(page.getByText(/^Dokument jest chroniony, więc nie możemy w nim nic wstawić\./)).toBeVisible();
  for (const nazwa of ['Wstaw zapis', 'Dodaj komentarz']) {
    await expect(przycisk(page, nazwa)).toBeDisabled();
    await expect(przycisk(page, nazwa)).toHaveAccessibleDescription(/^Dokument jest chroniony/);
  }
  await sprawdzEkran(page);
  await przycisk(page, 'Pomiń').click();
  await expect(page.getByText('Wynik pominięty. Zapiszemy to w raporcie.')).toBeVisible();
  expect((await decyzje(id)).map((d) => d.decyzja)).toEqual(['pominieto']);
  expect((await word(page)).zapisy).toEqual([]);
});

test('W-08/K4: po ponownym otwarciu panelu widać datę, statusy i decyzje, bez cytatów', async ({ page, request }) => {
  await sprawdzUmowe(page, request);
  await punkt(page, AUDYT).click();
  await przycisk(page, 'Pomiń').click();
  await expect(page.getByText('Wynik pominięty. Zapiszemy to w raporcie.')).toBeVisible();

  await page.goto('/panel/');
  await page.reload();
  await expect(naglowek(page, START)).toBeVisible();
  const poprzednie = page.getByRole('region', { name: 'Poprzednie sprawdzenie tego dokumentu' });
  await expect(poprzednie).toBeVisible();
  const dzis = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'long', timeZone: 'Europe/Warsaw' }).format(new Date());
  await expect(poprzednie).toContainText(dzis);
  await expect(poprzednie.getByRole('listitem')).toHaveCount(12);
  await expect(poprzednie.getByRole('listitem').filter({ hasText: AUDYT })).toContainText('Brakuje zapisu. Pominięto.');
  await expect(poprzednie.getByRole('listitem').filter({ hasText: KRYTYCZNY })).toContainText('Zapis jest, sprawdź treść. Bez decyzji.');
  for (const tekst of [FRAZA, 'kategorie danych']) await expect(page.getByText(tekst)).toHaveCount(0);
  await sprawdzEkran(page);
});
