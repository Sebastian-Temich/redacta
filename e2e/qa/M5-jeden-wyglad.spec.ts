/** QA kamienia 5: scenariusz odbioru O-12, jeden wygląd od założenia konta w serwisie do raportu w Wordzie (W-17, W-20). */
import { spawnSync } from 'node:child_process';
import { randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import postgres from 'postgres';
import { plikDocx, zdanie } from '../../apps/panel/src/odczyt/plikTestowy.ts';
import { braki, otworzWybor, przyciskSprawdz, WYBOR, wybierzUmowe, WYNIK } from '../atrapy/sprawdzenie.ts';
import { otworzWAtrapieWorda } from '../atrapy/word.ts';

// Test zakłada organizację i wersję listy w lokalnej bazie, więc nie działa na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const SKRZYNKA = 'http://127.0.0.1:55624/api/v1';
const HASLO = 'przykladowe-haslo-1';
const AKCENT = 'rgb(22, 59, 29)';
/** Wartości z packages/wyglad (ADR-007). */
const WZORZEC = {
  naglowek: [AKCENT, 'Wix Madefor Display'],
  tekst: 'rgb(20, 34, 23)',
  przycisk: ['rgb(255, 255, 255)', 'Wix Madefor Text'],
};
const dane = (plik: string) => readFileSync(path.join(import.meta.dirname, '../../packages/silnik/dane', plik), 'utf8');
const TRESC = dane('lista-przykladowa.json');
/** Fikcyjna umowa z 2 brakami: naruszenia i audyt. */
const AKAPITY = (JSON.parse(dane('umowa-przykladowa-2-dwa-braki.json')) as { tekst: string }).tekst.split('\n');

const sql = postgres({
  host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres', max: 1,
  onnotice: () => {},
});

// Baza jest wspólna dla testów i przeglądarek: po teście nie zostaje obowiązująca wersja listy.
const wydane: string[] = [];
test.afterEach(async () => {
  const wynik = test.info();
  if (process.env.CI && wynik.status !== wynik.expectedStatus) {
    const { stdout, stderr } = spawnSync('docker', ['logs', '--tail', '60', 'supabase_edge_runtime_redacta'], { encoding: 'utf8' });
    console.log(`Log funkcji API:\n${stdout}\n${stderr}`);
  }
  if (wydane.length) await sql`update redacta.wersje_list set stan = 'wycofana' where stan = 'opublikowana' and id in ${sql(wydane.splice(0))}`;
});
test.afterAll(() => sql.end());

/** Losowy NIP z poprawną cyfrą kontrolną: baza jest wspólna dla obu przeglądarek. */
function losowyNip(): string {
  for (;;) {
    const cyfry = Array.from({ length: 9 }, () => randomInt(1, 10));
    const kontrolna = [6, 5, 7, 2, 3, 4, 5, 6, 7].reduce((s, w, i) => s + w * cyfry[i]!, 0) % 11;
    if (kontrolna < 10) return [...cyfry, kontrolna].join('');
  }
}

/** Organizacja z aktywną licencją, zaproszoną osobą i obowiązującą wersją listy. */
async function organizacja(znak: string, email: string) {
  const [w] = await sql<{ id: string }[]>`
    insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
    values ('umowa_powierzenia', ${`${randomInt(1000, 10_000)}.${randomInt(0, 10_000)}`}, 'opublikowana', ${TRESC}::text::jsonb, now())
    returning id`;
  wydane.push(w!.id);
  const [o] = await sql<{ id: string }[]>`
    insert into redacta.organizacje (nazwa, nip, typ) values (${`Gmina QA5 ${znak}`}, ${losowyNip()}, 'samorzad') returning id`;
  const [j] = await sql<{ id: string }[]>`
    insert into redacta.jednostki (organizacja_id, nazwa) values (${o!.id}, 'Urząd QA') returning id`;
  await sql`
    insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy)
    values (${o!.id}, 'aktywna', current_date - 100, current_date + 30, current_date - 100, array['umowa_powierzenia'])`;
  await sql`
    insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan)
    values (${o!.id}, ${j!.id}, 'Ewa Próbna', ${email}, 'uzytkownik', 'zaproszona')`;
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

const naglowek = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const przycisk = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true });

/** Ekran ma pismo i kolory ze wspólnego pakietu: nagłówek, tekst i główny przycisk. */
async function maWspolnyWyglad(page: Page, tytul: string, glowny: string) {
  const styl = (cel: Locator) =>
    cel.evaluate((e) => {
      const { color, fontFamily } = getComputedStyle(e);
      return [color, fontFamily.split(',')[0]!.replace(/["']/g, '')];
    });
  await expect(naglowek(page, tytul)).toBeVisible();
  // Najechanie zmienia kolor przycisku, a Fluent UI robi to płynnie.
  await page.mouse.move(0, 0);
  await expect.soft(przycisk(page, glowny), tytul).toHaveCSS('background-color', AKCENT);
  const wyglad = {
    naglowek: await styl(naglowek(page, tytul)),
    tekst: (await styl(page.locator('body')))[0],
    przycisk: await styl(przycisk(page, glowny)),
  };
  expect.soft(wyglad, tytul).toEqual(WZORZEC);
}

test('O-12: od założenia konta przez sprawdzenie umowy w Wordzie do raportu każdy ekran ma to samo pismo i kolory', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  // Pierwsze wywołanie funkcji pobiera jej zależności.
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
  const znak = randomUUID().slice(0, 8);
  const email = `qa5-${znak}@gmina.example`;
  await organizacja(znak, email);

  await test.step('serwis: konto z kodem ze skrzynki', async () => {
    await page.goto('/rejestracja');
    await maWspolnyWyglad(page, 'Załóż konto', 'Załóż konto');
    await page.getByLabel('Imię i nazwisko').fill('Ewa Próbna');
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Hasło').fill(HASLO);
    await page.getByLabel('Akceptuję regulamin').check();
    await przycisk(page, 'Załóż konto').click();
    await expect(page).toHaveURL('/potwierdz');
    await page.getByLabel('Kod z wiadomości').fill(await kodZWiadomosci(request, email, /\b(\d{6})\b/));
    await przycisk(page, 'Potwierdź').click();
    await expect(page.locator('#dostep')).toHaveText('Aktywny');
  });

  await test.step('Word: logowanie, sprawdzenie umowy i raport', async () => {
    await page.setViewportSize({ width: 380, height: 800 });
    await otworzWAtrapieWorda(page, {
      akapity: AKAPITY, pakiet: Buffer.from(plikDocx(AKAPITY.map(zdanie).join(''))).toString('base64'),
    });
    await page.goto('/panel/');
    await maWspolnyWyglad(page, 'Zaloguj się do Redacty', 'Zaloguj się');
    await page.getByLabel('E-mail służbowy').fill(email);
    await page.getByLabel('Hasło', { exact: true }).fill(HASLO);
    await przycisk(page, 'Zaloguj się').click();
    await page
      .getByLabel('Kod z wiadomości')
      .fill(await kodZWiadomosci(request, email, /panelu Redacta w Wordzie:\s*(\d{6})/));
    await przycisk(page, 'Potwierdź').click();

    await otworzWybor(page);
    await wybierzUmowe(page);
    await maWspolnyWyglad(page, WYBOR, 'Sprawdź');
    await przyciskSprawdz(page).click();
    await expect(naglowek(page, WYNIK)).toBeVisible();
    await braki(page, 2);

    await page.getByRole('main').getByRole('listitem').getByRole('link').filter({ hasText: 'Prawo do audytu' }).click();
    await expect(przycisk(page, 'Wstaw zapis')).toBeEnabled();
    await maWspolnyWyglad(page, 'Prawo do audytu', 'Wstaw zapis');
    await przycisk(page, 'Wstaw zapis').click();
    await expect(page.getByText(/^Zapis wstawiony/)).toBeVisible();
    await page.getByRole('link', { name: 'Wszystkie wyniki' }).click();

    await page.getByRole('link', { name: 'Utwórz raport' }).click();
    await maWspolnyWyglad(page, 'Raport ze sprawdzenia', 'Zapisz PDF');
    const pobranie = page.waitForEvent('download');
    await przycisk(page, 'Zapisz PDF').click();
    expect((await pobranie).suggestedFilename()).toMatch(/\.pdf$/);
  });
});
