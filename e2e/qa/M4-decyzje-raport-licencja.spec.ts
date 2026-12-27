/** QA kamienia 4: scenariusze odbioru O-7, O-8 i O-9, od decyzji w Wordzie przez raport do licencji wygaszonej w panelu ISKT. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, createHmac, randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import postgres from 'postgres';
import { plikDocx, wstawione, zdanie } from '../../apps/panel/src/odczyt/plikTestowy.ts';
import { tekstStron } from '../../apps/panel/src/raport/tekstPdf.ts';
import { otworzWAtrapieWorda } from '../atrapy/word.ts';

// Test zakłada konta i wersję listy w lokalnej bazie, więc nie działa na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const HASLO = 'przykladowe-haslo-1';
const AUDYT = 'Prawo do audytu';
const NARUSZENIA = 'Termin zgłaszania naruszeń';
const KRYTYCZNY = 'Rodzaj danych i osoby';
const WYGASLA = 'Licencja wygasła, więc raport pokazuje same wyniki, bez decyzji.';
/** Fraza z listy sprawia, że raport cytuje to zdanie. */
const POLSKIE = 'Zażółć gęślą jaźń ŁÓDŹ: kategorie danych osób próbnych.';
const dane = (plik: string) => readFileSync(path.join(import.meta.dirname, '../../packages/silnik/dane', plik), 'utf8');
const TRESC = dane('lista-przykladowa.json');
const PUNKTY = (JSON.parse(TRESC) as { punkty: { id: string; nazwa: string; wzor?: string }[] }).punkty;
const wzor = (id: string) => PUNKTY.find((p) => p.id === id)!.wzor!;
/** Fikcyjna umowa z 2 brakami: naruszenia i audyt. */
const AKAPITY = [
  ...(JSON.parse(dane('umowa-przykladowa-2-dwa-braki.json')) as { tekst: string }).tekst.split('\n'), POLSKIE,
];

const sql = postgres({
  host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres', max: 1,
  onnotice: () => {},
});

// Baza jest wspólna dla testów i przeglądarek: po teście nie zostaje obowiązująca wersja ani administrator.
const wydane: string[] = [];
const kontaIskt: string[] = [];
test.afterEach(async () => {
  const wynik = test.info();
  if (process.env.CI && wynik.status !== wynik.expectedStatus) {
    const { stdout, stderr } = spawnSync('docker', ['logs', '--tail', '60', 'supabase_edge_runtime_redacta'], { encoding: 'utf8' });
    console.log(`Log funkcji API:\n${stdout}\n${stderr}`);
  }
  if (wydane.length) await sql`update redacta.wersje_list set stan = 'wycofana' where stan = 'opublikowana' and id in ${sql(wydane.splice(0))}`;
  if (kontaIskt.length) await sql`delete from auth.users where id in ${sql(kontaIskt.splice(0))}`;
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

async function zalozKonto(request: APIRequestContext, email: string): Promise<string> {
  const konto = await request.post('http://127.0.0.1:55621/auth/v1/admin/users', {
    headers: { apikey: kluczSystemowy(), authorization: `Bearer ${kluczSystemowy()}` },
    data: { email, password: HASLO, email_confirm: true },
  });
  expect(konto.status()).toBe(200);
  return ((await konto.json()) as { id: string }).id;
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

/** Dzień w Warszawie, bo według niego baza liczy ważność licencji. */
function zaDni(dni: number): Date {
  const dzis = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(new Date());
  return new Date(Date.parse(`${dzis}T00:00:00Z`) + dni * 86_400_000);
}

const naglowek = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name, exact: true });
const przycisk = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true });

interface Dokument {
  akapity: string[];
  zmiany: { type: string; text: string }[];
  komentarze: { content: string }[];
}
const dokument = (page: Page) =>
  page.evaluate(() => {
    const { akapity, zmiany, komentarze } = (globalThis as unknown as { atrapaWorda: Dokument }).atrapaWorda;
    return { akapity, zmiany: zmiany.map(({ type, text }) => ({ type, text })), komentarze: komentarze.length };
  });

async function otworzPunkt(word: Page, nazwa: string) {
  await word.getByRole('main').getByRole('listitem').getByRole('link').filter({ hasText: nazwa }).click();
  await expect(naglowek(word, nazwa)).toBeVisible();
}
const wrocDoWynikow = (word: Page) => word.getByRole('link', { name: 'Wszystkie wyniki' }).click();

async function sprawdzDokument(word: Page) {
  await expect(naglowek(word, 'Co sprawdzić w tym dokumencie?')).toBeVisible();
  await przycisk(word, 'Sprawdź dokument').click();
  await expect(naglowek(word, 'Brakuje 2 zapisów')).toBeVisible();
}

/** Tworzy raport, zapisuje PDF i zwraca tekst stron. */
async function raport(word: Page): Promise<string[]> {
  await word.getByRole('link', { name: 'Utwórz raport' }).click();
  await expect(naglowek(word, 'Raport ze sprawdzenia')).toBeVisible();
  const pobranie = word.waitForEvent('download');
  await przycisk(word, 'Zapisz PDF').click();
  return (await tekstStron(readFileSync(await (await pobranie).path()))).map((s) => s.replace(/\s+/g, ' '));
}

test('O-7, O-8, O-9: decyzje trafiają do raportu, a po wygaszeniu licencji w panelu ISKT zostają same braki, raport i stan konta', async ({
  page: word,
  context,
  request,
}) => {
  test.setTimeout(150_000);
  // Pierwsze wywołanie funkcji pobiera jej zależności.
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
  const znak = randomUUID().slice(0, 8);
  const klient = `Gmina QA4 ${znak}`;
  const email = `qa4-${znak}@gmina.example`;
  const numer = `${randomInt(1000, 10_000)}.${randomInt(0, 10_000)}`;
  const [w] = await sql<{ id: string }[]>`
    insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
    values ('umowa_powierzenia', ${numer}, 'opublikowana', ${TRESC}::text::jsonb, now()) returning id`;
  wydane.push(w!.id);
  const [o] = await sql<{ id: string }[]>`
    insert into redacta.organizacje (nazwa, nip, typ) values (${klient}, ${losowyNip()}, 'samorzad') returning id`;
  const [j] = await sql<{ id: string }[]>`
    insert into redacta.jednostki (organizacja_id, nazwa) values (${o!.id}, 'Urząd QA') returning id`;
  await sql`
    insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy)
    values (${o!.id}, 'aktywna', current_date - 100, current_date + 30, current_date - 100, array['umowa_powierzenia'])`;
  await sql`
    insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan)
    values (${o!.id}, ${j!.id}, 'Ewa Próbna', ${email}, 'uzytkownik', 'zaproszona')`;
  const urzadzenie = randomUUID();
  await sql`insert into redacta.urzadzenia (user_id, znacznik_skrot, potwierdzono)
            values (${await zalozKonto(request, email)}, ${createHash('sha256').update(urzadzenie).digest('hex')}, now())`;

  await otworzWAtrapieWorda(word, {
    akapity: AKAPITY,
    adres: '/Users/osoba/umowa-próbna.docx',
    pakiet: Buffer.from(plikDocx(AKAPITY.map(zdanie).join('') + wstawione('Dopisek w śledzonej zmianie'))).toString('base64'),
  });
  await word.addInitScript((z) => localStorage.setItem('partycja-redacta-urzadzenie', JSON.stringify(z)), urzadzenie);
  await word.goto('/panel/');
  await word.getByLabel('E-mail służbowy').fill(email);
  await word.getByLabel('Hasło', { exact: true }).fill(HASLO);
  await przycisk(word, 'Zaloguj się').click();

  await test.step('O-7: wstawienie jest śledzone i cofa się, a pominięcie krytycznego punktu wymaga powodu', async () => {
    await sprawdzDokument(word);
    await otworzPunkt(word, AUDYT);
    await przycisk(word, 'Wstaw zapis').click();
    await expect(word.getByText('Zapis wstawiony jako śledzona zmiana.')).toBeVisible();
    expect((await dokument(word)).zmiany).toEqual([{ type: 'Added', text: wzor('audyt') }]);
    await przycisk(word, 'Cofnij').click();
    await expect(przycisk(word, 'Wstaw zapis')).toBeVisible();
    expect(await dokument(word)).toEqual({ akapity: AKAPITY, zmiany: [], komentarze: 0 });

    // Decyzja zmieniona po cofnięciu: raport ma pokazać tylko komentarz.
    await przycisk(word, 'Dodaj komentarz').click();
    await expect(word.getByText('Komentarz dodany. W raporcie: do przeglądu.')).toBeVisible();
    expect(await dokument(word)).toEqual({ akapity: AKAPITY, zmiany: [], komentarze: 1 });
    await wrocDoWynikow(word);

    // Wzór ma puste miejsce „[liczba]”, więc komunikat każe je uzupełnić (karta W-11, stan „Sukces z uzupełnieniem”).
    await otworzPunkt(word, NARUSZENIA);
    await przycisk(word, 'Wstaw zapis').click();
    await expect(word.getByText('Zapis wstawiony. Uzupełnij w dokumencie miejsce w nawiasie.')).toBeVisible();
    expect((await dokument(word)).zmiany).toEqual([{ type: 'Added', text: wzor('naruszenia') }]);
    await wrocDoWynikow(word);

    await otworzPunkt(word, KRYTYCZNY);
    await przycisk(word, 'Pomiń').click();
    await przycisk(word, 'Pomiń wynik').click();
    await expect(word.getByText('Wybierz powód. Zapiszemy go w raporcie.')).toBeVisible();
    await word.getByLabel('Dlaczego pomijasz krytyczny wynik?').selectOption('Strony uzgodniły inaczej');
    await przycisk(word, 'Pomiń wynik').click();
    await expect(word.getByText('Wynik pominięty. Zapiszemy to w raporcie.')).toBeVisible();
    await wrocDoWynikow(word);
  });

  await test.step('O-8: PDF ma polskie znaki, wersję listy, wyniki, ostatnie decyzje, części niesprawdzone i zastrzeżenie', async () => {
    const strony = await raport(word);
    expect(strony[0]).toContain('Redacta sprawdziła obecność zapisów i nie oceniała ich treści.');
    for (const s of strony) expect(s).toContain(`wersja ${numer}. Wynik nie zastępuje porady prawnej.`);
    // Bez stopek, bo punkt może przechodzić na następną stronę.
    const tekst = strony.map((s) => s.replace(/Lista „[^”]*”, wersja \S+ Wynik nie.*?Strona \d+ z \d+\./, '')).join(' ').replace(/\s+/g, ' ');
    for (const t of [
      'Dokument: umowa-próbna.docx', POLSKIE, 'Ten dokument ma śledzone zmiany', 'Bez decyzji: 9',
      'Decyzja: Pominięto. Powód: Strony uzgodniły inaczej',
    ]) expect(tekst).toContain(t);
    for (const { nazwa } of PUNKTY) expect(tekst).toContain(`${nazwa} Status:`);
    // Cofnięte wstawienie przy audycie nie zostaje w raporcie: jedno wstawienie to naruszenia.
    expect(tekst.split('Decyzja: Wstawiono zapis jako śledzoną zmianę')).toHaveLength(2);
    expect(tekst.split('Decyzja: Do przeglądu, dodano komentarz w dokumencie')).toHaveLength(2);
  });

  await test.step('O-9: administrator ustawia w panelu ISKT datę końca sprzed 15 dni', async () => {
    const iskt = await context.newPage();
    const admin = `e2e-qa4-${znak}@iskt.example`;
    const id = await zalozKonto(request, admin);
    kontaIskt.push(id);
    await sql`insert into redacta.konta (user_id, imie_nazwisko) values (${id}, 'Adam Przykładny')`;
    await sql`insert into redacta.role_iskt (user_id, rola) values (${id}, 'administrator')`;
    await iskt.goto('/iskt/');
    await iskt.getByLabel('E-mail').fill(admin);
    await iskt.getByLabel('Hasło').fill(HASLO);
    await iskt.getByRole('button', { name: 'Zaloguj się' }).click();
    await iskt.getByRole('button', { name: 'Pokaż kod QR' }).click();
    await iskt.getByLabel('Kod z aplikacji').fill(kodTotp(await iskt.locator('code').innerText()));
    await iskt.getByRole('button', { name: 'Potwierdź' }).click();
    await iskt.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: 'Klienci' }).click();
    await iskt.getByRole('link', { name: klient }).click();
    const licencja = iskt.getByRole('form', { name: 'Licencja' });
    await licencja.getByLabel('Ważna do').fill(zaDni(-15).toISOString().slice(0, 10));
    await licencja.getByRole('button', { name: 'Zapisz licencję' }).click();
    await expect(licencja.getByText('Zapisano.')).toBeVisible();
    await expect(iskt.locator('.naglowek .stan')).toHaveText('Wygasła');
    await iskt.close();
  });

  const koniec = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'long', timeZone: 'UTC' }).format(zaDni(-15));

  await test.step('O-9: w Wordzie działają braki i raport, a wzorów i decyzji nie ma', async () => {
    await word.goto('/panel/');
    await word.reload();
    await expect(naglowek(word, `Licencja wygasła ${koniec}`)).toBeVisible();
    await przycisk(word, 'Pokaż same braki').click();
    await sprawdzDokument(word);
    await otworzPunkt(word, AUDYT);
    await expect(word.getByText('Wzory zapisów wrócą po odnowieniu licencji.')).toBeVisible();
    await expect(word.getByRole('main')).not.toContainText(wzor('audyt'));
    for (const nazwa of ['Wstaw zapis', 'Dodaj komentarz', 'Pomiń']) await expect(przycisk(word, nazwa)).toHaveCount(0);
    await wrocDoWynikow(word);

    const tekst = (await raport(word)).join(' ');
    expect(tekst).toContain(WYGASLA);
    for (const nazwa of [AUDYT, NARUSZENIA]) expect(tekst).toContain(`${nazwa} Status: Brakuje zapisu`);
    expect(tekst).not.toContain('Decyzja:');
    for (const p of PUNKTY) if (p.wzor) expect(tekst).not.toContain(p.wzor);
  });

  await test.step('O-9: „Moje konto” pokazuje wygasłą licencję i sprawdzenie sprzed wygaśnięcia', async () => {
    await word.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: 'Moje konto' }).click();
    await expect(naglowek(word, 'Moje konto')).toBeVisible();
    await expect(word.getByRole('main').locator('dl > div')).toHaveText([
      `Organizacja${klient}`, 'JednostkaUrząd QA', 'StatusWygasła', `Ważna do${koniec}`, /^Sprawdzenia w \p{L}+1$/u,
    ]);
  });
});
