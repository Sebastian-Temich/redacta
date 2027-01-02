/** Raport PDF w panelu Worda (W-12, W-14/K2, W-04/K3, K6) przez prawdziwe API i lokalną bazę. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import postgres from 'postgres';
import { plikDocx, stopka, ukryte, wstawione, zdanie } from '../apps/panel/src/odczyt/plikTestowy.ts';
import { tekstStron } from '../apps/panel/src/raport/tekstPdf.ts';
import { akapityPakietu } from '../apps/panel/src/word/pakiet.ts';
import {
  braki, czesc, logi, otworzWybor, posprzatajListy, PRZEGLAD, przyciskSprawdz, rozwin, sprawdzUmowe as sprawdzDokument, START, wrocNaStart,
  wybierzUmowe, wydajPrzeglad, WYNIK,
} from './atrapy/sprawdzenie.ts';
import { otworzWAtrapieWorda } from './atrapy/word.ts';

// Testy zakładają organizacje i wersje list w lokalnej bazie, więc nie działają na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const AUTH = 'http://127.0.0.1:55621/auth/v1';
const SKRZYNKA = 'http://127.0.0.1:55624/api/v1';
const HASLO = 'przykladowe-haslo-1';
const TYTUL = 'Raport ze sprawdzenia';
const AUDYT = 'Prawo do audytu';
const NARUSZENIA = 'Termin zgłaszania naruszeń';
const KRYTYCZNY = 'Rodzaj danych i osoby';
const POBRANY = 'Raport pobrany. Zwykle trafia do folderu Pobrane.';
const OBECNOSC = 'Redacta sprawdziła obecność zapisów i nie oceniała ich treści.';
const POLSKIE = 'zażółć gęślą jaźń ŁÓDŹ';
const dane = (plik: string) => readFileSync(path.join(import.meta.dirname, '../packages/silnik/dane', plik), 'utf8');
const TRESC = dane('lista-przykladowa.json');
const PUNKTY = (JSON.parse(TRESC) as { punkty: { id: string; nazwa: string; podstawa: string; wzor?: string }[] }).punkty;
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
  await posprzatajListy(sql);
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

interface Umowa {
  /** Zdanie, które nie może opuścić komputera. */
  zdanie?: string;
  adres?: string;
}

/** Osoba z listy, zalogowana w panelu z otwartą umową. Bez `znanyKomputer` panel prosi o kod z wiadomości. */
async function zaloguj(
  page: Page, request: APIRequestContext,
  { waznaDo = 30, znanyKomputer = true, umowa = {} as Umowa, przedLogowaniem = async () => {} } = {},
) {
  const wersja = await wydaj();
  const znak = randomUUID().slice(0, 8);
  const email = `raport-${znak}@gmina.example`;
  const [o] = await sql<{ id: string }[]>`
    insert into redacta.organizacje (nazwa, nip, typ) values (${`Gmina Raportowa ${znak}`}, ${losowyNip()}, 'samorzad') returning id`;
  const [j] = await sql<{ id: string }[]>`
    insert into redacta.jednostki (organizacja_id, nazwa) values (${o!.id}, 'Urząd Raportowy') returning id`;
  await sql`
    insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy)
    values (${o!.id}, 'aktywna', current_date - 100, current_date + ${waznaDo}::int, current_date - 100, array['umowa_powierzenia'])`;
  await sql`
    insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan)
    values (${o!.id}, ${j!.id}, 'Ewa Próbna', ${email}, 'uzytkownik', 'zaproszona')`;
  const konto = await request.post(`${AUTH}/admin/users`, {
    headers: { apikey: kluczSystemowy(), authorization: `Bearer ${kluczSystemowy()}` },
    data: { email, password: HASLO, email_confirm: true },
  });
  expect(konto.status()).toBe(200);
  const { id } = (await konto.json()) as { id: string };
  await sql`insert into redacta.konta (user_id, imie_nazwisko) values (${id}, 'Ewa Próbna')
            on conflict (user_id) do update set imie_nazwisko = excluded.imie_nazwisko`;

  const akapity = [...AKAPITY, umowa.zdanie ?? POLSKIE];
  await otworzWAtrapieWorda(page, {
    akapity,
    adres: umowa.adres ?? '/Users/osoba/umowa-próbna.docx',
    pakiet: Buffer.from(
      plikDocx(akapity.map(zdanie).join('') + wstawione('Dopisek w śledzonej zmianie') + ukryte('Tekst ukryty'), {
        'word/footer1.xml': stopka(umowa.zdanie ?? POLSKIE),
      }),
    ).toString('base64'),
  });
  if (znanyKomputer) {
    const urzadzenie = randomUUID();
    await sql`insert into redacta.urzadzenia (user_id, znacznik_skrot, potwierdzono)
              values (${id}, ${createHash('sha256').update(urzadzenie).digest('hex')}, now())`;
    await page.addInitScript((z) => localStorage.setItem('partycja-redacta-urzadzenie', JSON.stringify(z)), urzadzenie);
  }
  await page.goto('/panel/');
  await przedLogowaniem();
  await page.getByLabel('E-mail służbowy').fill(email);
  await page.getByLabel('Hasło', { exact: true }).fill(HASLO);
  await przycisk(page, 'Zaloguj się').click();
  if (!znanyKomputer) {
    await page.getByLabel('Kod z wiadomości').fill(await zWiadomosci(request, email, /panelu Redacta w Wordzie:\s*(\d{6})/));
    await przycisk(page, 'Potwierdź').click();
  }
  return { wersja, email };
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

async function otworzRaport(page: Page) {
  await page.getByRole('link', { name: 'Utwórz raport' }).click();
  await expect(naglowek(page, TYTUL)).toBeFocused();
}

/** Zapisuje PDF i zwraca tekst jego stron. */
async function zapiszPdf(page: Page): Promise<string[]> {
  const pobranie = page.waitForEvent('download');
  await przycisk(page, 'Zapisz PDF').click();
  const plik = await pobranie;
  expect(plik.suggestedFilename()).toMatch(/^redacta-raport-\d{4}-\d\d-\d\d\.pdf$/);
  await expect(page.getByText(POBRANY)).toBeVisible();
  await expect(przycisk(page, 'Zapisz PDF')).toBeEnabled();
  return tekstStron(readFileSync(await plik.path()));
}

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

/** W-20/K1: nagłówek z logo i „Moje konto”, główny przycisk w pasku na dole okna i nic poza panelem, przy 320 i 380 px. */
async function sprawdzUklad(page: Page, ekran: string, glowny: Locator) {
  const menu = page.getByRole('navigation', { name: 'Główna' });
  const logo = menu.getByRole('link', { name: /^Redacta/ });
  await expect(logo, ekran).toBeInViewport({ ratio: 1 });
  await expect.poll(() => logo.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth), { message: `logo: ${ekran}` }).toBeGreaterThan(0);
  await expect(menu.getByRole('link', { name: 'Moje konto' }), ekran).toBeInViewport({ ratio: 1 });
  for (const width of [320, 380]) {
    await page.setViewportSize({ width, height: 800 });
    const usterki = () =>
      glowny.evaluate((przycisk, szerokosc) => {
        if (innerWidth !== szerokosc) return [`okno ma jeszcze ${innerWidth} px`];
        const pasek = przycisk.closest('.akcje')?.getBoundingClientRect();
        const { top, bottom } = przycisk.getBoundingClientRect();
        const { clientWidth, scrollWidth } = document.documentElement;
        const uciete = [...document.querySelectorAll<HTMLElement>('main :is(button, a)')].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0);
        return [
          !pasek && 'przycisk poza paskiem',
          pasek && Math.abs(pasek.bottom - innerHeight) > 1 && `pasek kończy się na ${pasek.bottom} px`,
          (top < 0 || bottom > innerHeight) && `przycisk: ${top}–${bottom} px`,
          scrollWidth > clientWidth && `strona ma ${scrollWidth} px`,
          ...uciete.map((e) => `ucięty napis: ${e.textContent}`),
        ].filter(Boolean);
      }, width);
    await expect.poll(usterki, { message: `${ekran}, ${width} px` }).toEqual([]);
  }
  // Następny ekran ma się otworzyć od góry także wtedy, gdy ten był przewinięty do końca niskiego okna.
  await page.setViewportSize({ width: 320, height: 620 });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
}

test('W-20/K1: od logowania do raportu i konta każdy ekran ma logo, „Moje konto” i główny przycisk na dole', async ({ page, request }) => {
  test.setTimeout(90_000);
  await wydajPrzeglad(sql);
  const uklad = (ekran: string, nazwa: string) => sprawdzUklad(page, ekran, przycisk(page, nazwa));
  const odnosnik = (name: string) => page.getByRole('main').getByRole('link', { name });
  await zaloguj(page, request, { przedLogowaniem: () => uklad('logowanie', 'Zaloguj się') });
  // Ekran startowy nie ma paska: główną czynnością jest karta „Sprawdź dokument” (plansza word-PanelStart).
  await otworzWybor(page);
  await uklad('wybór sposobu', 'Sprawdź');
  await wrocNaStart(page);
  await otworzWybor(page);
  await wybierzUmowe(page);
  await przyciskSprawdz(page).click();
  await expect(naglowek(page, WYNIK)).toBeVisible();
  await braki(page, 2);
  await sprawdzUklad(page, 'wyniki', odnosnik('Utwórz raport'));
  // Rozwijanie grup przewija okno, więc rozwinięty wynik sprawdzamy po powrocie na górę.
  await rozwin(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await sprawdzUklad(page, 'rozwinięte wyniki', odnosnik('Utwórz raport'));

  await punkt(page, KRYTYCZNY).click();
  await uklad('szczegół', 'Wstaw zapis');
  await przycisk(page, 'Pomiń').click();
  await expect(naglowek(page, 'Dlaczego pomijasz krytyczny wynik?')).toBeVisible();
  await uklad('powód pominięcia', 'Pomiń wynik');
  await przycisk(page, 'Anuluj').click();
  await expect(przycisk(page, 'Pomiń')).toBeFocused();
  await uklad('szczegół po „Anuluj”', 'Wstaw zapis');
  await przycisk(page, 'Pomiń').click();
  await page.getByLabel('Dlaczego pomijasz krytyczny wynik?').selectOption('Strony uzgodniły inaczej');
  await przycisk(page, 'Pomiń wynik').click();
  await expect(page.getByText('Wynik pominięty. Zapiszemy to w raporcie.')).toBeFocused();
  await sprawdzUklad(page, 'szczegół po decyzji', odnosnik('Następny wynik'));
  await odnosnik('Następny wynik').click();
  await expect(naglowek(page, KRYTYCZNY)).toHaveCount(0);
  await uklad('następny punkt', 'Wstaw zapis');

  await odnosnik('Wróć').click();
  await expect(naglowek(page, WYNIK)).toBeVisible();
  await sprawdzUklad(page, 'powrót do wyników', odnosnik('Utwórz raport'));
  await otworzRaport(page);
  await uklad('raport', 'Zapisz PDF');
  await page.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: 'Moje konto' }).click();
  await expect(naglowek(page, 'Moje konto')).toBeVisible();
  await sprawdzUklad(page, 'konto', odnosnik('Napisz do ISKT'));
  await odnosnik('Wróć').click();
  await expect(naglowek(page, WYNIK)).toBeVisible();
});

test('„Przejdź do treści” z klawiatury przenosi fokus do treści, a adres, historia i niezapisany powód zostają', async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  // Safari na Macu pomija odnośniki przy samym Tab; w CI (Linux) nie.
  const alt = process.platform === 'darwin' && test.info().project.name === 'webkit' ? 'Alt+' : '';
  const doTresci = page.getByRole('link', { name: 'Przejdź do treści' });
  const stan = () => page.evaluate(() => [location.href, history.length]);
  const maFokus = (cel: Locator) => cel.evaluate((e) => e === document.activeElement);
  const przejdz = async () => {
    await expect(doTresci).toBeFocused();
    await expect(doTresci).toBeInViewport({ ratio: 1 });
    expect((await doTresci.boundingBox())!.width, 'odnośnik z fokusem widać').toBeGreaterThan(80);
    const przed = await stan();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
    expect(await stan()).toEqual(przed);
  };
  await zaloguj(page, request, {
    przedLogowaniem: async () => {
      await expect(naglowek(page, 'Zaloguj się do Redacty')).toBeVisible();
      await page.keyboard.press(`${alt}Tab`);
      await przejdz();
      await page.keyboard.press(`${alt}Tab`);
      await expect(page.getByLabel('E-mail służbowy')).toBeFocused();
    },
  });
  await sprawdzDokument(page);
  await punkt(page, KRYTYCZNY).click();
  await przycisk(page, 'Pomiń').click();
  const powod = page.getByLabel('Dlaczego pomijasz krytyczny wynik?');
  await expect(powod).toBeFocused();
  await powod.selectOption('Strony uzgodniły inaczej');
  for (let i = 0; i < 10 && !(await maFokus(doTresci)); i += 1) await page.keyboard.press(`${alt}Shift+Tab`);
  await przejdz();
  await expect(naglowek(page, 'Dlaczego pomijasz krytyczny wynik?')).toBeVisible();
  await expect(powod.locator('option:checked')).toHaveText('Strony uzgodniły inaczej');
  await page.keyboard.press(`${alt}Tab`);
  await expect(page.getByRole('main').getByRole('link', { name: 'Wróć' })).toBeFocused();
});

/** Tabele, w których jakikolwiek wiersz zawiera tekst. */
async function tabeleZ(tekst: string): Promise<string[]> {
  const tabele = await sql<{ schemat: string; tabela: string }[]>`
    select n.nspname as schemat, c.relname as tabela from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind = 'r' and n.nspname not in ('pg_catalog', 'information_schema') and n.nspname not like 'pg\\_%'
      and has_schema_privilege(n.oid, 'usage') and has_table_privilege(c.oid, 'select')`;
  const znalezione: string[] = [];
  for (const { schemat, tabela } of tabele) {
    const [w] = await sql`select 1 from ${sql(schemat)}.${sql(tabela)} t where strpos(t::text, ${tekst}) > 0 limit 1`;
    if (w) znalezione.push(`${schemat}.${tabela}`);
  }
  return znalezione;
}

test('W-12/K1, K2, K4, K5, K6, W-14/K2: od umowy przez decyzje do PDF, a zdanie kontrolne nie opuszcza komputera', async ({
  page, request, context,
}) => {
  test.setTimeout(120_000);
  const znak = randomUUID().slice(0, 8);
  const zdanieKontrolne = `Zdanie kontrolne ${znak}: ${POLSKIE}, kategorie danych osób próbnych`;
  const plik = `umowa-kontrolna-${znak}`;
  const ruch: string[] = [];
  const zapytania: Promise<void>[] = [];
  const konsola: string[] = [];
  context.on('request', (z) => {
    ruch.push(`${z.method()} ${z.url()} ${z.postData() ?? ''}`);
    zapytania.push(z.allHeaders().then((n) => void ruch.push(JSON.stringify(n)), () => {}));
  });
  page.on('console', (k) => void konsola.push(k.text()));
  page.on('pageerror', (b) => void konsola.push(String(b)));

  const { wersja, email } = await zaloguj(page, request, {
    umowa: { zdanie: zdanieKontrolne, adres: `https://firma.example/Umowy/${plik}.docx?web=1` },
  });
  await sprawdzDokument(page);

  await punkt(page, AUDYT).click();
  await przycisk(page, 'Dodaj komentarz').click();
  await expect(page.getByText('Komentarz dodany. W raporcie: do przeglądu.')).toBeVisible();
  await expect(przycisk(page, 'Cofnij')).toBeEnabled();
  await page.getByRole('link', { name: 'Wszystkie wyniki' }).click();
  await punkt(page, NARUSZENIA).click();
  await przycisk(page, 'Wstaw zapis').click();
  await expect(page.getByText(/^Zapis wstawiony/)).toBeVisible();
  await expect(przycisk(page, 'Cofnij')).toBeEnabled();
  await page.getByRole('link', { name: 'Wszystkie wyniki' }).click();
  await punkt(page, KRYTYCZNY).click();
  await przycisk(page, 'Pomiń').click();
  await page.getByLabel('Dlaczego pomijasz krytyczny wynik?').selectOption('Strony uzgodniły inaczej');
  await przycisk(page, 'Pomiń wynik').click();
  await expect(page.getByText('Wynik pominięty. Zapiszemy to w raporcie.')).toBeVisible();
  await expect(przycisk(page, 'Cofnij')).toBeEnabled();
  await page.getByRole('link', { name: 'Wszystkie wyniki' }).click();

  await otworzRaport(page);
  await expect(page.getByText('Wyniki bez decyzji też trafią do raportu.')).toBeVisible();
  await sprawdzEkran(page);
  const przedRaportem = ruch.length;
  const strony = await zapiszPdf(page);
  await sprawdzEkran(page);

  expect(strony[0]).toContain(OBECNOSC);
  for (const s of strony) {
    expect(s).toContain(`wersja ${wersja}. Wynik nie zastępuje porady prawnej.`);
  }
  const tekst = strony.map((s) => s.replace(/Lista „[^”]*”, wersja \S+ Wynik nie.*?Strona \d+ z \d+\./, '')).join(' ').replace(/\s+/g, ' ');
  for (const t of [
    `Dokument: ${plik}.docx`, `Lista: „Umowa powierzenia”, wersja ${wersja}`, 'Stan prawny: 1 stycznia 2026', ', Ewa Próbna',
    'Ten dokument ma śledzone zmiany i ukryty tekst: Nie sprawdziliśmy ich treści.',
    'Decyzja: Do przeglądu, dodano komentarz w dokumencie', 'Decyzja: Wstawiono zapis jako śledzoną zmianę',
    'Decyzja: Pominięto. Powód: Strony uzgodniły inaczej', 'Bez decyzji: 9', zdanieKontrolne,
  ]) expect(tekst).toContain(t);
  for (const { nazwa, podstawa } of PUNKTY) {
    expect(tekst).toContain(`${nazwa} Status:`);
    expect(tekst).toContain(`Podstawa: ${podstawa}`);
  }

  await Promise.all(zapytania);
  const wTrakcie = ruch.slice(przedRaportem).filter((z) => /^(POST|PUT|PATCH) /.test(z));
  expect(wTrakcie, 'tworzenie raportu niczego nie wysyła').toEqual([]);
  expect(ruch.some((z) => z.startsWith('PUT') && z.includes('/decyzje/audyt')), 'nagranie obejmuje decyzje').toBe(true);
  expect(ruch.some((z) => z.includes('/api/konto')), 'nagranie obejmuje raport').toBe(true);
  const komentarz = 'Redacta: Prawo do audytu.';
  const dziennik = logi();
  // `znak` jest w zdaniu i w nazwie pliku, więc znajdzie je także przy innym zapisie polskich liter.
  for (const t of [znak, zdanieKontrolne, plik, komentarz]) {
    const kodowania = [t, encodeURIComponent(t), Buffer.from(t).toString('base64').replace(/.=*$/, '')];
    for (const k of new Set(kodowania)) {
      expect(ruch.filter((z) => z.includes(k)), `ruch: ${k}`).toEqual([]);
      expect(konsola.filter((z) => z.includes(k)), `konsola: ${k}`).toEqual([]);
      expect(dziennik.includes(k), `logi: ${k}`).toBe(false);
    }
  }
  expect(await tabeleZ(email), 'przegląd bazy widzi dane osoby').toContain('redacta.osoby');
  for (const t of [znak, komentarz]) expect(await tabeleZ(t), `baza: ${t}`).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage)))).not.toContain(znak);
});

/** Buduje panel z włączonymi zgłoszeniami błędów i podstawia go w tej karcie zamiast zwykłego. */
async function podstawPanelZeZgloszeniami(page: Page, katalog: string, dsn: string) {
  execFileSync('pnpm', ['exec', 'vite', 'build', '--outDir', katalog, '--emptyOutDir', '--logLevel', 'error'], {
    cwd: path.join(import.meta.dirname, '../apps/panel'),
    env: { ...process.env, NODE_ENV: 'production', SENTRY_DSN: dsn },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  await page.route((adres) => adres.pathname.startsWith('/panel/'), (trasa) => {
    const plik = new URL(trasa.request().url()).pathname.slice('/panel/'.length) || 'index.html';
    return trasa.fulfill({ path: path.join(katalog, plik) });
  });
}

test('W-14/K2: zgłoszenie błędu wychodzi, ale bez zdania kontrolnego z dokumentu', async ({ page, request }) => {
  test.setTimeout(90_000);
  const znak = randomUUID().slice(0, 8);
  // Z frazą z listy, żeby raport je cytował.
  const zdanieKontrolne = `Zdanie kontrolne ${znak}: ${POLSKIE}, kategorie danych osób próbnych`;
  // Testowy odbiorca: prawdziwy kod wysyła zgłoszenie, a przeglądarka oddaje je testowi zamiast sieci.
  const zgloszenia: string[] = [];
  await page.route('https://zgloszenia.example/**', (trasa) => {
    zgloszenia.push(`${trasa.request().url()}\n${JSON.stringify(trasa.request().headers())}\n${trasa.request().postData() ?? ''}`);
    return trasa.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, json: {} });
  });
  await podstawPanelZeZgloszeniami(page, test.info().outputPath('panel'), 'https://test@zgloszenia.example/1');
  const bledy: string[] = [];
  page.on('pageerror', (b) => void bledy.push(b.message));

  await zaloguj(page, request, { umowa: { zdanie: zdanieKontrolne, adres: `/Users/osoba/umowa-${znak}.docx` } });
  await sprawdzDokument(page);
  await otworzRaport(page);
  expect((await zapiszPdf(page)).join(' '), 'panel ma zdanie w pamięci').toContain(zdanieKontrolne);

  // Dwie drogi, którymi błąd z treścią dokumentu może wyjść poza kod panelu: wyjątek i odrzucona obietnica.
  // Zwykły skrypt strony, bo błędy z `page.evaluate` przeglądarka może zgłaszać inaczej niż błędy panelu.
  // Kolejno, bo tuż po wyjątku Sentry pomija następny błąd, żeby nie zgłosić tego samego dwa razy.
  const tresc = JSON.stringify(`Nie można przetworzyć: ${zdanieKontrolne}`);
  for (const [rodzaj, kod] of [
    ['RangeError', `throw new RangeError(${tresc})`],
    ['SyntaxError', `Promise.reject(new SyntaxError(${tresc}))`],
  ] as const) {
    await page.addScriptTag({ content: `setTimeout(() => { ${kod}; });` });
    await expect
      .poll(() => zgloszenia.filter((z) => z.includes(`"type":"${rodzaj}"`)).length, { message: `zgłoszenie ${rodzaj}` })
      .toBe(1);
  }
  await expect.poll(() => bledy.filter((b) => b.includes(zdanieKontrolne)).length, { message: 'oba błędy miały zdanie w treści' }).toBe(2);
  // `znak` jest w zdaniu i w nazwie pliku, więc znajdzie je także przy innym zapisie polskich liter.
  for (const t of [znak, 'Zdanie kontrolne', 'gęślą', 'Nie można']) {
    expect(zgloszenia.filter((z) => z.includes(t)), `zgłoszenia: ${t}`).toEqual([]);
  }
});

test('W-12/K3: gdy pobranie jest zablokowane, raport otwiera się jako nowy dokument Worda', async ({ page, request }) => {
  await page.addInitScript(() => {
    HTMLAnchorElement.prototype.click = () => {
      throw new DOMException('zablokowane', 'SecurityError');
    };
  });
  await zaloguj(page, request);
  await sprawdzDokument(page);
  await otworzRaport(page);
  await przycisk(page, 'Zapisz PDF').click();
  await expect(page.getByRole('alert').filter({ hasText: 'Nie udało się pobrać pliku. Otwórz raport jako nowy dokument Worda.' })).toBeVisible();
  await expect(przycisk(page, 'Otwórz jako dokument Worda')).toBeEnabled();
  await sprawdzEkran(page);
  await przycisk(page, 'Otwórz jako dokument Worda').click();
  await expect(page.getByText('Raport otwarty jako nowy dokument Worda.')).toBeVisible();
  const kopie = await page.evaluate(() => (globalThis as unknown as { atrapaWorda: { kopie: string[] } }).atrapaWorda.kopie);
  expect(kopie).toHaveLength(1);
  const akapity = akapityPakietu(new Uint8Array(Buffer.from(kopie[0]!, 'base64')));
  expect(akapity[0]).toBe(TYTUL);
  expect(akapity[1]).toContain(OBECNOSC);
  expect(akapity).toContain('Dokument: umowa-próbna.docx');
  for (const { nazwa } of PUNKTY) expect(akapity).toContain(nazwa);
});

test('W-18/K9: z wyniku z dwiema listami powstaje jeden raport w dwóch częściach, w PDF i w dokumencie Worda', async ({ page, request }) => {
  test.setTimeout(90_000);
  const wersjaPrzegladu = await wydajPrzeglad(sql);
  const { wersja } = await zaloguj(page, request, {
    umowa: { zdanie: `${POLSKIE}. Prowadzimy księgę zawodników i spis drużyn, a numer koszulki jest na karcie z dnia [data].` },
  });
  await sprawdzDokument(page);
  await expect(czesc(page, PRZEGLAD)).toBeVisible();
  await punkt(page, 'Numer koszulki').click();
  await przycisk(page, 'Treść wystarcza').click();
  await expect(przycisk(page, 'Cofnij')).toBeEnabled();
  await page.getByRole('link', { name: 'Wszystkie wyniki' }).click();

  await otworzRaport(page);
  await expect(page.getByText(`Umowa powierzenia, wersja ${wersja}, stan prawny na 1 stycznia 2026`)).toBeVisible();
  await expect(page.getByText(`${PRZEGLAD}, wersja ${wersjaPrzegladu}, stan prawny na 1 stycznia 2026`)).toBeVisible();
  for (const stan of ['Nie znaleźliśmy informacji', 'Zwróć uwagę']) {
    await expect(page.getByRole('term').filter({ hasText: stan })).toBeVisible();
  }
  // W-27/K4: to samo zdanie jest w treści i w stopce, więc miejsca są dwa.
  await expect(page.getByText('W dokumencie zostały 2 niedokończone miejsca. Zapiszemy to w raporcie.')).toBeVisible();
  await sprawdzEkran(page);
  const pdf = (await zapiszPdf(page)).join(' ');
  await sprawdzEkran(page);
  await przycisk(page, 'Otwórz jako dokument Worda').click();
  await expect(page.getByText('Raport otwarty jako nowy dokument Worda.')).toBeVisible();
  const kopie = await page.evaluate(() => (globalThis as unknown as { atrapaWorda: { kopie: string[] } }).atrapaWorda.kopie);
  const docx = akapityPakietu(new Uint8Array(Buffer.from(kopie[0]!, 'base64'))).join(' ');

  for (const [format, tekst] of Object.entries({ pdf, docx })) {
    const od = tekst.indexOf(`${PRZEGLAD} Lista: „`);
    const [szczegolowa, ogolna] = [tekst.slice(0, od), tekst.slice(od)];
    expect(od, format).toBeGreaterThan(0);
    expect(tekst.match(/Niedokończone miejsca: \d+/g), format).toEqual(['Niedokończone miejsca: 2']);
    expect(szczegolowa, format).toContain(`Lista: „Umowa powierzenia”, wersja ${wersja} Stan prawny: 1 stycznia 2026`);
    expect(szczegolowa, format).toContain(`${AUDYT} Status: Brakuje zapisu`);
    expect(ogolna, format).toMatch(new RegExp(`^${PRZEGLAD} Lista: „[^”]+”, wersja ${wersjaPrzegladu.replace('.', '\\.')} Stan prawny: 1 stycznia 2026`));
    expect(ogolna, format).toContain('Punkty, które nie dotyczą dokumentu: 1');
    expect(ogolna, format).toContain('Czas trzymania księgi Status: Nie znaleźliśmy informacji');
    expect(ogolna, format).toContain('Numer koszulki Status: Zwróć uwagę Decyzja: Treść wystarcza, ocenił ją człowiek');
  }
});

test('W-04/K3, K6: po wygaśnięciu licencji, na nowym komputerze, panel pobiera reguły, pokazuje braki i tworzy raport', async ({
  page, request,
}) => {
  test.setTimeout(90_000);
  const reguly = page.waitForResponse((o) => new URL(o.url()).pathname === '/api/listy');
  const { wersja } = await zaloguj(page, request, { waznaDo: -15, znanyKomputer: false });
  await expect(page.getByRole('heading', { level: 1, name: /^Licencja wygasła/ })).toBeVisible();
  await przycisk(page, 'Pokaż same braki').click();
  await sprawdzDokument(page);
  expect((await reguly).status()).toBe(200);
  await otworzRaport(page);
  await expect(page.getByText('Licencja wygasła, więc raport pokazuje same wyniki, bez decyzji.')).toBeVisible();
  await sprawdzEkran(page);
  const tekst = (await zapiszPdf(page)).join(' ');
  expect(tekst).toContain(`wersja ${wersja}`);
  expect(tekst).toContain('Licencja wygasła, więc raport pokazuje same wyniki, bez decyzji.');
  for (const nazwa of [AUDYT, NARUSZENIA]) expect(tekst).toContain(`${nazwa} Status: Brakuje zapisu Podstawa:`);
  expect(tekst).toContain(`${KRYTYCZNY} Status: Zapis jest, sprawdź treść Podstawa:`);
  expect(tekst).not.toMatch(/Decyzja:|Bez decyzji/);
  for (const { wzor } of PUNKTY) if (wzor) expect(tekst).not.toContain(wzor);
});

test('W-12: bez wyniku w tej sesji ekran raportu prosi o sprawdzenie dokumentu', async ({ page, request }) => {
  await zaloguj(page, request);
  await expect(naglowek(page, START)).toBeVisible();
  await page.goto('/panel/#/raport');
  await expect(page.getByText('Najpierw sprawdź dokument. Cytatów z poprzedniego sprawdzenia nie przechowujemy.')).toBeVisible();
  await expect(przycisk(page, 'Zapisz PDF')).toHaveCount(0);
  await sprawdzEkran(page);
});
