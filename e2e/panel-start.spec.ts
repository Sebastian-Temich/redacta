/** Wybór listy i odczyt dokumentu w panelu Worda (W-07, W-06/K4, K5) przez prawdziwe API i lokalną bazę. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
  komentarze, plikDocx, poleTekstowe, przypisy, stopka, tabela, ukryte, wstawione, ZALACZNIK, zdanie,
} from '../apps/panel/src/odczyt/plikTestowy.ts';
import { panelZRejestratorem } from './atrapy/rejestrator.ts';
import { otworzWAtrapieWorda } from './atrapy/word.ts';

// Testy zakładają organizacje i wersje list w lokalnej bazie, więc nie działają na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const AUTH = 'http://127.0.0.1:55621/auth/v1';
const HASLO = 'przykladowe-haslo-1';
const FRAZA = 'fraza kontrolna Redacty';
const UMOWA = zdanie('Umowa powierzenia przetwarzania danych');
const TRESC = readFileSync(path.join(import.meta.dirname, '../packages/silnik/dane/lista-przykladowa.json'), 'utf8');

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
const wycofaj = (numery: string[]) =>
  sql`update redacta.wersje_list set stan = 'wycofana'
      where lista_id = 'umowa_powierzenia' and stan = 'opublikowana' and numer in ${sql(numery)}`;

test.beforeAll(async ({ request }) => {
  // Pierwsze wywołanie funkcji pobiera jej zależności.
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
});
test.afterEach(async () => {
  if (wydane.length) await wycofaj(wydane.splice(0));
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
const powierzenie = (page: Page) => page.getByRole('radio', { name: /^Umowa powierzenia/ });
/** Ekran wyniku na liście w podanej wersji (W-08). */
async function odczytany(page: Page, wersja: string) {
  await expect(page.getByRole('group', { name: 'Pokaż wyniki' })).toBeVisible();
  await expect(page.getByText(`Lista „Umowa powierzenia”, wersja ${wersja}, stan prawny na`)).toBeVisible();
}
async function wrocDoWyboru(page: Page) {
  await page.getByRole('link', { name: 'Wybór listy' }).click();
  await expect(naglowek(page, 'Co sprawdzić w tym dokumencie?')).toBeVisible();
}

/** Osoba z licencją loguje się na znanym komputerze i widzi ekran startowy z otwartym dokumentem. */
async function otworzStart(page: Page, request: APIRequestContext, pakiet: Uint8Array, adres = '') {
  const znak = randomUUID().slice(0, 8);
  const email = `start-${znak}@gmina.example`;
  const [o] = await sql<{ id: string }[]>`
    insert into redacta.organizacje (nazwa, nip, typ) values (${`Gmina Startowa ${znak}`}, ${losowyNip()}, 'samorzad') returning id`;
  const [j] = await sql<{ id: string }[]>`
    insert into redacta.jednostki (organizacja_id, nazwa) values (${o!.id}, 'Urząd Startowy') returning id`;
  await sql`
    insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy)
    values (${o!.id}, 'aktywna', current_date - 10, current_date + 30, current_date - 10, array['umowa_powierzenia'])`;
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

  await otworzWAtrapieWorda(page, { pakiet: Buffer.from(pakiet).toString('base64') });
  await page.addInitScript((z) => localStorage.setItem('partycja-redacta-urzadzenie', JSON.stringify(z)), urzadzenie);
  await page.goto(`${adres}/panel/`);
  await page.getByLabel('E-mail służbowy').fill(email);
  await page.getByLabel('Hasło', { exact: true }).fill(HASLO);
  await przycisk(page, 'Zaloguj się').click();
  await expect(naglowek(page, 'Co sprawdzić w tym dokumencie?')).toBeVisible();
}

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

type Atrapa = { atrapaWorda: { zapisy: string[]; pakiet: string; akapity: string[]; zaznaczenie?: string } };

test('W-07/K3, K5, K6: umowa powierzenia ma zaznaczoną listę, a odczyt nic nie zmienia i nic nie wysyła', async ({ page, request }) => {
  const wersja = await wydaj();
  const ruch: string[] = [];
  const zapytania: Promise<void>[] = [];
  page.on('request', (z) => {
    ruch.push(`${z.method()} ${z.url()} ${z.postData() ?? ''}`);
    zapytania.push(z.allHeaders().then((n) => void ruch.push(JSON.stringify(n)), () => {}));
  });
  await otworzStart(
    page,
    request,
    plikDocx(UMOWA + zdanie(FRAZA) + tabela(FRAZA) + wstawione(FRAZA) + poleTekstowe(FRAZA) + ukryte(FRAZA), {
      'word/footer1.xml': stopka(FRAZA),
      'word/footnotes.xml': przypisy(FRAZA),
      'word/comments.xml': komentarze(FRAZA),
      ...ZALACZNIK,
    }),
  );
  await expect(powierzenie(page)).toBeChecked();
  await expect(page.getByRole('radio', { name: new RegExp(`12 punktów, wersja ${wersja.replace('.', '\\.')}$`) })).toBeVisible();
  for (const nazwa of ['Klauzula informacyjna', 'Polityka korzystania z AI']) {
    await expect(page.getByRole('radio', { name: new RegExp(`^${nazwa}.*Wkrótce$`) })).toBeDisabled();
  }
  // #74: każda karta zajmuje całą szerokość wyboru, a wybór całą szerokość ekranu startowego.
  const szerokosci = await page.getByRole('radiogroup', { name: 'Listy kontrolne' }).evaluate((e) =>
    [e.parentElement!, e, ...e.children].map((x) => Math.round(x.getBoundingClientRect().width)),
  );
  expect(szerokosci).toEqual(Array(5).fill(szerokosci[0]));
  await expect(
    page.getByRole('heading', { level: 2, name: 'Ten dokument ma śledzone zmiany, pola tekstowe, ukryty tekst i załączniki' }),
  ).toBeVisible();
  await sprawdzEkran(page);

  const dokument = () =>
    page.evaluate(() => {
      const { zapisy, pakiet, akapity } = (globalThis as unknown as Atrapa).atrapaWorda;
      return { zapisy, pakiet, akapity };
    });
  const przed = await dokument();
  await przycisk(page, 'Sprawdź dokument').click();
  await odczytany(page, wersja);
  await sprawdzEkran(page);

  const po = await dokument();
  expect(po.zapisy, 'polecenia zmieniające dokument').toEqual([]);
  expect(po).toEqual(przed);

  // Także przy następnych zapytaniach, po powrocie do wyboru listy.
  const listy = page.waitForResponse((o) => new URL(o.url()).pathname === '/api/listy');
  await wrocDoWyboru(page);
  await listy;
  await Promise.all(zapytania);
  expect(ruch.some((z) => z.includes('/api/listy')), 'nagranie obejmuje API').toBe(true);
  const kodowania = [FRAZA, encodeURIComponent(FRAZA), Buffer.from(FRAZA).toString('base64').slice(0, 24), 'fraza kontrolna'];
  for (const k of kodowania) expect(ruch.filter((z) => z.includes(k))).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage)))).not.toContain(FRAZA);
});

test('niezmienione reguły: panel pyta ze znacznikiem, serwer odpowiada 304 bez treści i panel to widzi', async ({ page, request }) => {
  await wydaj();
  const panel = await panelZRejestratorem();
  try {
    // Status i długość treści, które dostaje kod panelu.
    await page.addInitScript(() => {
      const zwykly = window.fetch;
      const widziane: string[] = [];
      Object.assign(window, { widziane });
      window.fetch = async (...a) => {
        const o = await zwykly(...a);
        if (String(a[0]).endsWith('/api/listy')) widziane.push(`${o.status}, znaków ${(await o.clone().text()).length}`);
        return o;
      };
    });
    await otworzStart(page, request, plikDocx(UMOWA), panel.adres);
    await expect(powierzenie(page)).toBeChecked();
    await wrocDoPanelu(page);
    const listy = () => panel.ruch.filter((r) => r.sciezka === '/api/listy');
    await expect.poll(() => listy().length).toBe(2);
    const widziane = () => page.evaluate(() => (window as unknown as { widziane: string[] }).widziane);
    await expect.poll(async () => (await widziane()).length).toBe(2);

    // Nie przez response.status(): dla WebKit Playwright podaje tu 200, choć serwer wysłał, a panel dostał 304.
    expect(listy()[0]).toMatchObject({ znacznik: undefined, status: 200, cacheControl: 'no-store' });
    expect(listy()[1]).toMatchObject({ znacznik: expect.stringMatching(/^"[0-9a-f]{64}"$/), status: 304, bajty: 0 });
    expect((await widziane())[1]).toBe('304, znaków 0');
    await expect(powierzenie(page)).toBeChecked();
  } finally {
    panel.zamknij();
  }
});

test('W-06/K4, K5: nowa wersja trafia do panelu, rozpoczęte sprawdzenie kończy na starej, a po wycofaniu wraca poprzednia', async ({
  page,
  request,
}) => {
  const stara = await wydaj();
  await otworzStart(page, request, plikDocx(UMOWA));
  await expect(powierzenie(page)).toBeChecked();
  await expect(page.getByText(`wersja ${stara}`)).toBeVisible();

  // Word oddaje plik dopiero na znak z testu.
  await page.evaluate(() => {
    const { document } = (globalThis as unknown as { Office: { context: { document: { getFileAsync: (...a: unknown[]) => void } } } }).Office.context;
    const zwykle = document.getFileAsync;
    document.getFileAsync = (...a) => {
      (globalThis as unknown as { oddaj: () => void }).oddaj = () => {
        document.getFileAsync = zwykle;
        zwykle(...a);
      };
    };
  });
  await przycisk(page, 'Sprawdź dokument').click();
  await expect(page.getByText('Czytamy dokument…')).toBeVisible();
  const nowa = await wydaj();
  await wrocDoPanelu(page);
  await expect(page.getByText(`wersja ${nowa}`)).toBeVisible();
  await page.evaluate(() => (globalThis as unknown as { oddaj: () => void }).oddaj());
  await odczytany(page, stara);

  await wrocDoWyboru(page);
  await expect(page.getByText(`wersja ${nowa}`)).toBeVisible();
  await expect(powierzenie(page)).toBeChecked();
  await przycisk(page, 'Sprawdź dokument').click();
  await odczytany(page, nowa);

  await wycofaj([nowa]);
  await page.reload();
  // Sam wybór list: poprzednie sprawdzenie tego dokumentu niżej słusznie podaje wersję, na której je zrobiono.
  const wybor = page.getByRole('radiogroup', { name: 'Listy kontrolne' });
  await expect(wybor.getByText(`wersja ${stara}`)).toBeVisible();
  await expect(wybor.getByText(`wersja ${nowa}`)).toHaveCount(0);

  await wycofaj([stara]);
  await page.reload();
  await expect(page.getByText('Lista „Umowa powierzenia” jest teraz niedostępna, bo żadna jej wersja nie obowiązuje.')).toBeVisible();
  await expect(powierzenie(page)).toHaveCount(0);
  await sprawdzEkran(page);
});

test('W-07/K4: za długi dokument pokazuje limit i pozwala sprawdzić zaznaczenie, a uszkodzony plik daje komunikat', async ({
  page,
  request,
}) => {
  const wersja = await wydaj();
  await otworzStart(page, request, plikDocx(UMOWA + zdanie('Zapis umowy. '.repeat(14_000))));
  await expect(powierzenie(page)).toBeChecked();
  const alarm = (tekst: string) => expect(page.getByRole('alert').filter({ hasText: tekst })).toBeVisible();

  await przycisk(page, 'Sprawdź dokument').click();
  await alarm('Dokument jest za długi. Sprawdzamy do 60 stron. Zaznacz fragment i wybierz „Sprawdź zaznaczenie”.');
  await sprawdzEkran(page);
  await przycisk(page, 'Sprawdź zaznaczenie').click();
  await alarm('Zaznacz dłuższy fragment.');
  await page.evaluate(() => {
    (globalThis as unknown as Atrapa).atrapaWorda.zaznaczenie = 'Zapis umowy.\r'.repeat(20);
  });
  await przycisk(page, 'Sprawdź zaznaczenie').click();
  await odczytany(page, wersja);
  await expect(page.getByRole('heading', { level: 2, name: 'Sprawdziliśmy tylko zaznaczenie' })).toBeVisible();

  await page.evaluate(() => {
    (globalThis as unknown as Atrapa).atrapaWorda.pakiet = btoa('uszkodzony plik');
  });
  await wrocDoWyboru(page);
  await powierzenie(page).focus();
  await page.keyboard.press('Space');
  await expect(powierzenie(page)).toBeChecked();
  await przycisk(page, 'Sprawdź dokument').click();
  await alarm('Nie udało się odczytać dokumentu. Zapisz go, otwórz ponownie i spróbuj jeszcze raz.');
});

test('R3: listę wybiera się z klawiatury, a dokument innego rodzaju można sprawdzić mimo podpowiedzi', async ({ page, request }) => {
  const wersja = await wydaj();
  await otworzStart(page, request, plikDocx(zdanie('Umowa najmu sali')));
  await expect(page.getByText('Ten dokument nie wygląda na umowę powierzenia. Możesz sprawdzić go mimo to.')).toBeVisible();
  await expect(powierzenie(page)).not.toBeChecked();
  await przycisk(page, 'Sprawdź dokument').click();
  await expect(page.getByRole('alert').filter({ hasText: 'Wybierz listę.' })).toBeVisible();
  await powierzenie(page).focus();
  await page.keyboard.press('Space');
  await expect(powierzenie(page)).toBeChecked();
  await przycisk(page, 'Sprawdź dokument').click();
  await odczytany(page, wersja);
});
