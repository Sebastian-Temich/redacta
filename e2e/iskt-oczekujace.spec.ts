/** Oczekujące i klienci indywidualni w panelu ISKT (W-23/K1, K2, K4, K5, K8) na prawdziwym API i lokalnej bazie. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, createHmac, randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import postgres from 'postgres';
import { otworzWybor, rodzaj, START, wybierzUmowe } from './atrapy/sprawdzenie.ts';
import { otworzWAtrapieWorda } from './atrapy/word.ts';
import { PANEL_ISKT, pilnujWygladu } from './pomoc/wyglad.ts';

// Test zakłada konta w lokalnej bazie, więc nie działa na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const AUTH = 'http://127.0.0.1:55621/auth/v1';
const SKRZYNKA = 'http://127.0.0.1:55624/api/v1';
const HASLO = 'przykladowe-haslo-1';
const TRESC = readFileSync(path.join(import.meta.dirname, '../packages/silnik/dane/lista-przykladowa.json'), 'utf8');

const sql = postgres({
  host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres', max: 1,
  onnotice: () => {},
});
const wydane: string[] = [];
const konta: string[] = [];
test.afterEach(async () => {
  const wynik = test.info();
  // API odpowiada na awarię samym identyfikatorem, a przyczynę zapisuje w logu funkcji, którego nie ma w raporcie.
  if (process.env.CI && wynik.status !== wynik.expectedStatus) {
    const { stdout, stderr } = spawnSync('docker', ['logs', '--tail', '60', 'supabase_edge_runtime_redacta'], { encoding: 'utf8' });
    console.log(`Log funkcji API:\n${stdout}\n${stderr}`);
  }
  // Baza jest wspólna dla wszystkich plików: nie zostaje w niej wydana lista, administrator ani oczekujący z testu.
  if (wydane.length) {
    await sql`update redacta.wersje_list set stan = 'wycofana'
              where lista_id = 'umowa_powierzenia' and stan = 'opublikowana' and numer in ${sql(wydane.splice(0))}`;
  }
  if (konta.length) await sql`delete from auth.users where id in ${sql(konta.splice(0))}`;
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
  const klucz = Buffer.from((bity.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const licznik = Buffer.alloc(8);
  licznik.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const skrot = createHmac('sha1', klucz).update(licznik).digest();
  const przesuniecie = skrot.at(-1)! & 15;
  return String((skrot.readUInt32BE(przesuniecie) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** Losowy NIP z poprawną cyfrą kontrolną: baza jest wspólna dla obu przeglądarek. */
function losowyNip(): string {
  for (;;) {
    const cyfry = Array.from({ length: 9 }, () => randomInt(1, 10));
    const kontrolna = [6, 5, 7, 2, 3, 4, 5, 6, 7].reduce((s, w, i) => s + w * cyfry[i]!, 0) % 11;
    if (kontrolna < 10) return [...cyfry, kontrolna].join('');
  }
}

async function zalozKonto(request: APIRequestContext, email: string, imie: string): Promise<string> {
  const klucz = kluczSystemowy();
  const o = await request.post(`${AUTH}/admin/users`, {
    headers: { apikey: klucz, authorization: `Bearer ${klucz}` },
    data: { email, password: HASLO, email_confirm: true },
  });
  expect(o.status()).toBe(200);
  const { id } = (await o.json()) as { id: string };
  konta.push(id);
  await sql`insert into redacta.konta (user_id, imie_nazwisko) values (${id}, ${imie})`;
  return id;
}

/** Potwierdzone konto z własną sesją w API i na stronach serwisu. */
async function osoba(request: APIRequestContext, imie: string) {
  const email = `oczekuje-${randomUUID()}@example.com`;
  const id = await zalozKonto(request, email, imie);
  const wejscie = await request.post('/api/sesja/zaloguj', { data: { email, haslo: HASLO } });
  expect(wejscie.status()).toBe(200);
  const sesja = (await wejscie.json()) as { token: string; token_odnowienia: string };
  const wyslij = async (sciezka: string, data: object) =>
    expect((await request.post(sciezka, { headers: { authorization: `Bearer ${sesja.token}` }, data })).status(), sciezka).toBe(200);
  return {
    id, email, imie, sesja,
    popros: (organizacja: string) => wyslij('/api/dostep/prosba', { organizacja, rodzaj: 'samorzad', nip: null }),
    wlaczDemo: () => wyslij('/api/dostep/demo', { zgody: ['praca_zawodowa', 'regulamin_demo', 'dokumenty_fikcyjne'] }),
  };
}
type Osoba = Awaited<ReturnType<typeof osoba>>;

/** Strona „Twoje konto” tej osoby w osobnym oknie przeglądarki. */
async function kontoOsoby(browser: Browser, baseURL: string, o: Osoba, sprawdz: (strona: Page) => Promise<void>) {
  const kontekst = await browser.newContext({ ignoreHTTPSErrors: true, baseURL });
  const strona = await kontekst.newPage();
  await strona.goto('/logowanie');
  await strona.evaluate(
    ({ token, token_odnowienia }) => sessionStorage.setItem('redacta.sesja', JSON.stringify({ token, token_odnowienia })),
    o.sesja,
  );
  await strona.goto('/konto');
  await sprawdz(strona);
  await kontekst.close();
}

const naglowek = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });

/** #78: przy 1440 i 390 px odstęp okna od lewej i prawej krawędzi jest równy (do 2 px), a okno mieści się na ekranie. */
async function oknoNaSrodku(page: Page, nazwa: string) {
  const rozmiar = page.viewportSize()!;
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 800 });
    const bledy = () =>
      page.getByRole('dialog').evaluate((okno, oczekiwana) => {
        if (innerWidth !== oczekiwana) return [`ekran ma jeszcze ${innerWidth} px`];
        const { left, right, top, bottom } = okno.getBoundingClientRect();
        const { clientWidth, clientHeight } = document.documentElement;
        const opis = `lewa ${left}, prawa ${clientWidth - right}, góra ${top}, dół ${clientHeight - bottom}`;
        return [
          ...(Math.abs(left - (clientWidth - right)) > 2 ? [`nierówne odstępy: ${opis}`] : []),
          ...(Math.min(left, clientWidth - right, top, clientHeight - bottom) < 0 ? [`poza ekranem: ${opis}`] : []),
        ];
      }, width);
    await expect.configure({ soft: true }).poll(bledy, { message: `${nazwa}, ${width} px`, timeout: 2_000 }).toEqual([]);
  }
  await page.setViewportSize(rozmiar);
}

test('W-23: administrator przypisuje i odrzuca oczekujących', async ({ page, request, browser, baseURL }) => {
  test.setTimeout(180_000);
  // Pierwsze wywołanie funkcji pobiera jej zależności.
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
  const znak = randomUUID().slice(0, 8);
  const numer = `${randomInt(1000, 10_000)}.${randomInt(0, 10_000)}`;
  await sql`insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
            values ('umowa_powierzenia', ${numer}, 'opublikowana', ${TRESC}::text::jsonb, now())`;
  wydane.push(numer);
  const admin = `e2e-oczekujace-${znak}@iskt.example`;
  const idAdmina = await zalozKonto(request, admin, 'Adam Przykładny');
  await sql`insert into redacta.role_iskt (user_id, rola) values (${idAdmina}, 'administrator')`;

  const sprawdz = pilnujWygladu(page, { ...PANEL_ISKT, szerokosci: [375] });
  const menu = page.getByRole('navigation', { name: 'Główna' });
  const pozycja = menu.getByRole('link', { name: /^Oczekujące/ });
  const okno = page.getByRole('dialog');
  const wiersz = (o: Osoba) => page.getByRole('row').filter({ hasText: o.email });
  const czynnosc = (nazwa: string, o: Osoba) => page.getByRole('button', { name: `${nazwa}: ${o.imie}`, exact: true });
  const organizacja = `Gmina Wzorcowa ${znak}`;

  // W bazie mogą czekać osoby z innych testów, więc liczba w menu jest liczona od ich liczby.
  let ile = 0;
  const licznik = async (n: number) => {
    if (ile + n > 0) await expect(pozycja).toHaveAccessibleName(new RegExp(`^Oczekujące, ${ile + n} os`));
    else await expect(pozycja).toHaveAccessibleName('Oczekujące');
  };
  let anna!: Osoba;
  let celina!: Osoba;
  let maria!: Osoba;

  await test.step('K1: menu pokazuje liczbę oczekujących, a lista ich dane i czas', async () => {
    await page.goto('/iskt/');
    await page.getByLabel('E-mail').fill(admin);
    await page.getByLabel('Hasło').fill(HASLO);
    await page.getByRole('button', { name: 'Zaloguj się' }).click();
    await page.getByRole('button', { name: 'Pokaż kod QR' }).click();
    const odczyt = page.waitForResponse((o) => o.url().endsWith('/api/admin/oczekujace') && o.status() === 200);
    await page.getByLabel('Kod z aplikacji').fill(kodTotp(await page.locator('code').innerText()));
    await page.getByRole('button', { name: 'Potwierdź' }).click();
    ile = ((await (await odczyt).json()) as unknown[]).length;

    anna = await osoba(request, `Anna Wzorcowa ${znak}`);
    await anna.popros(organizacja);
    await sql`update redacta.prosby_o_dostep set zlozono = now() - interval '3 days' where user_id = ${anna.id}`;
    celina = await osoba(request, `Celina Próbna ${znak}`);
    await page.reload();
    await licznik(2);
    await pozycja.click();
    await expect(naglowek(page, 'Oczekujące')).toBeVisible();
    await expect(page).toHaveURL('/iskt/oczekujace');
    await expect(wiersz(anna)).toContainText(anna.imie);
    await expect(wiersz(anna)).toContainText(organizacja);
    await expect(wiersz(anna)).toContainText('Samorząd');
    await expect(wiersz(anna)).toContainText('3 dni');
    await expect(wiersz(celina)).toContainText('Bez wyboru');
    await expect(wiersz(celina)).toContainText('od dzisiaj');
    await expect(czynnosc('Odrzuć', celina)).toHaveCount(0);
    await sprawdz('/oczekujace');
  });

  await test.step('okno zatrzymuje fokus, Escape je zamyka, a fokus wraca na przycisk', async () => {
    await czynnosc('Przypisz do organizacji', anna).focus();
    await page.keyboard.press('Enter');
    await expect(okno.getByLabel('Organizacja', { exact: true })).toBeVisible();
    await sprawdz('okno przypisania');
    await page.keyboard.press('Escape');
    await expect(okno).toHaveCount(0);
    await expect(czynnosc('Przypisz do organizacji', anna)).toBeFocused();
  });

  await test.step('#78: okna „Przypisz do organizacji” i „Odrzuć” są na środku ekranu przy 1440 i 390 px', async () => {
    for (const nazwa of ['Przypisz do organizacji', 'Odrzuć']) {
      await czynnosc(nazwa, anna).click();
      await expect(okno).toBeVisible();
      await oknoNaSrodku(page, nazwa);
      await okno.getByRole('button', { name: 'Anuluj' }).click();
      await expect(okno).toHaveCount(0);
    }
  });

  const wiadomosci = async (o: Osoba) => {
    const w = await request.get(`${SKRZYNKA}/search`, { params: { query: `to:${o.email}` } });
    return ((await w.json()) as { messages: { Subject: string }[] }).messages.map((m) => m.Subject);
  };

  await test.step('K2: nowa organizacja z demo na 14 dni; ponowienie wysyła samą wiadomość', async () => {
    // Poczta w testach działa, więc jej awarię podstawia odpowiedź. Samo przypisanie wykonuje prawdziwe API.
    await page.route('**/przypisz', async (trasa) => {
      const o = await trasa.fetch();
      await trasa.fulfill({ response: o, json: { ...((await o.json()) as object), wyslano: false } });
    });
    await czynnosc('Przypisz do organizacji', anna).click();
    await okno.getByLabel('Organizacja', { exact: true }).selectOption({ label: 'Nowa organizacja' });
    await expect(okno.getByLabel('Nazwa organizacji')).toHaveValue(organizacja);
    await expect(okno.getByLabel('Typ', { exact: true })).toHaveValue('samorzad');
    await okno.getByLabel('NIP', { exact: true }).fill(losowyNip());
    await okno.getByLabel('Pierwsza jednostka').fill('Urząd Gminy');
    await sprawdz('okno z nową organizacją');
    await okno.getByRole('button', { name: 'Przypisz do organizacji' }).click();
    const bezWiadomosci = page.getByRole('status').filter({ hasText: 'Osoba ma dostęp, ale wiadomość nie została wysłana.' });
    await expect(bezWiadomosci).toBeVisible();
    await expect(okno).toHaveCount(0);
    await expect(bezWiadomosci).toBeFocused();
    await expect(wiersz(anna)).toHaveCount(0);
    await licznik(1);
    await sprawdz('dostęp bez wiadomości');
    await page.unroute('**/przypisz');

    const stan = async () => [
      ...(await sql`select l.rodzaj, l.wersja, l.wazna_do - l.wazna_od as dni, l.listy, j.nazwa as jednostka, j.stanowiska, s.rola, s.stan,
                      (select count(*)::int from redacta.dziennik d where d.organizacja_id = o.id) as wpisy,
                      (select count(*)::int from redacta.dziennik d
                       where d.obiekt_id = s.id and d.zdarzenie = 'oczekujace.przypisanie') as przypisania
                    from redacta.osoby s join redacta.organizacje o on o.id = s.organizacja_id
                    join redacta.licencje l on l.organizacja_id = o.id join redacta.jednostki j on j.id = s.jednostka_id
                    where s.user_id = ${anna.id}`),
    ];
    const przed = await stan();
    expect(przed).toEqual([
      expect.objectContaining({ rodzaj: 'pokazowa', dni: 14, jednostka: 'Urząd Gminy', stanowiska: 3, stan: 'aktywna', przypisania: 1 }),
    ]);
    await expect.poll(() => wiadomosci(anna)).toEqual(['Masz dostęp do Redacty']);
    await czynnosc('Wyślij ponownie', anna).click();
    await expect(page.getByText('Wiadomość jest wysłana.')).toBeVisible();
    await expect.poll(() => wiadomosci(anna)).toEqual(['Masz dostęp do Redacty', 'Masz dostęp do Redacty']);
    expect(await stan()).toEqual(przed);
  });

  await test.step('K2: osoba od razu pracuje w Wordzie', async () => {
    const urzadzenie = randomUUID();
    await sql`insert into redacta.urzadzenia (user_id, znacznik_skrot, potwierdzono)
              values (${anna.id}, ${createHash('sha256').update(urzadzenie).digest('hex')}, now())`;
    const komputer = await browser.newContext({ ignoreHTTPSErrors: true, baseURL: baseURL! });
    const word = await komputer.newPage();
    await otworzWAtrapieWorda(word);
    await word.addInitScript((z) => localStorage.setItem('partycja-redacta-urzadzenie', JSON.stringify(z)), urzadzenie);
    await word.goto('/panel/');
    await word.getByLabel('E-mail służbowy').fill(anna.email);
    await word.getByLabel('Hasło', { exact: true }).fill(HASLO);
    await word.getByRole('main').getByRole('button', { name: 'Zaloguj się' }).click();
    await expect(naglowek(word, START)).toBeVisible();
    await expect(word.getByRole('main')).toContainText(organizacja);
    await otworzWybor(word);
    await wybierzUmowe(word);
    await expect(rodzaj(word).locator('option:checked')).toHaveText('Umowa powierzenia');
    await komputer.close();
  });

  const odrzuc = async (o: Osoba) => {
    await czynnosc('Odrzuć', o).click();
    await expect(okno).toContainText('Konto i demo zostają');
    await okno.getByRole('button', { name: 'Odrzuć', exact: true }).click();
    await expect(page.getByText('Prośba jest odrzucona.')).toBeVisible();
    await expect(wiersz(o)).toHaveCount(0);
  };

  await test.step('K4: odrzucona osoba znika z listy, widzi odmowę i może wybrać demo albo poprosić ponownie', async () => {
    await celina.popros('Firma Nieznana');
    await page.reload();
    await expect(wiersz(celina)).toContainText('Firma Nieznana');
    await licznik(1);
    await odrzuc(celina);
    await licznik(0);
    await kontoOsoby(browser, baseURL!, celina, async (strona) => {
      await expect(strona.getByText('Nie potwierdziliśmy dostępu przez organizację.')).toBeVisible();
      const odnosnik = (name: string) => strona.getByRole('main').getByRole('link', { name, exact: true });
      await expect(odnosnik('Wypróbuj tryb demo')).toHaveAttribute('href', '/dostep/demo');
      await odnosnik('Poproś o dostęp').click();
      await expect(strona).toHaveURL('/dostep/organizacja');
    });
  });

  await test.step('K8: osoba z demo zostaje na liście, a po odrzuceniu zachowuje demo', async () => {
    maria = await osoba(request, `Maria Przykładna ${znak}`);
    await maria.popros(organizacja);
    await maria.wlaczDemo();
    await page.reload();
    await expect(wiersz(maria)).toContainText('Ma demo');
    await licznik(1);
    await odrzuc(maria);
    await licznik(0);
    await kontoOsoby(browser, baseURL!, maria, (strona) => expect(strona.locator('#dostep')).toHaveText('Tryb demo'));
  });

  await test.step('K5: „Osoba indywidualna” zostawia same osoby z postępem demo, także po „Wstecz” i „Dalej”', async () => {
    await menu.getByRole('link', { name: 'Klienci' }).click();
    const typ = page.getByLabel('Typ klienta');
    await typ.selectOption({ label: 'Osoba indywidualna' });
    await expect(page).toHaveURL((url) => url.searchParams.get('typ') === 'osoba');
    const komorki = (nr: number) => page.locator(`tbody tr > :nth-child(${nr})`);
    expect(new Set(await komorki(2).allTextContents())).toEqual(new Set(['Osoba indywidualna']));
    expect(new Set(await komorki(3).allTextContents())).toEqual(new Set(['1 stanowisko']));
    for (const postep of await komorki(4).allTextContents()) expect(postep).toMatch(/^\d z 5 sprawdzeń$/);
    const klientka = page.getByRole('row').filter({ hasText: maria.imie });
    await expect(klientka).toContainText('0 z 5 sprawdzeń');
    await sprawdz('/klienci?typ=osoba');

    const gmina = page.getByRole('link', { name: organizacja, exact: true });
    await menu.getByRole('link', { name: 'Klienci' }).click();
    await expect(gmina).toBeVisible();
    await page.goBack();
    await expect(typ).toHaveValue('osoba');
    await expect(gmina).toHaveCount(0);
    await page.goForward();
    await expect(typ).toHaveValue('');
    await expect(gmina).toBeVisible();

    await page.getByRole('link', { name: maria.imie }).click();
    await expect(naglowek(page, maria.imie)).toBeVisible();
    await expect(page.getByRole('main')).toContainText(maria.email);
    await expect(page.getByRole('form')).toHaveCount(0);
    await sprawdz('klient indywidualny');
  });

  await test.step('#78: dane osoby przy 1440 px mają wartość obok nazwy w jednej kolumnie, a przy 390 px pod nazwą', async () => {
    const rozmiar = page.viewportSize()!;
    const dane = page.getByRole('region', { name: 'Dane klienta' });
    await expect(dane.getByRole('term')).toHaveText(['E-mail', 'Typ', 'Licencja', 'Wykorzystane demo']);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 800 });
      const bledy = () =>
        dane.evaluate((sekcja, oczekiwana) => {
          if (innerWidth !== oczekiwana) return [`ekran ma jeszcze ${innerWidth} px`];
          const nazwy = [...sekcja.querySelectorAll('dt')];
          const wartosci = [...sekcja.querySelectorAll('dd')].map((e) => e.getBoundingClientRect());
          const wynik = nazwy.flatMap((e, i) => {
            const n = e.getBoundingClientRect();
            const w = wartosci[i]!;
            const dobrze = oczekiwana === 1440
              ? Math.abs(n.top - w.top) <= 2 && w.left >= n.right
              : w.top >= n.bottom && Math.abs(n.left - w.left) <= 2;
            return dobrze ? [] : [`${e.textContent}: nazwa (${n.left}, ${n.top}), wartość (${w.left}, ${w.top})`];
          });
          if (new Set(wartosci.map((w) => Math.round(w.left))).size !== 1) wynik.push('wartości w różnych kolumnach');
          const { clientWidth, scrollWidth } = document.documentElement;
          if (scrollWidth > clientWidth) wynik.push(`strona ma ${scrollWidth} px`);
          return wynik;
        }, width);
      await expect.configure({ soft: true }).poll(bledy, { message: `dane klienta, ${width} px`, timeout: 2_000 }).toEqual([]);
    }
    await page.setViewportSize(rozmiar);
  });

  await test.step('K8: po przypisaniu do istniejącej organizacji osoba z demo ma jej dostęp', async () => {
    await maria.popros(organizacja);
    await pozycja.click();
    await expect(wiersz(maria)).toContainText('Ma demo');
    await czynnosc('Przypisz do organizacji', maria).click();
    await okno.getByLabel('Organizacja', { exact: true }).selectOption({ label: organizacja });
    await okno.getByLabel('Jednostka', { exact: true }).selectOption({ label: 'Urząd Gminy (wolne stanowiska: 2)' });
    await okno.getByRole('button', { name: 'Przypisz do organizacji' }).click();
    await expect(page.getByText(/^Osoba ma dostęp\. Organizacja ma demo do \d{2}\.\d{2}\.\d{4}\.$/)).toBeVisible();
    await expect(wiersz(maria)).toHaveCount(0);
    await licznik(0);
    await expect.poll(() => wiadomosci(maria)).toEqual(['Masz dostęp do Redacty']);
    await kontoOsoby(browser, baseURL!, maria, (strona) => expect(strona.getByRole('main')).toContainText(organizacja));
  });
});
