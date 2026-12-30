/** „Moje konto” w panelu Worda (W-13, W-08/R6) przez prawdziwe API i lokalną bazę. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { START } from './atrapy/sprawdzenie.ts';
import { otworzWAtrapieWorda } from './atrapy/word.ts';

// Test zakłada organizację i wersje listy w lokalnej bazie, więc nie działa na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const HASLO = 'przykladowe-haslo-1';
const TRESC = readFileSync(path.join(import.meta.dirname, '../packages/silnik/dane/lista-przykladowa.json'), 'utf8');

const sql = postgres({
  host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres', max: 1,
  onnotice: () => {},
});

/** Wersje wydane przez ten plik. Baza jest wspólna, więc po teście są wycofywane. */
const wydane: string[] = [];
async function wydaj(tresc: string): Promise<{ id: string; numer: string }> {
  const numer = `${randomInt(1000, 10_000)}.${randomInt(0, 10_000)}`;
  const [w] = await sql<{ id: string }[]>`
    insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
    values ('umowa_powierzenia', ${numer}, 'opublikowana', ${tresc}::text::jsonb, now()) returning id`;
  wydane.push(numer);
  return { id: w!.id, numer };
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

function kluczSystemowy(): string {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) return process.env.SUPABASE_SERVICE_ROLE_KEY;
  const stan = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const klucz = /^SERVICE_ROLE_KEY="?([^"\n]+)"?$/m.exec(stan)?.[1];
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

test('W-13/K1, K2, K3: konto z nagłówka panelu pokazuje 12 sprawdzeń jednostki i zmianę listy, a wylogowanie kończy sesję', async ({
  page, request,
}) => {
  test.setTimeout(60_000);
  const znak = randomUUID().slice(0, 8);
  const email = `konto-${znak}@gmina.example`;
  const organizacja = `Gmina Kontowa ${znak}`;
  const [o] = await sql<{ id: string }[]>`
    insert into redacta.organizacje (nazwa, nip, typ) values (${organizacja}, ${losowyNip()}, 'samorzad') returning id`;
  const [j] = await sql<{ id: string }[]>`
    insert into redacta.jednostki (organizacja_id, nazwa) values (${o!.id}, 'Urząd Kontowy') returning id`;
  await sql`
    insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy)
    values (${o!.id}, 'aktywna', current_date - 10, '2099-12-31', current_date - 10, array['umowa_powierzenia'])`;
  const osoba = async (imie: string, adres: string) => {
    const [w] = await sql<{ id: string }[]>`
      insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan)
      values (${o!.id}, ${j!.id}, ${imie}, ${adres}, 'uzytkownik', 'zaproszona') returning id`;
    return w!.id;
  };
  const moja = await osoba('Ewa Próbna', email);
  const druga = await osoba('Jan Zmyślony', `drugi-${znak}@gmina.example`);
  const konto = await request.post('http://127.0.0.1:55621/auth/v1/admin/users', {
    headers: { apikey: kluczSystemowy(), authorization: `Bearer ${kluczSystemowy()}` },
    data: { email, password: HASLO, email_confirm: true },
  });
  expect(konto.status()).toBe(200);
  const urzadzenie = randomUUID();
  await sql`insert into redacta.urzadzenia (user_id, znacznik_skrot, potwierdzono)
            values (${((await konto.json()) as { id: string }).id}, ${createHash('sha256').update(urzadzenie).digest('hex')}, now())`;

  const stara = await wydaj(TRESC);
  for (const [kto, ile] of [[moja, 2], [druga, 10]] as const) {
    await sql`
      insert into redacta.sprawdzenia (osoba_id, id, organizacja_id, jednostka_id, wersja_id, zakres, dokument_skrot)
      select ${kto}::uuid, gen_random_uuid(), ${o!.id}::uuid, ${j!.id}::uuid, ${stara.id}::uuid, 'dokument', repeat('a', 64)
      from generate_series(1, ${ile}::int)`;
  }
  const nowa = JSON.parse(TRESC) as { punkty: { zalecenie: string }[] };
  for (const p of nowa.punkty.slice(0, 2)) p.zalecenie = 'Przykładowe zalecenie po zmianie.';
  await wydaj(JSON.stringify(nowa));

  await otworzWAtrapieWorda(page);
  await page.addInitScript((z) => localStorage.setItem('partycja-redacta-urzadzenie', JSON.stringify(z)), urzadzenie);
  await page.goto('/panel/');
  await page.getByLabel('E-mail służbowy').fill(email);
  await page.getByLabel('Hasło', { exact: true }).fill(HASLO);
  await przycisk(page, 'Zaloguj się').click();

  const zmiana = page.getByText(
    `W liście „Umowa powierzenia” zmieniły się 2 punkty. Sprawdź ponownie dokumenty z wersji ${stara.numer}.`,
  );
  await expect(naglowek(page, START)).toBeVisible();
  await expect(zmiana, 'W-08/R6: informacja na starcie').toBeVisible();

  await page.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: 'Moje konto' }).click();
  await expect(naglowek(page, 'Moje konto')).toBeFocused();
  await expect(zmiana).toBeVisible();
  const wiersze = page.getByRole('main').locator('dl > div');
  await expect(wiersze).toHaveText([
    `Organizacja${organizacja}`, 'JednostkaUrząd Kontowy', 'StatusAktywna', 'Ważna do31 grudnia 2099',
    /^Sprawdzenia w \p{L}+12$/u,
  ]);
  await expect(page.getByRole('main')).not.toContainText('Jan Zmyślony');
  await expect(page.getByRole('link', { name: 'Zmień hasło' })).toHaveAttribute('href', '/haslo');
  await sprawdzEkran(page);

  const { token } = await page.evaluate(
    () => JSON.parse(localStorage.getItem('partycja-redacta-sesja')!) as { token: string },
  );
  const zeStarymTokenem = async () =>
    (await request.get('/api/konto/panel', {
      headers: { authorization: `Bearer ${token}`, 'x-redacta-urzadzenie': urzadzenie },
    })).status();
  expect(await zeStarymTokenem()).toBe(200);
  await przycisk(page, 'Wyloguj').click();
  await expect(naglowek(page, 'Zaloguj się do Redacty')).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual(['partycja-redacta-urzadzenie']);
  expect(await zeStarymTokenem()).toBe(401);
  await page.reload();
  await expect(naglowek(page, 'Zaloguj się do Redacty')).toBeVisible();
});
