/**
 * TYMCZASOWY, tylko na szkicu PR z QA: zrzuty ekranów kamienia 5 do porównania z planszami.
 * Każdy test celowo kończy się błędem, bo CI zapisuje raport ze zrzutami tylko po błędzie. Przed scaleniem plik znika.
 */
import { execFileSync } from 'node:child_process';
import { createHash, createHmac, randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import postgres from 'postgres';
import { plikDocx, zdanie } from '../../apps/panel/src/odczyt/plikTestowy.ts';
import { otworzWAtrapieWorda } from '../atrapy/word.ts';

test.skip(({ browserName }) => browserName !== 'chromium', 'zrzuty z jednej przeglądarki');
test.use({ trace: 'off' });

const HASLO = 'przykladowe-haslo-1';
const dane = (plik: string) => readFileSync(path.join(import.meta.dirname, '../../packages/silnik/dane', plik), 'utf8');
const TRESC = dane('lista-przykladowa.json');
const AKAPITY = (JSON.parse(dane('umowa-przykladowa-2-dwa-braki.json')) as { tekst: string }).tekst.split('\n');

const sql = postgres({
  host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres', max: 1,
  onnotice: () => {},
});
const wydane: string[] = [];
const kontaIskt: string[] = [];
test.afterEach(async () => {
  if (wydane.length) await sql`update redacta.wersje_list set stan = 'wycofana' where stan = 'opublikowana' and id in ${sql(wydane.splice(0))}`;
  if (kontaIskt.length) await sql`delete from auth.users where id in ${sql(kontaIskt.splice(0))}`;
});
test.afterAll(() => sql.end());

async function zalozKonto(request: APIRequestContext, email: string): Promise<string> {
  const stan = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const klucz = /^SERVICE_ROLE_KEY="?([^"\n]+)"?$/m.exec(stan)?.[1] ?? '';
  const konto = await request.post('http://127.0.0.1:55621/auth/v1/admin/users', {
    headers: { apikey: klucz, authorization: `Bearer ${klucz}` },
    data: { email, password: HASLO, email_confirm: true },
  });
  expect(konto.status()).toBe(200);
  return ((await konto.json()) as { id: string }).id;
}

function kodTotp(sekret: string): string {
  const bity = [...sekret.replace(/=+$/, '')]
    .map((z) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(z).toString(2).padStart(5, '0'))
    .join('');
  const licznik = Buffer.alloc(8);
  licznik.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const skrot = createHmac('sha1', Buffer.from((bity.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)))).update(licznik).digest();
  return String((skrot.readUInt32BE(skrot.at(-1)! & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

function losowyNip(): string {
  for (;;) {
    const cyfry = Array.from({ length: 9 }, () => randomInt(1, 10));
    const kontrolna = [6, 5, 7, 2, 3, 4, 5, 6, 7].reduce((s, w, i) => s + w * cyfry[i]!, 0) % 11;
    if (kontrolna < 10) return [...cyfry, kontrolna].join('');
  }
}

async function organizacja(znak: string, email: string): Promise<string> {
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
  return o!.id;
}

const naglowek = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name, exact: true });
const przycisk = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true });
const KONIEC = 'ZRZUTY GOTOWE (celowy błąd)';

async function zrzut(page: Page, nazwa: string) {
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  await page.mouse.move(0, 0);
  await test.info().attach(nazwa, {
    body: await page.screenshot({ fullPage: true, animations: 'disabled' }),
    contentType: 'image/png',
  });
}

const OKNA = [[1440, 'komputer'], [390, 'telefon']] as const;

test('zrzuty: serwis', async ({ page }) => {
  test.setTimeout(120_000);
  for (const [width, znak] of OKNA) {
    await page.setViewportSize({ width, height: 900 });
    for (const adres of [
      '/', '/anonimizacja-dokumentow-bip', '/sprawdzenie-dokumentu-rodo-ai-act', '/umowa-powierzenia-rodo',
      '/klauzula-informacyjna-rodo', '/polityka-korzystania-z-ai', '/rejestracja', '/logowanie', '/haslo',
      '/haslo/nowe#token=x', '/regulamin', '/informacja-o-danych', '/instalacja', '/nie-ma',
    ]) {
      await page.goto(adres);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await zrzut(page, `www-${znak}-${adres.replace(/\W+/g, '_')}`);
    }
  }

  await page.goto('/');
  await page.setViewportSize({ width: 390, height: 2000 });
  for (let i = 0; i < 8; i += 1) {
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), i * 2000);
    await test.info().attach(`tel-glowna-${i}`, { body: await page.screenshot(), contentType: 'image/png' });
  }

  const wKarcie = (nazwa: string, wartosc: object) =>
    page.evaluate(([n, w]) => sessionStorage.setItem(n, w), [nazwa, JSON.stringify(wartosc)] as const);
  await wKarcie('redacta.rejestracja', { email: 'osoba@example.com', klucz: 'x' });
  await page.goto('/potwierdz');
  for (const [width, znak] of OKNA) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByLabel('Kod z wiadomości')).toBeVisible();
    await zrzut(page, `www-${znak}-potwierdz`);
  }

  await wKarcie('redacta.sesja', { token: 'x', token_odnowienia: 'x' });
  const pusty = { plan: null, listy: [], wazna_do: null, pelny_dostep_do: null, organizacja: null, jednostka: null };
  let dostep: object = {};
  await page.route('**/api/konto', (trasa) =>
    trasa.fulfill({ json: { imie_nazwisko: 'Ewa Próbna', email: 'osoba@example.com', dostep } }),
  );
  for (const [stan, dane, tytul] of [
    ['aktywne', { ...pusty, stan: 'aktywna', organizacja: 'Gmina Przykładowa', jednostka: 'Urząd Gminy', wazna_do: '2027-06-30' }, 'Twoje konto'],
    ['czeka', { ...pusty, stan: 'czeka' }, 'Konto czeka na dostęp'],
  ] as const) {
    dostep = dane;
    await page.goto('/konto');
    for (const [width, znak] of OKNA) {
      await page.setViewportSize({ width, height: 900 });
      await expect(naglowek(page, tytul)).toBeVisible();
      await zrzut(page, `www-${znak}-konto-${stan}`);
    }
  }
  expect(KONIEC).toBe('');
});

test('zrzuty: panel ISKT', async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const znak = randomUUID().slice(0, 8);
  const email = `e2e-qa5-${znak}@iskt.example`;
  const id = await zalozKonto(request, email);
  kontaIskt.push(id);
  await sql`insert into redacta.konta (user_id, imie_nazwisko) values (${id}, 'Ewa Ekspercka')`;
  await sql`insert into redacta.role_iskt (user_id, rola)
            values (${id}, 'administrator'), (${id}, 'ekspert'), (${id}, 'zatwierdzajacy')`;
  const klient = await organizacja(znak, `osoba-${znak}@gmina.example`);

  await page.goto('/iskt/');
  await expect(page.getByLabel('E-mail')).toBeVisible();
  await zrzut(page, 'iskt-logowanie');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Hasło').fill(HASLO);
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await expect(page.getByRole('button', { name: 'Pokaż kod QR' })).toBeVisible();
  await zrzut(page, 'iskt-kod');
  await page.getByRole('button', { name: 'Pokaż kod QR' }).click();
  await page.getByLabel('Kod z aplikacji').fill(kodTotp(await page.locator('code').innerText()));
  await page.getByRole('button', { name: 'Potwierdź' }).click();
  await expect(page.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: 'Klienci' })).toBeVisible();

  for (const [sciezka, nazwa, tytul] of [
    ['/', 'start', 'Panel ISKT'], ['/klienci', 'klienci', 'Klienci i licencje'], ['/klienci/nowa', 'nowa', 'Nowa organizacja'],
    [`/klienci/${klient}`, 'klient', `Gmina QA5 ${znak}`], ['/przepisy', 'przepisy', 'Przepisy'],
    ['/listy', 'listy', 'Listy kontrolne'], ['/dokumenty-testowe', 'dokumenty-testowe', 'Dokumenty testowe'],
    ['/konta', 'konta', 'Konta ISKT'], ['/dziennik', 'dziennik', 'Dziennik'],
  ] as const) {
    await page.goto(`/iskt${sciezka}`);
    await expect(naglowek(page, tytul)).toBeVisible();
    await expect(page.getByText(/^(Wczytujemy|Sprawdzamy)/)).toHaveCount(0);
    await zrzut(page, `iskt-${nazwa}`);
  }
  await page.goto('/iskt/klienci');
  await page.getByLabel('Szukaj klienta').fill(znak);
  await expect(page.getByRole('row').filter({ hasText: znak })).toHaveCount(1);
  await zrzut(page, 'iskt-klienci-szukanie');
  expect(KONIEC).toBe('');
});

test('zrzuty: Word', async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 380, height: 800 });
  const znak = randomUUID().slice(0, 8);
  const email = `qa5z-${znak}@gmina.example`;
  const klient = await organizacja(znak, email);
  const urzadzenie = randomUUID();
  await sql`insert into redacta.urzadzenia (user_id, znacznik_skrot, potwierdzono)
            values (${await zalozKonto(request, email)}, ${createHash('sha256').update(urzadzenie).digest('hex')}, now())`;
  await otworzWAtrapieWorda(page, {
    akapity: AKAPITY, pakiet: Buffer.from(plikDocx(AKAPITY.map(zdanie).join(''))).toString('base64'),
  });
  await page.addInitScript((z) => localStorage.setItem('partycja-redacta-urzadzenie', JSON.stringify(z)), urzadzenie);

  await page.goto('/panel/');
  await expect(page.getByLabel('E-mail służbowy')).toBeVisible();
  await zrzut(page, 'word-logowanie');
  await page.getByLabel('E-mail służbowy').fill(email);
  await page.getByLabel('Hasło', { exact: true }).fill(HASLO);
  await przycisk(page, 'Zaloguj się').click();
  await expect(page.getByRole('radio', { name: /^Umowa powierzenia/ })).toBeChecked();
  await zrzut(page, 'word-start');
  await przycisk(page, 'Sprawdź dokument').click();
  await expect(naglowek(page, 'Brakuje 2 zapisów')).toBeVisible();
  await zrzut(page, 'word-wyniki');

  const otworz = (nazwa: string) =>
    page.getByRole('main').getByRole('listitem').getByRole('link').filter({ hasText: nazwa }).click();
  await otworz('Prawo do audytu');
  await expect(przycisk(page, 'Wstaw zapis')).toBeEnabled();
  await zrzut(page, 'word-szczegol');
  await przycisk(page, 'Wstaw zapis').click();
  await expect(przycisk(page, 'Cofnij')).toBeEnabled();
  await zrzut(page, 'word-szczegol-po-decyzji');
  await page.getByRole('link', { name: 'Wszystkie wyniki' }).click();
  await otworz('Rodzaj danych i osoby');
  await przycisk(page, 'Pomiń').click();
  await expect(page.getByLabel('Dlaczego pomijasz krytyczny wynik?')).toBeVisible();
  await zrzut(page, 'word-pominiecie');
  await przycisk(page, 'Anuluj').click();
  await page.getByRole('link', { name: 'Wszystkie wyniki' }).click();

  await page.getByRole('link', { name: 'Utwórz raport' }).click();
  await expect(naglowek(page, 'Raport ze sprawdzenia')).toBeVisible();
  await zrzut(page, 'word-raport');
  await page.getByRole('link', { name: 'Moje konto' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Zmiany w listach' })).toBeVisible();
  await zrzut(page, 'word-konto');

  await page.goto('/panel/#/');
  await sql`update redacta.licencje set wazna_do = current_date - 20 where organizacja_id = ${klient}`;
  await page.reload();
  await expect(naglowek(page, /^Licencja wygasła/)).toBeVisible();
  await zrzut(page, 'word-wygasla');
  await sql`update redacta.osoby set stan = 'zaproszona', user_id = null where email = ${email}`;
  await page.reload();
  await expect(naglowek(page, 'Konto czeka na dostęp')).toBeVisible();
  await zrzut(page, 'word-czeka');
  expect(KONIEC).toBe('');
});
