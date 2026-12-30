/** Zapis na listę oczekujących (W-24/K1–K4, K6–K8) na prawdziwym API, lokalnej bazie i skrzynce. Word: panel-demo.spec.ts. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import postgres from 'postgres';
import { PANEL_ISKT, pilnujWygladu, SERWIS } from './pomoc/wyglad.ts';

test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const SKRZYNKA = 'http://127.0.0.1:55624/api/v1';
const HASLO = 'przykladowe-haslo-1';
const SPRAWDZ_POCZTE = 'Sprawdź pocztę i potwierdź zapis. Link działa 7 dni.';
/** Sześć stron z formularzem i ich nazwy w panelu ISKT. */
const STRONY = [
  ['/', 'Strona główna'], ['/umowa-powierzenia-rodo', 'Umowa powierzenia RODO'],
  ['/sprawdzenie-dokumentu-rodo-ai-act', 'Dokument a RODO i AI Act'], ['/anonimizacja-dokumentow-bip', 'Anonimizacja w BIP'],
  ['/klauzula-informacyjna-rodo', 'Klauzula informacyjna'], ['/polityka-korzystania-z-ai', 'Polityka korzystania z AI'],
] as const;

const sql = postgres({
  host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres', max: 1,
  onnotice: () => {},
});
const konta: string[] = [];
const adresy: string[] = [];
test.beforeAll(async ({ request }) => {
  // Pierwsze wywołanie funkcji pobiera jej zależności.
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
});
test.afterEach(async () => {
  const wynik = test.info();
  if (process.env.CI && wynik.status !== wynik.expectedStatus) {
    const { stdout, stderr } = spawnSync('docker', ['logs', '--tail', '60', 'supabase_edge_runtime_redacta'], { encoding: 'utf8' });
    console.log(`Log funkcji API:\n${stdout}\n${stderr}`);
  }
  // Baza jest wspólna dla wszystkich plików.
  if (adresy.length) await sql`delete from redacta.zapisy_na_start where email in ${sql(adresy.splice(0))}`;
  if (konta.length) await sql`delete from auth.users where id in ${sql(konta.splice(0))}`;
});
test.afterAll(() => sql.end());

function nowyAdres() {
  const email = `zapis-${randomUUID()}@example.com`;
  adresy.push(email);
  return email;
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
  const licznik = Buffer.alloc(8);
  licznik.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const skrot = createHmac('sha1', Buffer.from((bity.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)))).update(licznik).digest();
  return String((skrot.readUInt32BE(skrot.at(-1)! & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

async function zalozKonto(request: APIRequestContext, email: string, imie: string): Promise<string> {
  const klucz = kluczSystemowy();
  const o = await request.post('http://127.0.0.1:55621/auth/v1/admin/users', {
    headers: { apikey: klucz, authorization: `Bearer ${klucz}` },
    data: { email, password: HASLO, email_confirm: true },
  });
  expect(o.status()).toBe(200);
  const { id } = (await o.json()) as { id: string };
  konta.push(id);
  await sql`insert into redacta.konta (user_id, imie_nazwisko) values (${id}, ${imie})`;
  return id;
}

/** Czeka na `ile` wiadomości i zwraca temat oraz linki najnowszej, bez adresu serwera. */
async function najnowsza(request: APIRequestContext, email: string, ile: number) {
  let lista: { ID: string; Subject: string }[] = [];
  await expect.poll(async () => {
    const o = await request.get(`${SKRZYNKA}/search`, { params: { query: `to:${email}` } });
    lista = ((await o.json()) as { messages: typeof lista }).messages;
    return lista.length;
  }, { message: `wiadomości: ${ile}` }).toBe(ile);
  const { Text } = (await (await request.get(`${SKRZYNKA}/message/${lista[0]!.ID}`)).json()) as { Text: string };
  const link = (rodzaj: string) => new RegExp(`/zapis/${rodzaj}#[\\w=&-]+`).exec(Text)?.[0] ?? '';
  return { temat: lista[0]!.Subject, potwierdz: link('potwierdz'), wypisz: link('wypisz') };
}

const zapisane = async (email: string) => [
  ...(await sql<{ organizacja: string | null; strona: string; potwierdzony: boolean }[]>`
    select organizacja, strona, potwierdzono is not null as potwierdzony from redacta.zapisy_na_start where email = ${email}`),
];
const przycisk = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true });

test('W-24/K1, K2, K3, K4, K7: gość zapisuje się na każdej stronie, administrator widzi listę, a osoba się wypisuje', async ({
  page, request, browser, baseURL,
}) => {
  test.setTimeout(180_000);
  const sprawdz = pilnujWygladu(page, SERWIS);
  const formularz = page.locator('#zapis');
  const wynik = formularz.getByRole('status');
  const wypelnij = async (email: string) => {
    await formularz.getByLabel('E-mail').fill(email);
    await formularz.getByLabel('Organizacja (opcjonalnie)').fill('Gmina Zażółcona');
    await formularz.getByLabel('Gdzie użyjesz Redacty?').selectOption({ label: 'W urzędzie lub samorządzie' });
    await formularz.getByRole('button', { name: 'Zapisz się na listę' }).click();
  };
  const osoby: { email: string; nazwa: string; wypisz: string }[] = [];

  await test.step('od /: przycisk i pozycja menu prowadzą do formularza, a błąd stoi przy polu', async () => {
    await page.goto('/');
    for (const odnosnik of [
      page.getByRole('main').getByRole('link', { name: 'Zapisz się na listę oczekujących' }),
      page.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: 'Zapisz się', exact: true }),
    ]) {
      await page.evaluate(() => scrollTo(0, 0));
      await expect(formularz.getByLabel('E-mail')).not.toBeInViewport();
      await odnosnik.click();
      await expect(formularz.getByLabel('E-mail')).toBeInViewport();
    }
    // W CI dane kontaktowe ISKT nie są ustawione; ustawione sprawdza strona.test.ts.
    await expect(formularz.getByText('Masz pytanie?')).toHaveCount(0);
    await formularz.getByRole('button', { name: 'Zapisz się na listę' }).click();
    await expect(formularz.getByRole('alert')).toHaveText('Wpisz poprawny e-mail.');
    await expect(formularz.getByLabel('E-mail')).toBeFocused();
    await sprawdz('formularz z błędem');
  });

  for (const [adres, nazwa] of STRONY) {
    await test.step(`K1: ${adres}`, async () => {
      const email = nowyAdres();
      await page.goto('/');
      if (adres !== '/') await page.locator(`a[href="${adres}"]`).filter({ visible: true }).first().click();
      await expect(page).toHaveURL(adres);
      await wypelnij(email);
      await expect(wynik).toHaveText(SPRAWDZ_POCZTE);
      await expect(wynik).toBeFocused();
      if (adres === '/') await sprawdz('formularz wysłany');
      const { temat, potwierdz, wypisz } = await najnowsza(request, email, 1);
      expect(temat).toBe('Potwierdź zapis na listę oczekujących');
      osoby.push({ email, nazwa, wypisz });

      await page.goto(potwierdz);
      await expect(przycisk(page, 'Potwierdź zapis')).toBeVisible();
      if (adres === '/') {
        await sprawdz('/zapis/potwierdz');
        await page.waitForLoadState('networkidle');
        expect((await zapisane(email))[0]!.potwierdzony, 'K3: samo otwarcie nie potwierdza').toBe(false);
      }
      await przycisk(page, 'Potwierdź zapis').click();
      await expect(page.getByText('Jesteś na liście. Napiszemy, gdy Redacta będzie gotowa.')).toBeVisible();
      expect(await zapisane(email)).toEqual([{ organizacja: 'Gmina Zażółcona', strona: adres, potwierdzony: true }]);
    });
  }
  const [pierwsza, druga] = osoby as [(typeof osoby)[0], (typeof osoby)[0]];

  await test.step('K2: adres z listy dostaje tę samą odpowiedź na stronie', async () => {
    await page.goto('/');
    await wypelnij(pierwsza.email);
    await expect(wynik).toHaveText(SPRAWDZ_POCZTE);
    expect((await najnowsza(request, pierwsza.email, 2)).temat).toBe('Jesteś już na liście');
  });

  await test.step('K1, K7: administrator widzi strony zapisów, filtruje, pobiera plik i usuwa wpis', async () => {
    const kontekst = await browser.newContext({ ignoreHTTPSErrors: true, baseURL: baseURL! });
    const iskt = await kontekst.newPage();
    const sprawdzIskt = pilnujWygladu(iskt, { ...PANEL_ISKT, szerokosci: [375] });
    const admin = `e2e-zapisy-${randomUUID().slice(0, 8)}@iskt.example`;
    const id = await zalozKonto(request, admin, 'Adam Przykładny');
    await sql`insert into redacta.role_iskt (user_id, rola) values (${id}, 'administrator')`;
    await iskt.goto('/iskt/');
    await iskt.getByLabel('E-mail').fill(admin);
    await iskt.getByLabel('Hasło').fill(HASLO);
    await iskt.getByRole('button', { name: 'Zaloguj się' }).click();
    await iskt.getByRole('button', { name: 'Pokaż kod QR' }).click();
    await iskt.getByLabel('Kod z aplikacji').fill(kodTotp(await iskt.locator('code').innerText()));
    await iskt.getByRole('button', { name: 'Potwierdź' }).click();
    await iskt.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: 'Zapisy na start' }).click();
    await expect(iskt.getByRole('heading', { level: 1, name: 'Zapisy na start' })).toBeVisible();
    const wiersz = (email: string) => iskt.getByRole('row').filter({ hasText: email });
    for (const { email, nazwa } of osoby) await expect(wiersz(email)).toContainText(nazwa);
    await sprawdzIskt('/zapisy');

    const pobranie = iskt.waitForEvent('download');
    await iskt.getByRole('button', { name: 'Pobierz całą listę' }).click();
    const plik = await pobranie;
    expect(plik.suggestedFilename()).toBe('zapisy-na-start.csv');
    const tresc = readFileSync(await plik.path(), 'utf8');
    expect(tresc.startsWith('\uFEFF')).toBe(true);
    expect(tresc).toContain(`"${pierwsza.email}";"Gmina Zażółcona";"Urząd lub samorząd"`);
    await expect(iskt.getByText('Lista jest pobrana. Zwykle trafia do folderu Pobrane.')).toBeVisible();

    await iskt.getByLabel('Szukaj po adresie lub organizacji').fill(druga.email);
    await expect(wiersz(pierwsza.email)).toHaveCount(0);
    await iskt.getByRole('button', { name: `Usuń: ${druga.email}` }).click();
    await sprawdzIskt('okno usunięcia');
    await iskt.getByRole('dialog').getByRole('button', { name: 'Usuń', exact: true }).click();
    await expect(iskt.getByText('Zapis jest usunięty.')).toBeVisible();
    await expect(wiersz(druga.email)).toHaveCount(0);
    expect(await zapisane(druga.email)).toEqual([]);

    await iskt.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: 'Dziennik' }).click();
    for (const wpis of ['Pobranie zapisów na start', 'Usunięcie zapisu na start']) {
      await expect(iskt.getByRole('row').filter({ hasText: wpis }).first()).toBeVisible();
    }
    for (const { email } of osoby) await expect(iskt.getByRole('main')).not.toContainText(email);
    await kontekst.close();
  });

  await test.step('K3, K4: link „Wypisz się” usuwa dane dopiero po kliknięciu, a zły token niczego', async () => {
    await page.goto(pierwsza.wypisz.replace(/token=.*/, `token=${'0'.repeat(64)}`));
    await przycisk(page, 'Wypisz się').click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText('Link wygasł. Zapisz się jeszcze raz.');
    await expect(page.getByRole('link', { name: 'Przejdź do formularza zapisu' })).toHaveAttribute('href', '/#zapis');
    await sprawdz('/zapis/wypisz, zły link');

    // Sama zmiana części po # nie wczytuje strony od nowa.
    await page.goto('about:blank');
    await page.goto(pierwsza.wypisz);
    await expect(przycisk(page, 'Wypisz się')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(await zapisane(pierwsza.email)).toHaveLength(1);
    await przycisk(page, 'Wypisz się').click();
    await expect(page.getByText('Nie ma Cię już na liście. Usunęliśmy Twoje dane.')).toBeVisible();
    expect(await zapisane(pierwsza.email)).toEqual([]);
  });
});

test('W-24/K6, K8: „Powiadom mnie” i „Wypisz mnie” na koncie; po usunięciu konta zapis usuwa link z wiadomości', async ({
  page, request,
}) => {
  test.setTimeout(90_000);
  const sprawdz = pilnujWygladu(page, SERWIS);
  /** Konto w demo, zalogowane w serwisie. */
  const zaloguj = async (email: string) => {
    await zalozKonto(request, email, 'Maria Przykładna');
    const o = await request.post('/api/sesja/zaloguj', { data: { email, haslo: HASLO } });
    expect(o.status()).toBe(200);
    const { token } = (await o.json()) as { token: string };
    const demo = await request.post('/api/dostep/demo', {
      headers: { authorization: `Bearer ${token}` },
      data: { zgody: ['praca_zawodowa', 'regulamin_demo', 'dokumenty_fikcyjne'] },
    });
    expect(demo.status()).toBe(200);
    await page.goto('/logowanie');
    await page.getByLabel('E-mail służbowy').fill(email);
    await page.getByLabel('Hasło').fill(HASLO);
    await przycisk(page, 'Zaloguj się').click();
    await expect(page.locator('#dostep')).toHaveText('Tryb demo');
  };
  const usunKonto = async () => {
    await przycisk(page, 'Usuń konto na stałe').click();
    await expect(page).toHaveURL('/logowanie#usuniete');
  };

  const email = nowyAdres();
  await zaloguj(email);
  await przycisk(page, 'Powiadom mnie').click();
  await expect(page.getByText(`Napiszemy na ${email}`, { exact: true })).toBeFocused();
  await expect(przycisk(page, 'Powiadom mnie')).toHaveCount(0);
  expect(await zapisane(email)).toEqual([{ organizacja: null, strona: 'konto', potwierdzony: true }]);
  expect((await najnowsza(request, email, 1)).temat).toBe('Jesteś na liście');

  await przycisk(page, 'Wypisz mnie').click();
  await expect(page.getByText('Nie ma Cię już na liście oczekujących.')).toBeVisible();
  expect(await zapisane(email)).toEqual([]);

  await przycisk(page, 'Powiadom mnie').click();
  await expect(przycisk(page, 'Wypisz mnie')).toBeVisible();
  const { wypisz } = await najnowsza(request, email, 2);
  await page.reload();
  await expect(page.getByText(`Napiszemy na ${email}`, { exact: true })).toBeVisible();
  await przycisk(page, 'Usuń konto').click();
  await expect(page.getByText('Zapis na listę oczekujących zostanie także po usunięciu konta.')).toBeVisible();
  await sprawdz('/konto z zapisem i usuwaniem');
  await usunKonto();
  expect(await zapisane(email)).toHaveLength(1);
  await page.goto(wypisz);
  await przycisk(page, 'Wypisz się').click();
  await expect(page.getByText('Nie ma Cię już na liście. Usunęliśmy Twoje dane.')).toBeVisible();
  expect(await zapisane(email)).toEqual([]);

  // Pole przy usuwaniu konta wypisuje od razu.
  const drugi = nowyAdres();
  await zaloguj(drugi);
  await przycisk(page, 'Powiadom mnie').click();
  await expect(przycisk(page, 'Wypisz mnie')).toBeVisible();
  await przycisk(page, 'Usuń konto').click();
  await page.getByLabel('Wypisz mnie też z listy oczekujących').check();
  await usunKonto();
  expect(await zapisane(drugi)).toEqual([]);
});
