/** QA kamienia 3: scenariusze odbioru O-5 i O-6, od zmiany punktu w panelu ISKT do wyniku w panelu Worda i z powrotem. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, createHmac, randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import postgres from 'postgres';
import { plikDocx, wstawione, zdanie } from '../../apps/panel/src/odczyt/plikTestowy.ts';
import { czesc, otworzWybor, przyciskSprawdz, rozwin, START, wybierzUmowe } from '../atrapy/sprawdzenie.ts';
import { otworzWAtrapieWorda } from '../atrapy/word.ts';

// Test zakłada konta i wersję listy w lokalnej bazie, więc nie działa na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const AUTH = 'http://127.0.0.1:55621/auth/v1';
const HASLO = 'przykladowe-haslo-1';
const LISTA = 'umowa_powierzenia';
const DOKUMENT = 'QA M3: umowa z dwoma brakami';
const dane = <T>(plik: string) =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, '../../packages/silnik/dane', plik), 'utf8')) as T;
const TRESC = dane<{ punkty: { id: string; nazwa: string; frazy: string[] }[] }>('lista-przykladowa.json');
/** Fikcyjna umowa bez terminu zgłaszania naruszeń i prawa do audytu; wspomina tylko o audytorze. */
const UMOWA = dane<{ tekst: string; oczekiwane: Record<string, 'jest' | 'brak'> }>('umowa-przykladowa-2-dwa-braki.json');

const sql = postgres({
  host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres', max: 1,
  onnotice: () => {},
});

// Baza jest wspólna dla testów i przeglądarek: po teście nie zostaje szkic, obowiązująca wersja ani dokument testowy.
test.afterEach(async () => {
  const wynik = test.info();
  if (process.env.CI && wynik.status !== wynik.expectedStatus) {
    const { stdout, stderr } = spawnSync('docker', ['logs', '--tail', '60', 'supabase_edge_runtime_redacta'], { encoding: 'utf8' });
    console.log(`Log funkcji API:\n${stdout}\n${stderr}`);
  }
  await sql`delete from redacta.wyniki_testow where umowa_id in (select id from redacta.umowy_testowe where nazwa = ${DOKUMENT})`;
  await sql`delete from redacta.umowy_testowe where nazwa = ${DOKUMENT}`;
  await sql`delete from redacta.wersje_list where lista_id = ${LISTA} and stan = 'szkic'`;
  await sql`update redacta.wersje_list set stan = 'wycofana' where lista_id = ${LISTA} and stan = 'opublikowana'`;
});
test.afterAll(() => sql.end());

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

/** Losowy NIP z poprawną cyfrą kontrolną: baza jest wspólna dla obu przeglądarek. */
function losowyNip(): string {
  for (;;) {
    const cyfry = Array.from({ length: 9 }, () => randomInt(1, 10));
    const kontrolna = [6, 5, 7, 2, 3, 4, 5, 6, 7].reduce((s, w, i) => s + w * cyfry[i]!, 0) % 11;
    if (kontrolna < 10) return [...cyfry, kontrolna].join('');
  }
}

const naglowek = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name, exact: true });
const przycisk = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true });

async function zalozKonto(request: APIRequestContext, email: string): Promise<string> {
  const klucz = kluczSystemowy();
  const konto = await request.post(`${AUTH}/admin/users`, {
    headers: { apikey: klucz, authorization: `Bearer ${klucz}` },
    data: { email, password: HASLO, email_confirm: true },
  });
  expect(konto.status()).toBe(200);
  return ((await konto.json()) as { id: string }).id;
}

/** Obowiązująca wersja, w której każdy punkt wskazuje przepis, jak w wersjach zapisanych w panelu ISKT. */
async function wydajStara(znak: string): Promise<string> {
  const [r] = await sql<{ id: string }[]>`
    insert into redacta.regulacje (nazwa, numer, zrodlo)
    values (${`Ustawa QA ${znak}`}, 'Dz.U. 2026 poz. 2', 'https://prawo.example/2') returning id`;
  const [p] = await sql<{ id: string }[]>`
    insert into redacta.przepisy (regulacja_id, oznaczenie, tresc, od)
    values (${r!.id}, 'art. 28 ust. 3', 'Przykładowa treść przepisu.', '2018-05-25') returning id`;
  const tresc = JSON.stringify({ ...TRESC, punkty: TRESC.punkty.map((x) => ({ ...x, przepisy: [p!.id] })) });
  const numer = `${randomInt(1000, 10_000)}.${randomInt(0, 9000)}`;
  await sql`delete from redacta.wersje_list where lista_id = ${LISTA} and stan = 'szkic'`;
  await sql`insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
            values (${LISTA}, ${numer}, 'opublikowana', ${tresc}::text::jsonb, now())`;
  return numer;
}

/** Jedna osoba z rolą eksperta i zatwierdzającego w panelu ISKT. */
async function zalogujEksperta(page: Page, request: APIRequestContext, znak: string) {
  const email = `e2e-qa3-${znak}@iskt.example`;
  const id = await zalozKonto(request, email);
  await sql`insert into redacta.konta (user_id, imie_nazwisko) values (${id}, 'Ewa Ekspercka')`;
  await sql`insert into redacta.role_iskt (user_id, rola) values (${id}, 'ekspert'), (${id}, 'zatwierdzajacy')`;
  await page.goto('/iskt/');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Hasło').fill(HASLO);
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await page.getByRole('button', { name: 'Pokaż kod QR' }).click();
  await page.getByLabel('Kod z aplikacji').fill(kodTotp(await page.locator('code').innerText()));
  await page.getByRole('button', { name: 'Potwierdź' }).click();
  await expect(page.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: 'Listy' })).toBeVisible();
}

/** Osoba z licencją na znanym komputerze, z umową, w której prawo kontroli jest tylko w śledzonej zmianie. */
async function osobaWWordzie(browser: Browser, request: APIRequestContext, baseURL: string, znak: string) {
  const email = `qa3-${znak}@gmina.example`;
  const [o] = await sql<{ id: string }[]>`
    insert into redacta.organizacje (nazwa, nip, typ) values (${`Gmina QA3 ${znak}`}, ${losowyNip()}, 'samorzad') returning id`;
  const [j] = await sql<{ id: string }[]>`
    insert into redacta.jednostki (organizacja_id, nazwa) values (${o!.id}, 'Urząd QA') returning id`;
  await sql`
    insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy)
    values (${o!.id}, 'aktywna', current_date - 10, current_date + 30, current_date - 10, array[${LISTA}])`;
  await sql`
    insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan)
    values (${o!.id}, ${j!.id}, 'Ewa Próbna', ${email}, 'uzytkownik', 'zaproszona')`;
  const urzadzenie = randomUUID();
  await sql`insert into redacta.urzadzenia (user_id, znacznik_skrot, potwierdzono)
            values (${await zalozKonto(request, email)}, ${createHash('sha256').update(urzadzenie).digest('hex')}, now())`;

  const kontekst = await browser.newContext({ ignoreHTTPSErrors: true, baseURL });
  const word = await kontekst.newPage();
  const akapity = UMOWA.tekst.split('\n');
  await otworzWAtrapieWorda(word, {
    akapity,
    pakiet: Buffer.from(
      plikDocx(akapity.map(zdanie).join('') + wstawione('Administrator ma prawo kontroli.')),
    ).toString('base64'),
  });
  await word.addInitScript((z) => localStorage.setItem('partycja-redacta-urzadzenie', JSON.stringify(z)), urzadzenie);
  await word.goto('/panel/');
  await word.getByLabel('E-mail służbowy').fill(email);
  await word.getByLabel('Hasło', { exact: true }).fill(HASLO);
  await przycisk(word, 'Zaloguj się').click();
  return { word, zamknij: () => kontekst.close() };
}

test('O-5, O-6: zmiana punktu z panelu ISKT zmienia wynik w Wordzie dopiero po testach i publikacji, a wycofanie ją cofa', async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  test.setTimeout(240_000);
  // Pierwsze wywołanie funkcji pobiera jej zależności.
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
  const znak = randomUUID().slice(0, 8);
  const stara = await wydajStara(znak);
  const { word, zamknij } = await osobaWWordzie(browser, request, baseURL!, znak);
  await zalogujEksperta(page, request, znak);

  /** Otwiera panel w Wordzie od nowa i sprawdza dokument na liście w podanej wersji. */
  const sprawdzWWordzie = async (wersja: string, tytul: string, braki: RegExp[]) => {
    await word.goto('/panel/');
    await word.reload();
    await otworzWybor(word);
    await wybierzUmowe(word);
    await expect(word.getByText(`12 punktów, wersja ${wersja}`, { exact: true })).toBeVisible();
    await expect(word.getByRole('heading', { level: 2, name: 'Ten dokument ma śledzone zmiany' })).toBeVisible();
    await przyciskSprawdz(word).click();
    // Limit z O-6. Tu obejmuje też odczyt pliku z atrapy.
    await expect(czesc(word, 'Umowa powierzenia').getByText(tytul, { exact: true })).toBeVisible({ timeout: 2000 });
    await rozwin(word);
    const punkty = word.getByRole('main').getByRole('listitem').getByRole('link');
    await expect(punkty).toHaveCount(12);
    await expect(punkty.filter({ hasText: 'Brakuje zapisu' })).toHaveText(braki);
    await expect(word.getByRole('heading', { level: 2, name: 'Ten dokument ma śledzone zmiany' })).toBeVisible();
    await expect(word.getByText('Nie sprawdziliśmy ich treści.')).toBeVisible();
    await expect(word.getByText(`Lista „Umowa powierzenia”, wersja ${wersja}, stan prawny na`)).toBeVisible();
  };
  const NARUSZENIA = /^Termin zgłaszania naruszeń/;
  const AUDYT = /^Prawo do audytu/;

  await test.step('O-6: umowa z 2 brakami i śledzoną zmianą daje dokładnie 2 braki i ostrzeżenie', async () => {
    await expect(naglowek(word, START)).toBeVisible();
    await sprawdzWWordzie(stara, 'Brakuje 2 zapisów', [NARUSZENIA, AUDYT]);
  });

  const menu = page.getByRole('navigation', { name: 'Główna' });
  const publikuj = page.getByRole('button', { name: 'Zatwierdź i opublikuj' });
  let nowa = '';

  await test.step('O-5: zmieniony punkt bez testów nie daje się opublikować także przez API, a Word zostaje na starej wersji', async () => {
    await menu.getByRole('link', { name: 'Listy' }).click();
    await page.getByRole('button', { name: 'Utwórz szkic: Umowa powierzenia' }).click();
    const tytul = naglowek(page, /^Umowa powierzenia, szkic wersji \d+\.\d+$/);
    await expect(tytul).toBeVisible();
    nowa = (await tytul.innerText()).split(' ').at(-1)!;
    expect(nowa).not.toBe(stara);

    await page.getByRole('list', { name: 'Punkty listy' }).getByRole('button', { name: /Prawo do audytu/ }).click();
    const frazy = TRESC.punkty.find((p) => p.id === 'audyt')!.frazy;
    await page.getByLabel('Czego szukać w Wordzie').fill([...frazy, 'audytor*'].join('\n'));
    await page.getByLabel('Powód zmiany').fill('Audytor też wystarcza');
    await page.getByRole('button', { name: 'Zapisz szkic' }).click();
    await expect(page.getByText('Szkic jest zapisany.')).toBeVisible();
    await expect(page.getByText('Zmienione punkty: 1.')).toBeVisible();
    await expect(publikuj).toBeDisabled();

    const token = await page.evaluate(
      () => (JSON.parse(sessionStorage.getItem('redacta.iskt.sesja')!) as { token: string }).token,
    );
    const proba = await request.post(`/api/redakcja/listy/${LISTA}/wersje/${nowa}/publikacja`, {
      headers: { authorization: `Bearer ${token}` },
      data: { rewizja: 2, od: null, uzasadnienie: 'Próba bez testów' },
    });
    expect(proba.status()).toBe(409);
    expect(await proba.json()).toEqual({ kod: 'brak_testow' });
    await sprawdzWWordzie(stara, 'Brakuje 2 zapisów', [NARUSZENIA, AUDYT]);
  });

  await test.step('O-5: po testach na fikcyjnej umowie ekspert publikuje, a Word dostaje nową wersję i jej wynik', async () => {
    await menu.getByRole('link', { name: 'Dokumenty testowe' }).click();
    await page.getByRole('button', { name: 'Dodaj dokument' }).click();
    await page.getByLabel('Lista', { exact: true }).selectOption(LISTA);
    await page.getByLabel('Nazwa dokumentu').fill(DOKUMENT);
    await page.getByLabel('Tekst dokumentu').fill(UMOWA.tekst);
    for (const { id, nazwa } of TRESC.punkty) {
      await page.getByLabel(nazwa, { exact: true }).selectOption(id === 'audyt' ? 'jest' : UMOWA.oczekiwane[id]!);
    }
    await page.getByLabel('Dokument jest fikcyjny i nie ma prawdziwych danych').check();
    await page.getByRole('button', { name: 'Zapisz dokument' }).click();
    await expect(page.getByRole('row').filter({ hasText: DOKUMENT })).toBeVisible();

    await menu.getByRole('link', { name: 'Listy' }).click();
    await page.getByRole('link', { name: `Umowa powierzenia, wersja ${nowa}` }).click();
    await page.getByRole('button', { name: 'Uruchom testy' }).click();
    await expect(page.getByText('Testy przeszły. Możesz przekazać wersję do zatwierdzenia.')).toBeVisible();
    // Porównanie z poprzednią wersją pokazuje skutek zmiany, zanim zobaczy go klient.
    await expect(page.getByRole('row').filter({ hasText: 'Prawo do audytu' })).toContainText('zmienił się od poprzedniej wersji');
    await page.getByLabel('Uzasadnienie zatwierdzenia własnego szkicu').fill('Jedna osoba w zespole');
    await publikuj.click();
    await expect(page.getByText(`Opublikowano wersję ${nowa}.`)).toBeVisible();
    await sprawdzWWordzie(nowa, 'Brakuje 1 zapisu', [NARUSZENIA]);
  });

  await test.step('O-5: po wycofaniu Word wraca do poprzedniej wersji i jej wyniku', async () => {
    await page.getByRole('button', { name: 'Wycofaj' }).click();
    await expect(page.getByRole('dialog')).toContainText(`Klienci wrócą do wersji ${stara}.`);
    await page.getByRole('button', { name: 'Wycofaj wersję' }).click();
    await expect(page.getByText(`Wycofano wersję ${nowa}.`)).toBeVisible();
    await sprawdzWWordzie(stara, 'Brakuje 2 zapisów', [NARUSZENIA, AUDYT]);
  });
  await zamknij();
});
