import { execFileSync, spawnSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';

// Test zakłada konto w lokalnej bazie, więc nie działa na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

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

async function bezBledowDostepnosci(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}
async function miesciSieNaTelefonie(page: Page) {
  await page.setViewportSize({ width: 375, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.setViewportSize({ width: 1280, height: 800 });
}

test('ekspert prowadzi listę od przepisu do publikacji', async ({ page, request }) => {
  test.setTimeout(180_000);
  const klucz = kluczSystemowy();
  const znak = randomUUID().slice(0, 8);
  const email = `e2e-listy-${znak}@iskt.example`;
  const regulacja = `Ustawa przykładowa ${znak}`;
  const lista = `Lista przykładowa ${znak}`;
  const dokument = `Umowa przykładowa ${znak}`;
  const naglowek = (name: string) => page.getByRole('heading', { level: 1, name, exact: true });
  const menu = page.getByRole('navigation', { name: 'Główna' });
  const publikuj = page.getByRole('button', { name: 'Zatwierdź i opublikuj' });

  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
  const konto = await request.post('http://127.0.0.1:55621/auth/v1/admin/users', {
    headers: { apikey: klucz, authorization: `Bearer ${klucz}` },
    data: { email, password: HASLO, email_confirm: true },
  });
  expect(konto.status()).toBe(200);
  const { id } = (await konto.json()) as { id: string };
  await sql`insert into redacta.konta (user_id, imie_nazwisko) values (${id}, 'Ewa Ekspercka')`;
  await sql`insert into redacta.role_iskt (user_id, rola) values (${id}, 'ekspert'), (${id}, 'zatwierdzajacy')`;

  await test.step('logowanie z kodem pokazuje w menu strony redakcji', async () => {
    await page.goto('/iskt/');
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Hasło').fill(HASLO);
    await page.getByRole('button', { name: 'Zaloguj się' }).click();
    await page.getByRole('button', { name: 'Pokaż kod QR' }).click();
    await page.getByLabel('Kod z aplikacji').fill(kodTotp(await page.locator('code').innerText()));
    await page.getByRole('button', { name: 'Potwierdź' }).click();
    await expect(menu.getByRole('link')).toHaveText(['Start', 'Przepisy', 'Listy', 'Dokumenty testowe']);
    for (const [pozycja, tytul, sciezka] of [
      ['Dokumenty testowe', 'Dokumenty testowe', '/iskt/dokumenty-testowe'],
      ['Listy', 'Listy kontrolne', '/iskt/listy'],
      ['Przepisy', 'Przepisy', '/iskt/przepisy'],
    ] as const) {
      await menu.getByRole('link', { name: pozycja }).click();
      await expect(naglowek(tytul)).toBeVisible();
      await expect(page).toHaveURL((url) => url.pathname === sciezka);
      await expect(menu.locator('[aria-current="page"]')).toHaveText([pozycja]);
      await expect(page.getByText('Wczytujemy…')).toHaveCount(0);
      await bezBledowDostepnosci(page);
      await miesciSieNaTelefonie(page);
    }
  });

  await test.step('regulacja z przepisem', async () => {
    await page.getByRole('button', { name: 'Dodaj regulację' }).click();
    await page.getByLabel('Nazwa regulacji').fill(regulacja);
    await page.getByLabel('Numer').fill('Dz.U. 2026 poz. 1');
    await page.getByLabel('Link do źródła').fill('https://prawo.example/1');
    await bezBledowDostepnosci(page);
    await page.getByRole('button', { name: 'Zapisz regulację' }).click();
    await expect(page.getByText('Zapisano.')).toBeVisible();
    await page.getByRole('button', { name: `Dodaj przepis: ${regulacja}` }).click();
    await page.getByLabel('Oznaczenie').fill('art. 28 ust. 3');
    await page.getByLabel('Tekst przepisu').fill('Przykładowa treść przepisu.');
    await page.getByLabel('Obowiązuje od').fill('2018-05-25');
    await page.getByRole('button', { name: 'Zapisz przepis' }).click();
    await expect(page.getByRole('row').filter({ hasText: 'art. 28 ust. 3' }).filter({ hasText: '25.05.2018' }).first()).toBeVisible();
  });

  let api = '';
  const wywolaj = async (metoda: 'PUT' | 'POST', sciezka: string, data: object) => {
    const token = await page.evaluate(
      () => (JSON.parse(sessionStorage.getItem('redacta.iskt.sesja')!) as { token: string }).token,
    );
    const o = await request.fetch(`${api}${sciezka}`, { method: metoda, headers: { authorization: `Bearer ${token}` }, data });
    return { status: o.status(), tresc: (await o.json()) as unknown };
  };

  await test.step('nowa lista i punkt; W-06/K1: bez testów publikacja jest zablokowana także w API', async () => {
    await menu.getByRole('link', { name: 'Listy' }).click();
    await page.getByLabel('Nazwa listy').fill(lista);
    await page.getByRole('button', { name: 'Dodaj listę' }).click();
    await expect(naglowek(`${lista}, szkic wersji 1.0`)).toBeVisible();
    api = `/api/redakcja${new URL(page.url()).pathname.replace('/iskt', '')}`;

    await page.getByRole('button', { name: 'Dodaj punkt' }).click();
    await page.getByLabel('Nazwa punktu').fill('Audyt');
    await page.getByLabel('Pytanie kontrolne').fill('Czy umowa daje prawo do audytu?');
    await page.getByLabel('Dodaj przepis').selectOption({ label: `art. 28 ust. 3, ${regulacja} (od 25.05.2018)` });
    await expect(page.getByLabel('Podstawa prawna')).toHaveValue(`art. 28 ust. 3, ${regulacja}`);
    await page.getByLabel('Waga').selectOption('krytyczny');
    await page.getByLabel('Czego szukać w Wordzie').fill('prawo do audytu\nkontrol*');
    await page.getByLabel('Kiedy punkt jest spełniony').fill('Administrator może przeprowadzić audyt.');
    await page.getByLabel('Powód zmiany').fill('Pierwsza treść');
    await page.getByRole('button', { name: 'Zapisz szkic' }).click();
    await expect(page.getByText('Szkic jest zapisany.')).toBeVisible();
    await expect(page.getByText('Dodaj umowy testowe, aby uruchomić testy.')).toBeVisible();

    await expect(publikuj).toBeDisabled();
    await expect(publikuj).toHaveAccessibleDescription('Uruchom testy, aby odblokować zatwierdzenie.');
    expect(await wywolaj('POST', '/publikacja', { rewizja: 2, od: null, uzasadnienie: 'Próba bez testów' })).toEqual({
      status: 409, tresc: { kod: 'brak_testow' },
    });
    await bezBledowDostepnosci(page);
    await miesciSieNaTelefonie(page);
  });

  await test.step('dokument testowy z oczekiwanym wynikiem', async () => {
    await page.getByRole('link', { name: 'Dokumenty testowe' }).last().click();
    await page.getByRole('button', { name: 'Dodaj dokument' }).click();
    await page.getByLabel('Lista', { exact: true }).selectOption({ label: lista });
    await page.getByLabel('Nazwa dokumentu').fill(dokument);
    await page.getByLabel('Tekst dokumentu').fill('Przykładowa, fikcyjna umowa.\nAdministrator ma prawo do audytu.');
    await page.getByLabel('Audyt', { exact: true }).selectOption({ label: 'Zapis jest' });
    await page.getByLabel('Dokument jest fikcyjny i nie ma prawdziwych danych').check();
    await bezBledowDostepnosci(page);
    await page.getByRole('button', { name: 'Zapisz dokument' }).click();
    await expect(page.getByRole('row').filter({ hasText: dokument })).toContainText(lista);
  });

  const testyPrzechodza = async () => {
    await page.getByRole('button', { name: 'Uruchom testy' }).click();
    await expect(page.getByText('Testy przeszły. Możesz przekazać wersję do zatwierdzenia.')).toBeVisible();
    await expect(publikuj).toBeEnabled();
  };

  await test.step('W-06/K2: zmiana punktu po udanych testach znów wymaga testów', async () => {
    await menu.getByRole('link', { name: 'Listy' }).click();
    await page.getByRole('link', { name: `${lista}, wersja 1.0` }).click();
    await testyPrzechodza();
    await page.getByLabel('Pytanie kontrolne').fill('Czy umowa pozwala na audyt?');
    await page.getByLabel('Powód zmiany').fill('Krótsze pytanie');

    // #40: niezapisana zmiana zatrzymuje przejście w panelu i zamknięcie karty.
    await menu.getByRole('link', { name: 'Przepisy' }).click();
    const okno = page.getByRole('dialog', { name: 'Wyjść bez zapisu?' });
    await expect(okno).toContainText('Zmiany w szkicu nie są zapisane.');
    await bezBledowDostepnosci(page);
    await okno.getByRole('button', { name: 'Zostań' }).click();
    await expect(okno).toHaveCount(0);
    const ostrzezenie = page.waitForEvent('dialog');
    await page.close({ runBeforeUnload: true });
    const pytanie = await ostrzezenie;
    expect(pytanie.type()).toBe('beforeunload');
    await pytanie.dismiss();
    await expect(page.getByLabel('Pytanie kontrolne')).toHaveValue('Czy umowa pozwala na audyt?');

    await page.getByRole('button', { name: 'Zapisz szkic' }).click();
    await expect(page.getByText('Szkic jest zapisany.')).toBeVisible();
    await expect(publikuj).toBeDisabled();
    await testyPrzechodza();
  });

  await test.step('W-06/K6 i K3: własny szkic wymaga uzasadnienia, a po publikacji się nie zmienia', async () => {
    await publikuj.click();
    await expect(page.getByText('Wpisz uzasadnienie zatwierdzenia własnego szkicu.')).toBeVisible();
    await page.getByLabel('Uzasadnienie zatwierdzenia własnego szkicu').fill('Jedna osoba w zespole');
    await publikuj.click();
    await expect(page.getByText('Opublikowano wersję 1.0.')).toBeVisible();
    await expect(naglowek(`${lista}, wersja 1.0`)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Zapisz szkic' })).toHaveCount(0);
    await bezBledowDostepnosci(page);
    expect(await wywolaj('POST', '/publikacja', { rewizja: 3, od: null, uzasadnienie: 'Druga publikacja' })).toEqual({
      status: 409, tresc: { kod: 'wersja_niezmienna' },
    });
  });

  await test.step('wycofanie jedynej wersji wyjaśnia skutek', async () => {
    await page.getByRole('button', { name: 'Wycofaj' }).click();
    await expect(page.getByRole('dialog')).toContainText('Lista zniknie z Worda');
    await bezBledowDostepnosci(page);
    await page.getByRole('button', { name: 'Wycofaj wersję' }).click();
    await expect(page.getByText('Wycofano wersję 1.0.')).toBeVisible();
    await menu.getByRole('link', { name: 'Listy' }).click();
    await expect(page.getByRole('row').filter({ hasText: lista })).toContainText('Żadna wersja tej listy nie obowiązuje');
  });
});
