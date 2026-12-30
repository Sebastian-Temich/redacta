import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, createHmac, randomInt, randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import postgres from 'postgres';
import { zwolnijPrzeglad } from './atrapy/sprawdzenie.ts';

// Test zakłada konto w lokalnej bazie, więc nie działa na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const AUTH = 'http://127.0.0.1:55621/auth/v1';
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
  for (const width of [375, 390]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
}

async function zalozKonto(request: APIRequestContext, email: string): Promise<string> {
  const klucz = kluczSystemowy();
  const konto = await request.post(`${AUTH}/admin/users`, {
    headers: { apikey: klucz, authorization: `Bearer ${klucz}` },
    data: { email, password: HASLO, email_confirm: true },
  });
  expect(konto.status()).toBe(200);
  return ((await konto.json()) as { id: string }).id;
}

/** Konto ISKT z podanymi rolami, zalogowane z drugim składnikiem. */
async function zalogujIskt(page: Page, request: APIRequestContext, email: string, role: string[]) {
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
  const id = await zalozKonto(request, email);
  await sql`insert into redacta.konta (user_id, imie_nazwisko) values (${id}, 'Ewa Ekspercka')`;
  for (const rola of role) await sql`insert into redacta.role_iskt (user_id, rola) values (${id}, ${rola})`;
  await page.goto('/iskt/');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Hasło').fill(HASLO);
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await page.getByRole('button', { name: 'Pokaż kod QR' }).click();
  await page.getByLabel('Kod z aplikacji').fill(kodTotp(await page.locator('code').innerText()));
  await page.getByRole('button', { name: 'Potwierdź' }).click();
}

/** API z sesją otwartej strony: odmowę sprawdzamy także poza przyciskami panelu. */
async function wywolajApi(page: Page, request: APIRequestContext, method: 'PUT' | 'POST', adres: string, data: object) {
  const token = await page.evaluate(
    () => (JSON.parse(sessionStorage.getItem('redacta.iskt.sesja')!) as { token: string }).token,
  );
  const o = await request.fetch(adres, { method, headers: { authorization: `Bearer ${token}` }, data });
  return { status: o.status(), tresc: (await o.json()) as unknown };
}

/** Losowy NIP z poprawną cyfrą kontrolną. */
function losowyNip(): string {
  for (;;) {
    const cyfry = Array.from({ length: 9 }, () => randomInt(1, 10));
    const kontrolna = [6, 5, 7, 2, 3, 4, 5, 6, 7].reduce((s, w, i) => s + w * cyfry[i]!, 0) % 11;
    if (kontrolna < 10) return [...cyfry, kontrolna].join('');
  }
}

test('ekspert prowadzi listę od przepisu do publikacji', async ({ page, request }) => {
  test.setTimeout(180_000);
  const znak = randomUUID().slice(0, 8);
  const regulacja = `Ustawa przykładowa ${znak}`;
  const lista = `Lista przykładowa ${znak}`;
  const dokument = `Umowa przykładowa ${znak}`;
  const naglowek = (name: string) => page.getByRole('heading', { level: 1, name, exact: true });
  const menu = page.getByRole('navigation', { name: 'Główna' });
  const publikuj = page.getByRole('button', { name: 'Zatwierdź i opublikuj' });

  await test.step('logowanie z kodem pokazuje w menu strony redakcji', async () => {
    await zalogujIskt(page, request, `e2e-listy-${znak}@iskt.example`, ['ekspert', 'zatwierdzajacy']);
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
  const wywolaj = (metoda: 'PUT' | 'POST', sciezka: string, data: object) =>
    wywolajApi(page, request, metoda, `${api}${sciezka}`, data);

  await test.step('nowa lista i punkt; W-06/K1: bez testów publikacja jest zablokowana także w API', async () => {
    await menu.getByRole('link', { name: 'Listy' }).click();
    await page.getByRole('button', { name: 'Dodaj listę' }).click();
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

/**
 * Baza jest wspólna dla wszystkich plików, a przegląd może być w niej jeden. Po teście wersje są więc wycofywane, a miejsce
 * po przeglądzie wolne, tak samo jak po testach panelu Worda. Przegląd ma nazwę, żeby sprzątanie objęło go także wtedy,
 * gdy test padnie zaraz po jego założeniu.
 */
const wydane: string[] = [];
let nazwaPrzegladu = '';
test.afterEach(async () => {
  if (!nazwaPrzegladu) return;
  const zalozone = await sql<{ id: string }[]>`select id from redacta.listy where nazwa = ${nazwaPrzegladu} or id = any (${wydane.splice(0)})`;
  nazwaPrzegladu = '';
  for (const { id } of zalozone) await zwolnijPrzeglad(sql, id);
});

test('W-19: ekspert prowadzi przegląd ogólny i uczy Redactę rozpoznawać dokument', async ({ page, request }) => {
  test.setTimeout(180_000);
  const znak = randomUUID().slice(0, 8);
  const regulacja = `Regulamin ligi ${znak}`;
  const przeglad = `Przegląd klubu ${znak}`;
  const lista = `Umowa klubowa ${znak}`;
  const dokumentPrzegladu = `Karta drużyny ${znak}`;
  const dokumentListy = `Umowa z klubem ${znak}`;
  const naglowek = (name: string) => page.getByRole('heading', { level: 1, name, exact: true });
  const menu = page.getByRole('navigation', { name: 'Główna' });
  const publikuj = page.getByRole('button', { name: 'Zatwierdź i opublikuj' });
  const pole = (etykieta: string) => page.getByLabel(etykieta, { exact: true });
  const idZAdresu = () => new URL(page.url()).pathname.split('/')[3]!;
  const naStrone = (pozycja: string) => menu.getByRole('link', { name: pozycja, exact: true }).click();

  const nowaLista = async (nazwa: string, rodzaj: string) => {
    await naStrone('Listy');
    await page.getByRole('button', { name: 'Dodaj listę' }).click();
    await pole('Nazwa listy').fill(nazwa);
    await pole('Rodzaj listy').selectOption({ label: rodzaj });
    await page.getByRole('button', { name: 'Dodaj listę' }).click();
  };
  const nowyPunkt = async (nazwa: string, frazy: string, waga: string, rodzaj?: [string, string]) => {
    await page.getByRole('button', { name: 'Dodaj punkt' }).click();
    await pole('Nazwa punktu').fill(nazwa);
    if (rodzaj) {
      await pole('Rodzaj punktu').selectOption({ label: rodzaj[0] });
      await pole('Kiedy pokazywać').selectOption({ label: rodzaj[1] });
    }
    await pole('Pytanie kontrolne').fill(`Czy dokument ma punkt ${nazwa}?`);
    await pole('Dodaj przepis').selectOption({ label: `par. 1, ${regulacja} (od 25.05.2018)` });
    await pole('Waga').selectOption({ label: waga });
    await pole('Czego szukać w Wordzie').fill(frazy);
    await pole('Kiedy punkt jest spełniony').fill('Dokument ma przykładowy zapis.');
  };
  const zapiszSzkic = async (powod: string) => {
    await pole('Powód zmiany').fill(powod);
    await page.getByRole('button', { name: 'Zapisz szkic' }).click();
  };
  const zapisany = () => expect(page.getByText('Szkic jest zapisany.')).toBeVisible();
  const otworzWersje = async (nazwa: string) => {
    await naStrone('Listy');
    await page.getByRole('link', { name: `${nazwa}, wersja 1.0`, exact: true }).click();
    await expect(naglowek(`${nazwa}, szkic wersji 1.0`)).toBeVisible();
  };
  const nowyDokument = async (nazwa: string, dlaListy: string, tekst: string, wyniki: Record<string, string>) => {
    await naStrone('Dokumenty testowe');
    await page.getByRole('button', { name: 'Dodaj dokument' }).click();
    await pole('Lista').selectOption({ label: dlaListy });
    await pole('Nazwa dokumentu').fill(nazwa);
    await pole('Tekst dokumentu').fill(tekst);
    for (const [punkt, wynik] of Object.entries(wyniki)) await pole(punkt).selectOption({ label: wynik });
    await pole('Dokument jest fikcyjny i nie ma prawdziwych danych').check();
    await bezBledowDostepnosci(page);
    await miesciSieNaTelefonie(page);
    await page.getByRole('button', { name: 'Zapisz dokument' }).click();
    await expect(page.getByText('Zapisano.')).toBeVisible();
  };
  const zmienDokument = async (nazwa: string, etykieta: string, wartosc: string, punkt: string) => {
    await naStrone('Dokumenty testowe');
    await page.getByRole('button', { name: `Zmień: ${nazwa}` }).click();
    // Zapis czeka na punkty listy, które formularz pobiera osobno.
    await expect(pole(punkt)).toBeVisible();
    await pole(etykieta).selectOption({ label: wartosc });
    await page.getByRole('button', { name: 'Zapisz dokument' }).click();
    await expect(page.getByText('Zapisano.')).toBeVisible();
  };
  const uruchomTesty = async () => {
    const przycisk = page.getByRole('button', { name: 'Uruchom testy' });
    await przycisk.click();
    // W trakcie testów zamiast niego jest „Przerwij”, więc wraca dopiero z nowym wynikiem.
    await expect(przycisk).toBeVisible();
  };
  const opublikuj = async () => {
    await expect(page.getByText('Testy przeszły. Możesz przekazać wersję do zatwierdzenia.')).toBeVisible();
    await pole('Uzasadnienie zatwierdzenia własnego szkicu').fill('Jedna osoba w zespole');
    await publikuj.click();
    await expect(page.getByText('Opublikowano wersję 1.0.')).toBeVisible();
  };

  const [{ ile } = { ile: -1 }] = await sql<{ ile: number }[]>`
    select count(*)::integer as ile from redacta.listy where rodzaj = 'ogolna'`;
  expect(ile, 'test potrzebuje bazy bez przeglądu ogólnego').toBe(0);
  nazwaPrzegladu = przeglad;
  const [r] = await sql<{ id: string }[]>`
    insert into redacta.regulacje (nazwa, numer, zrodlo) values (${regulacja}, 'nr 1', 'https://prawo.example/1') returning id`;
  await sql`insert into redacta.przepisy (regulacja_id, oznaczenie, tresc, od) values (${r!.id}, 'par. 1', 'Przykładowa treść.', '2018-05-25')`;
  await zalogujIskt(page, request, `e2e-przeglad-${znak}@iskt.example`, ['ekspert', 'zatwierdzajacy', 'administrator']);

  let idPrzegladu = '';
  await test.step('przegląd ogólny powstaje z menu Listy; W-19/K1: punkty, sygnały i ich komunikaty', async () => {
    await nowaLista(przeglad, 'Przegląd ogólny');
    await expect(naglowek(`${przeglad}, szkic wersji 1.0`)).toBeVisible();
    idPrzegladu = idZAdresu();

    await nowyPunkt('Opiekun księgi', 'opiekunem księgi jest', 'Istotny', ['Informacja', 'Przy przetwarzaniu danych']);
    await expect(pole('Waga').getByRole('option', { name: 'Krytyczny' })).toHaveCount(0);
    await nowyPunkt('Numer koszulki', 'numer koszulki', 'Zalecany', ['Zwróć uwagę', 'Przy danych osobowych']);
    for (const [sygnal, fraza] of [
      ['Przy danych osobowych', 'imię zawodnika'],
      ['Przy przetwarzaniu danych', 'spis drużyny'],
      ['Przy AI', 'robot sędziujący'],
    ] as const) {
      await page.getByRole('group', { name: sygnal }).getByLabel('Frazy sygnału').fill(fraza);
    }
    const minimum = page.getByRole('group', { name: 'Przy AI' }).getByLabel('Ile fraz włącza sygnał');
    await minimum.fill('2');
    await zapiszSzkic('Pierwsza treść');
    await expect(page.getByText('Podaj liczbę od 1 do liczby fraz.')).toBeVisible();
    await expect(minimum).toBeFocused();
    await bezBledowDostepnosci(page);
    await miesciSieNaTelefonie(page);
    await minimum.fill('1');
    await zapiszSzkic('Pierwsza treść');
    await zapisany();
  });

  await test.step('przegląd jest pierwszy na stronie Listy, a drugiego nie można dodać', async () => {
    await naStrone('Listy');
    await expect(page.getByRole('rowheader').first()).toHaveText(`${przeglad} w każdym dokumencie`);
    await nowaLista(`Drugi przegląd ${znak}`, 'Przegląd ogólny');
    await expect(page.getByText('Przegląd ogólny już istnieje. Utwórz jego nową wersję.')).toBeVisible();
    await expect(pole('Rodzaj listy')).toBeFocused();
    await bezBledowDostepnosci(page);
    await miesciSieNaTelefonie(page);
  });

  await test.step('W-19/K11: zły wynik „Ukryty” pokazuje różnicę i blokuje publikację do poprawy', async () => {
    await nowyDokument(dokumentPrzegladu, przeglad, 'Klub prowadzi spis drużyny.\nZapisujemy imię zawodnika i numer koszulki.', {
      'Opiekun księgi': 'Ukryty', 'Numer koszulki': 'Pokazany',
    });
    await otworzWersje(przeglad);
    await uruchomTesty();
    await expect(page.getByText('1 wynik różni się od oczekiwanych. Popraw szkic albo oczekiwany wynik.')).toBeVisible();
    const roznica = page.getByRole('region', { name: 'Różnice w wynikach testów' }).getByRole('row').filter({ hasText: dokumentPrzegladu });
    await expect(roznica.getByRole('cell')).toHaveText([
      'Opiekun księgi, istotny', 'Ukryty', 'Pokazany', 'brak punktu', 'Inny niż oczekiwany',
    ]);
    await expect(publikuj).toBeDisabled();
    await bezBledowDostepnosci(page);

    // Oczekiwane wyniki punktów baza porównuje na bieżąco, więc sama ich poprawa nie unieważnia testów.
    await zmienDokument(dokumentPrzegladu, 'Opiekun księgi', 'Pokazany', 'Opiekun księgi');
    await otworzWersje(przeglad);
    await expect(publikuj).toBeEnabled();
    await uruchomTesty();
    await opublikuj();
  });

  let idListy = '';
  await test.step('W-19/K3: frazy i zastąpione punkty listy szczegółowej, a zniknięty punkt ma komunikat', async () => {
    await nowaLista(lista, 'Lista szczegółowa');
    await expect(naglowek(`${lista}, szkic wersji 1.0`)).toBeVisible();
    idListy = idZAdresu();
    wydane.push(idListy);
    await expect(page.getByText('Bez tych fraz użytkownik musi wybrać listę ręcznie.')).toBeVisible();
    await nowyPunkt('Składka', 'składka członkowska', 'Krytyczny');
    await pole('Frazy z tytułu').fill('umowa klubowa');
    await pole('Frazy z treści').fill('składka członkowska\nboisko klubu\nszatni*');
    await pole('Zastąpione punkty przeglądu').selectOption({ label: 'Opiekun księgi' });
    await pole('Zastąpione punkty przeglądu').selectOption({ label: 'Numer koszulki' });

    // W tym czasie ktoś usuwa punkt z następnego szkicu przeglądu.
    expect(await wywolajApi(page, request, 'POST', `/api/redakcja/listy/${idPrzegladu}/szkic`, {})).toMatchObject({ status: 201 });
    const [szkic] = await sql<{ rewizja: number; tresc: { punkty: { nazwa: string }[] } }[]>`
      select rewizja, tresc from redacta.wersje_list where lista_id = ${idPrzegladu} and stan = 'szkic'`;
    const { rewizja, tresc } = szkic!;
    expect(await wywolajApi(page, request, 'PUT', `/api/redakcja/listy/${idPrzegladu}/wersje/1.1`, {
      rewizja, powod: 'Punkt niepotrzebny', tresc: { ...tresc, punkty: tresc.punkty.filter((p) => p.nazwa !== 'Numer koszulki') },
    })).toMatchObject({ status: 200 });

    await zapiszSzkic('Rozpoznawanie dokumentu');
    await expect(page.getByText('W przeglądzie ogólnym nie ma już tego punktu. Wybierz inny.')).toBeVisible();
    await expect(pole('Zastąpione punkty przeglądu')).toBeFocused();
    await bezBledowDostepnosci(page);
    await miesciSieNaTelefonie(page);
    await page.getByRole('button', { name: 'Usuń punkt przeglądu: Punkt usunięty z przeglądu' }).click();
    await zapiszSzkic('Rozpoznawanie dokumentu');
    await zapisany();
  });

  await test.step('W-19/K10: dokument bez oczekiwanego rodzaju blokuje publikację, także w API', async () => {
    await nowyDokument(dokumentListy, lista, 'Umowa klubowa\nSkładka członkowska wynosi 10 zł.', { Składka: 'Zapis jest' });
    await otworzWersje(lista);
    await uruchomTesty();
    const brak = 'Uzupełnij oczekiwany rodzaj w 1 dokumencie testowym.';
    await expect(page.getByRole('status').filter({ hasText: brak })).toBeVisible();
    await expect(publikuj).toBeDisabled();
    await expect(publikuj).toHaveAccessibleDescription(brak);
    const [w] = await sql<{ rewizja: number }[]>`
      select rewizja from redacta.wersje_list where lista_id = ${idListy} and numer = '1.0'`;
    expect(await wywolajApi(page, request, 'POST', `/api/redakcja/listy/${idListy}/wersje/1.0/publikacja`, {
      rewizja: w!.rewizja, od: null, uzasadnienie: 'Próba bez rodzaju',
    })).toEqual({ status: 409, tresc: { kod: 'brak_testow' } });
  });

  await test.step('W-19/K4: zły rodzaj nie przechodzi, a tabela mówi słowem, co rozpoznano; po poprawie publikacja', async () => {
    const wiersz = page.getByRole('region', { name: 'Dokumenty testowe tej listy' }).getByRole('row').filter({ hasText: dokumentListy });
    await zmienDokument(dokumentListy, 'Oczekiwany rodzaj dokumentu', 'Nierozpoznany', 'Składka');
    await otworzWersje(lista);
    await uruchomTesty();
    await expect(page.getByText('1 dokument ma inny rodzaj niż oczekiwany. Popraw frazy z tytułu albo z treści.')).toBeVisible();
    await expect(wiersz.getByRole('cell')).toHaveText(['Rozpoznany na pewno', 'Nierozpoznany', 'Inny rodzaj niż oczekiwany']);
    await expect(publikuj).toBeDisabled();
    await bezBledowDostepnosci(page);
    await miesciSieNaTelefonie(page);

    await zmienDokument(dokumentListy, 'Oczekiwany rodzaj dokumentu', 'Rozpoznany na pewno', 'Składka');
    await otworzWersje(lista);
    // W-19/R5: zmiana oczekiwanego rodzaju unieważnia wynik, także gdy nowy rodzaj się zgadza.
    await expect(page.getByText('Sprawdzone dokumenty: 0 z 1.')).toBeVisible();
    await expect(publikuj).toBeDisabled();
    await uruchomTesty();
    await expect(wiersz.getByRole('cell')).toHaveText(['Rozpoznany na pewno', 'Rozpoznany na pewno', 'Zgodny']);
    await opublikuj();
  });

  await test.step('porównanie wersji pokazuje zmianę fraz', async () => {
    await naStrone('Listy');
    await page.getByRole('button', { name: `Utwórz szkic: ${lista}` }).click();
    await expect(naglowek(`${lista}, szkic wersji 1.1`)).toBeVisible();
    await pole('Frazy z tytułu').fill('umowa klubowa\nstatut klubu');
    await zapiszSzkic('Druga fraza z tytułu');
    await zapisany();
    const zmiany = page.locator('details').filter({ hasText: 'Zmiany od wersji 1.0' });
    await zmiany.locator('summary').click();
    await expect(zmiany.getByRole('definition')).toHaveText(['Było: umowa klubowa', 'Jest: umowa klubowa, statut klubu']);
    await bezBledowDostepnosci(page);
    await miesciSieNaTelefonie(page);
  });

  await test.step('Word dostaje przegląd, frazy i zastąpione punkty, a licencja nie ma przeglądu do wyboru', async () => {
    const email = `przeglad-${znak}@gmina.example`;
    const [o] = await sql<{ id: string }[]>`
      insert into redacta.organizacje (nazwa, nip, typ) values (${`Gmina Klubowa ${znak}`}, ${losowyNip()}, 'samorzad') returning id`;
    const [j] = await sql<{ id: string }[]>`
      insert into redacta.jednostki (organizacja_id, nazwa) values (${o!.id}, 'Urząd Klubowy') returning id`;
    await sql`
      insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy)
      values (${o!.id}, 'aktywna', current_date - 100, current_date + 100, current_date - 100, array[${idListy}])`;
    await sql`
      insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan)
      values (${o!.id}, ${j!.id}, 'Ewa Próbna', ${email}, 'uzytkownik', 'zaproszona')`;
    const osoba = await zalozKonto(request, email);
    const urzadzenie = randomUUID();
    await sql`insert into redacta.urzadzenia (user_id, znacznik_skrot, potwierdzono)
              values (${osoba}, ${createHash('sha256').update(urzadzenie).digest('hex')}, now())`;
    const headers = { 'x-redacta-urzadzenie': urzadzenie };
    const wejscie = await request.post('/api/sesja/zaloguj', { headers, data: { email, haslo: HASLO } });
    expect(wejscie.status()).toBe(200);
    const { token } = (await wejscie.json()) as { token: string };
    const paczka = await request.get('/api/listy?wersja=2', { headers: { ...headers, authorization: `Bearer ${token}` } });
    expect(paczka.status()).toBe(200);
    const [opiekun] = await sql<{ id: string }[]>`
      select p ->> 'id' as id from redacta.wersje_list w cross join jsonb_array_elements(w.tresc -> 'punkty') as p
      where w.lista_id = ${idPrzegladu} and w.numer = '1.0' and p ->> 'nazwa' = 'Opiekun księgi'`;
    expect(((await paczka.json()) as { listy: unknown[] }).listy).toMatchObject([
      { id: idPrzegladu, rodzaj: 'ogolna', wersja: '1.0', reguly: { sygnaly: { ai: { minimum: 1, frazy: ['robot sędziujący'] } } } },
      {
        id: idListy, rodzaj: 'szczegolowa', wersja: '1.0',
        reguly: {
          rozpoznanie: { tytul: ['umowa klubowa'], tresc: ['składka członkowska', 'boisko klubu', 'szatni*'] },
          zastepuje: [opiekun!.id],
        },
      },
    ]);

    await page.goto(`/iskt/klienci/${o!.id}`);
    const wybor = page.getByRole('group', { name: 'Listy kontrolne' });
    await expect(wybor.getByLabel(lista)).toBeChecked();
    await expect(wybor.getByLabel(przeglad)).toHaveCount(0);
  });
});
