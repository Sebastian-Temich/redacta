/**
 * QA kamienia 8: droga właściciela z O-19, O-20 i O-24. Dwa pliki spoza repo stają się szkicami, po testach i publikacji
 * w panelu ISKT zmieniają wynik w Wordzie, a jedno sprawdzenie dwiema listami trafia do licznika i raportu.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, createHmac, randomInt, randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import postgres from 'postgres';
import { plikDocx, zdanie } from '../../apps/panel/src/odczyt/plikTestowy.ts';
import { braki, czesc, opcja, otworzWybor, PRZEGLAD, przyciskSprawdz, WYNIK, zwolnijPrzeglad } from '../atrapy/sprawdzenie.ts';
import { otworzWAtrapieWorda } from '../atrapy/word.ts';

// Test zakłada konta i listy w lokalnej bazie, więc nie działa na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const REPO = path.join(import.meta.dirname, '../..');
const AUTH = 'http://127.0.0.1:55621/auth/v1';
const HASLO = 'przykladowe-haslo-1';
const LISTA = 'umowa_powierzenia';
const DOKUMENT = 'QA M8: umowa z dwoma brakami';
const ZAPROSZENIE = 'QA M8: zaproszenie na mecz';
type Tresc = { punkty: { id: string }[] } & Record<string, unknown>;
const dane = <T>(plik: string) => JSON.parse(readFileSync(path.join(REPO, 'packages/silnik/dane', plik), 'utf8')) as T;
/** Fikcyjna umowa bez terminu zgłaszania naruszeń i prawa do audytu. */
const UMOWA = dane<{ tekst: string; oczekiwane: Record<string, string> }>('umowa-przykladowa-2-dwa-braki.json');
const KLUB = ['Prowadzimy księgę zawodników i spis drużyn.', 'Numer koszulki jest na karcie.'];

const sql = postgres({
  host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres', max: 1,
  onnotice: () => {},
});

let katalog = '';
let idPrzegladu = '';

// Baza jest wspólna dla testów i przeglądarek: po teście nie zostaje szkic, obowiązująca wersja, dokument ani przegląd.
test.afterEach(async () => {
  const wynik = test.info();
  if (process.env.CI && wynik.status !== wynik.expectedStatus) {
    const { stdout, stderr } = spawnSync('docker', ['logs', '--tail', '60', 'supabase_edge_runtime_redacta'], { encoding: 'utf8' });
    console.log(`Log funkcji API:\n${stdout}\n${stderr}`);
  }
  if (katalog) rmSync(katalog, { recursive: true, force: true });
  for (const nazwa of [DOKUMENT, ZAPROSZENIE]) {
    await sql`delete from redacta.wyniki_testow where umowa_id in (select id from redacta.umowy_testowe where nazwa = ${nazwa})`;
    await sql`delete from redacta.umowy_testowe where nazwa = ${nazwa}`;
  }
  await sql`delete from redacta.wersje_list where lista_id = ${LISTA} and stan = 'szkic'`;
  await sql`update redacta.wersje_list set stan = 'wycofana' where lista_id = ${LISTA} and stan = 'opublikowana'`;
  if (idPrzegladu) await zwolnijPrzeglad(sql, idPrzegladu);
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

const naglowek = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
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

/** Stan sprzed aktualizacji: obowiązująca lista bez rozpoznawania i dokument testowy bez oczekiwanego rodzaju. */
async function dawnaLista(znak: string) {
  const [r] = await sql<{ id: string }[]>`
    insert into redacta.regulacje (nazwa, numer, zrodlo)
    values (${`Ustawa QA8 ${znak}`}, ${`QA8/${znak}`}, 'https://prawo.example/8') returning id`;
  const [p] = await sql<{ id: string }[]>`
    insert into redacta.przepisy (regulacja_id, oznaczenie, tresc, od)
    values (${r!.id}, 'art. 28 ust. 3', 'Przykładowa treść przepisu.', '2018-05-25') returning id`;
  const lista = dane<Tresc>('lista-przykladowa.json');
  const tresc = JSON.stringify({ ...lista, punkty: lista.punkty.map((x) => ({ ...x, przepisy: [p!.id] })) });
  const numer = `${randomInt(1000, 10_000)}.${randomInt(0, 9000)}`;
  await sql`delete from redacta.wersje_list where lista_id = ${LISTA} and stan = 'szkic'`;
  await sql`insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
            values (${LISTA}, ${numer}, 'opublikowana', ${tresc}::text::jsonb, now())`;
  await sql`insert into redacta.umowy_testowe (lista_id, nazwa, fikcyjna, tekst, oczekiwane)
            values (${LISTA}, ${DOKUMENT}, true, ${UMOWA.tekst}, ${JSON.stringify(UMOWA.oczekiwane)}::text::jsonb)`;
}

/** Dwa pliki w kształcie z `scripts/dane/README.md`, poza repo, z fikcyjną treścią. */
function pliki(znak: string, przeglad: string) {
  const ogolna = dane<Tresc>('lista-ogolna-przykladowa.json');
  katalog = mkdtempSync(path.join(process.env.TMPDIR ?? tmpdir(), 'redacta-qa-m8.'));
  const zapisz = (nazwa: string, tresc: object) => {
    const plik = path.join(katalog, nazwa);
    writeFileSync(plik, JSON.stringify({ format: 1, ...tresc }));
    return plik;
  };
  return {
    ogolny: zapisz('przeglad.json', {
      lista: { id: idPrzegladu, nazwa: przeglad, rodzaj: 'ogolna' },
      powod: 'Pierwsza treść z pliku',
      regulacje: [{
        nazwa: `Regulamin QA8 ${znak}`, numer: `REG8/${znak}`, zrodlo: 'https://zasady.example/qa8',
        przepisy: [{ klucz: 'pkt-1', oznaczenie: 'pkt 1', tresc: 'Przykładowa treść punktu 1.', od: '2026-01-01' }],
      }],
      tresc: { ...ogolna, punkty: ogolna.punkty.map((p) => ({ ...p, przepisy: ['pkt-1'] })) },
      dokumenty: [{
        nazwa: 'Karta drużyny', fikcyjna: true, tekst: ['Karta drużyny', ...KLUB].join('\n'),
        oczekiwane: {
          'przyklad-opiekun': 'pokazany', 'przyklad-czas': 'pokazany', 'przyklad-koszulka': 'pokazany',
          'przyklad-robot': 'ukryty', 'przyklad-brudnopis': 'ukryty',
        },
      }],
    }),
    uzupelnienie: zapisz('uzupelnienie.json', {
      lista: { id: LISTA, nazwa: 'Umowa powierzenia' },
      uzupelnij: {
        rozpoznanie: { tytul: ['umowa powierzenia'], tresc: [] },
        zastepuje: ['przyklad-opiekun'],
        oczekiwany_rodzaj: [{ dokument: DOKUMENT, rodzaj: 'pewna' }],
      },
      dokumenty: [{ nazwa: ZAPROSZENIE, fikcyjna: true, tekst: 'Zapraszamy na mecz.', oczekiwane: {}, oczekiwany_rodzaj: 'brak' }],
    }),
  };
}

/** To samo, co `pnpm dane:dodaj --plik ŚCIEŻKA`. */
function dodaj(plik: string, ...opcje: string[]) {
  const w = spawnSync(process.execPath, ['scripts/dane/dodaj.ts', '--plik', plik, ...opcje], { cwd: REPO, encoding: 'utf8' });
  return { kod: w.status, tekst: w.stdout, blad: w.stderr };
}

/** Jedna osoba z rolą eksperta i zatwierdzającego w panelu ISKT. */
async function zalogujEksperta(page: Page, request: APIRequestContext, znak: string) {
  const email = `e2e-qa8-${znak}@iskt.example`;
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

/** Osoba z licencją na znanym komputerze, z umową, do której dopisano zdania włączające przegląd. */
async function osobaWWordzie(browser: Browser, request: APIRequestContext, baseURL: string, znak: string) {
  const email = `qa8-${znak}@gmina.example`;
  const [o] = await sql<{ id: string }[]>`
    insert into redacta.organizacje (nazwa, nip, typ) values (${`Gmina QA8 ${znak}`}, ${losowyNip()}, 'samorzad') returning id`;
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
  const akapity = [...UMOWA.tekst.split('\n'), ...KLUB];
  await otworzWAtrapieWorda(word, {
    akapity, pakiet: Buffer.from(plikDocx(akapity.map(zdanie).join(''))).toString('base64'),
  });
  await word.addInitScript((z) => localStorage.setItem('partycja-redacta-urzadzenie', JSON.stringify(z)), urzadzenie);
  await word.goto('/panel/');
  await word.getByLabel('E-mail służbowy').fill(email);
  await word.getByLabel('Hasło', { exact: true }).fill(HASLO);
  await przycisk(word, 'Zaloguj się').click();
  return { word, organizacja: o!.id, zamknij: () => kontekst.close() };
}

test('O-19, O-20, O-24: dwa pliki po testach i publikacji dają w Wordzie jedno sprawdzenie w dwóch częściach i jeden raport', async ({
  page, request, browser, baseURL,
}) => {
  test.setTimeout(240_000);
  // Pierwsze wywołanie funkcji pobiera jej zależności.
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
  const ogolne = async () => [...(await sql<{ id: string }[]>`select id from redacta.listy where rodzaj = 'ogolna'`)];
  expect(await ogolne(), 'test potrzebuje bazy bez przeglądu ogólnego').toEqual([]);

  const znak = randomUUID().slice(0, 8);
  const przeglad = `Przegląd QA8 ${znak}`;
  idPrzegladu = `qa8_przeglad_${znak}`;
  await dawnaLista(znak);
  const { ogolny, uzupelnienie } = pliki(znak, przeglad);

  let nowa = '';
  await test.step('O-19: --sprawdz niczego nie zapisuje, a zła kolejność plików daje kod z instrukcji', async () => {
    const sprawdzony = dodaj(ogolny, '--sprawdz');
    expect(sprawdzony, sprawdzony.blad).toMatchObject({ kod: 0 });
    expect(sprawdzony.tekst).toContain('Plik jest poprawny. Nic nie zapisano.\nSzkic: powstanie 1.0 nowej listy.');
    expect(await ogolne()).toEqual([]);
    const zaWczesnie = dodaj(uzupelnienie, '--sprawdz');
    expect(zaWczesnie.kod).toBe(1);
    expect(zaWczesnie.blad).toContain('zastapiony_punkt');
  });

  await test.step('O-19: zapis tworzy dwa szkice, a ponowienie niczego nie dubluje', async () => {
    const pierwszy = dodaj(ogolny);
    expect(pierwszy, pierwszy.blad).toMatchObject({ kod: 0 });
    expect(pierwszy.tekst).toContain('Dodane: regulacje: 1, przepisy: 1, dokumenty testowe: 1, oczekiwany rodzaj: 0.');
    const drugi = dodaj(uzupelnienie);
    expect(drugi, drugi.blad).toMatchObject({ kod: 0 });
    expect(drugi.tekst).toContain('Dodane: regulacje: 0, przepisy: 0, dokumenty testowe: 1, oczekiwany rodzaj: 1.');
    nowa = /powstał (\d+\.\d+) istniejącej listy/.exec(drugi.tekst)![1]!;
    for (const plik of [ogolny, uzupelnienie]) {
      expect(dodaj(plik).tekst).toContain('Dodane: regulacje: 0, przepisy: 0, dokumenty testowe: 0, oczekiwany rodzaj: 0.');
    }
  });

  const { word, organizacja, zamknij } = await osobaWWordzie(browser, request, baseURL!, znak);
  await test.step('szkiców nie widać w Wordzie', async () => {
    await otworzWybor(word);
    await expect(word.getByText('Nie udało się wczytać przeglądu ogólnego. Spróbuj ponownie albo sprawdź samą listę.')).toBeVisible();
  });

  await zalogujEksperta(page, request, znak);
  for (const [nazwa, numer] of [[przeglad, '1.0'], ['Umowa powierzenia', nowa]] as const) {
    await test.step(`O-19: testy i publikacja w panelu ISKT: ${nazwa}`, async () => {
      await page.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: 'Listy' }).click();
      await page.getByRole('link', { name: `${nazwa}, wersja ${numer}`, exact: true }).click();
      await expect(naglowek(page, `${nazwa}, szkic wersji ${numer}`)).toBeVisible();
      const publikuj = page.getByRole('button', { name: 'Zatwierdź i opublikuj' });
      await expect(publikuj).toBeDisabled();
      await page.getByRole('button', { name: 'Uruchom testy' }).click();
      await expect(page.getByText('Testy przeszły. Możesz przekazać wersję do zatwierdzenia.')).toBeVisible();
      await page.getByLabel('Uzasadnienie zatwierdzenia własnego szkicu').fill('Treść wczytana z pliku i sprawdzona');
      await publikuj.click();
      await expect(page.getByText(`Opublikowano wersję ${numer}.`)).toBeVisible();
    });
  }

  await test.step('O-20: Word rozpoznaje umowę i pokazuje dwie części bez punktu, który zastępuje lista', async () => {
    await word.goto('/panel/');
    await word.reload();
    await otworzWybor(word);
    await expect(opcja(word, 'Szczegółowo')).toBeChecked();
    await przyciskSprawdz(word).click();
    await expect(naglowek(word, WYNIK)).toBeVisible();
    await expect(word.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(['Umowa powierzenia', PRZEGLAD]);
    await braki(word, 2);
    await expect(czesc(word, PRZEGLAD).getByRole('listitem').getByRole('link')).toHaveText([/^Czas trzymania księgi/, /^Numer koszulki/]);
  });

  await test.step('O-24: jeden raport ma obie wersje, a „Moje konto” liczy jedno sprawdzenie', async () => {
    await word.getByRole('link', { name: 'Utwórz raport' }).click();
    await expect(word.getByText(`Umowa powierzenia, wersja ${nowa}, stan prawny na 1 stycznia 2026`)).toBeVisible();
    await expect(word.getByText(`${PRZEGLAD}, wersja 1.0, stan prawny na 1 stycznia 2026`)).toBeVisible();
    await expect
      .poll(async () => [...(await sql`
        select count(*)::int as wiersze, count(distinct grupa_id)::int as sprawdzenia
        from redacta.sprawdzenia where organizacja_id = ${organizacja}`)])
      .toEqual([{ wiersze: 2, sprawdzenia: 1 }]);
    await word.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: 'Moje konto' }).click();
    await expect(word.locator('dl > div').filter({ hasText: 'Sprawdzenia' })).toHaveText(/^Sprawdzenia w \p{L}+1$/u);
  });
  await zamknij();
});
