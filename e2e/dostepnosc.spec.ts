/**
 * Dostępność i wspólny wygląd wszystkich ekranów (W-15, W-25). Stany formularzy i okna dialogowe sprawdzają pliki poszczególnych funkcji,
 * a ten przechodzi każdy ekran serwisu, panelu ISKT i panelu Worda, po jednym logowaniu na aplikację.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHmac, randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import postgres from 'postgres';
import { plikDocx, zdanie } from '../apps/panel/src/odczyt/plikTestowy.ts';
import {
  opcja, przyciskSprawdz, rodzaj, START, TRESC_LISTY, WYBOR, wycofajPrzeglad, wydajPrzeglad, WYNIK,
} from './atrapy/sprawdzenie.ts';
import { otworzWAtrapieWorda } from './atrapy/word.ts';
import { PANEL_ISKT, PANEL_WORDA, pilnujWygladu, SERWIS } from './pomoc/wyglad.ts';

// Testy zakładają konta i wersje list w lokalnej bazie, więc nie działają na obcym adresie.
test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const HASLO = 'przykladowe-haslo-1';
const dane = (plik: string) => readFileSync(path.join(import.meta.dirname, '../packages/silnik/dane', plik), 'utf8');
const TRESC = dane('lista-przykladowa.json');
/** Fikcyjna umowa z 2 brakami: naruszenia i audyt. */
const AKAPITY = (JSON.parse(dane('umowa-przykladowa-2-dwa-braki.json')) as { tekst: string }).tekst.split('\n');

const sql = postgres({
  host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres', max: 1,
  onnotice: () => {},
});

test.beforeAll(async ({ request }) => {
  // Pierwsze wywołanie funkcji pobiera jej zależności.
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
});
/** Baza jest wspólna, więc po teście wersje list są wycofywane, a konta ISKT znikają (iskt-klienci.spec.ts). */
const wydane: string[] = [];
const kontaIskt: string[] = [];
test.afterEach(async () => {
  await wycofajPrzeglad(sql);
  if (wydane.length) {
    await sql`update redacta.wersje_list set stan = 'wycofana' where stan = 'opublikowana' and id in ${sql(wydane.splice(0))}`;
  }
  if (kontaIskt.length) await sql`delete from auth.users where id in ${sql(kontaIskt.splice(0))}`;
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

async function zalozKonto(request: APIRequestContext, email: string): Promise<string> {
  const o = await request.post('http://127.0.0.1:55621/auth/v1/admin/users', {
    headers: { apikey: kluczSystemowy(), authorization: `Bearer ${kluczSystemowy()}` },
    data: { email, password: HASLO, email_confirm: true },
  });
  expect(o.status()).toBe(200);
  return ((await o.json()) as { id: string }).id;
}

/** Losowy NIP z poprawną cyfrą kontrolną: baza jest wspólna dla obu przeglądarek. */
function losowyNip(): string {
  for (;;) {
    const cyfry = Array.from({ length: 9 }, () => randomInt(1, 10));
    const kontrolna = [6, 5, 7, 2, 3, 4, 5, 6, 7].reduce((s, w, i) => s + w * cyfry[i]!, 0) % 11;
    if (kontrolna < 10) return [...cyfry, kontrolna].join('');
  }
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

const naglowek = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name, exact: true });
const przycisk = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true });

test('W-15/K1, W-25/K1, K2, K3: każdy ekran serwisu: WCAG 2.1 AA, 390 px, bez cudzych serwerów', async ({ page }) => {
  test.setTimeout(90_000);
  const sprawdz = pilnujWygladu(page, SERWIS);
  for (const [adres, tytul] of [
    ['/', /./], ['/rejestracja', 'Załóż konto'], ['/logowanie', 'Zaloguj się'], ['/haslo', 'Ustaw nowe hasło'],
    ['/haslo/nowe#token=x', 'Wpisz nowe hasło'], ['/regulamin', 'Regulamin'], ['/haslo/nowe', 'Wpisz nowe hasło'],
    ['/informacja-o-danych', 'Informacja o przetwarzaniu danych'], ['/nie-ma', 'Nie ma takiej strony'],
    ['/zapis/potwierdz#token=x', 'Potwierdź zapis'], ['/zapis/wypisz', 'Wypisz się z listy'],
  ] as const) {
    await page.goto(adres);
    await expect(naglowek(page, tytul)).toBeVisible();
    if (adres === '/haslo/nowe') await expect(page.getByRole('link', { name: 'Wyślij nowy link' })).toBeVisible();
    else if (/rejestracja|logowanie|haslo|zapis/.test(adres)) await expect(page.locator('form')).toBeVisible();
    await sprawdz(adres);
  }

  // Dane konta podstawia test, bo sam wygląd nie potrzebuje rejestracji; prawdziwe konto sprawdza serwis-konto.spec.ts.
  const wKarcie = (nazwa: string, wartosc: object) =>
    page.evaluate(([n, w]) => sessionStorage.setItem(n, w), [nazwa, JSON.stringify(wartosc)] as const);
  await wKarcie('redacta.rejestracja', { email: 'osoba@example.com', klucz: 'x' });
  await page.goto('/potwierdz');
  await expect(page.getByLabel('Kod z wiadomości')).toBeVisible();
  await sprawdz('/potwierdz');

  await wKarcie('redacta.sesja', { token: 'x', token_odnowienia: 'x' });
  const pusty = { plan: null, listy: [], wazna_do: null, pelny_dostep_do: null, organizacja: null, jednostka: null };
  let odpowiedz: object | undefined;
  await page.route('**/api/zapisy/moje', (trasa) => trasa.fulfill({ json: { zapisany: true } }));
  await page.route('**/api/konto', (trasa) =>
    odpowiedz
      ? trasa.fulfill({ json: { imie_nazwisko: 'Ewa Próbna', email: 'osoba@example.com', dostep: odpowiedz } })
      : trasa.abort(),
  );
  for (const [stan, dostep, tytul] of [
    ['aktywna', { ...pusty, stan: 'aktywna', organizacja: 'Gmina Przykładowa' }, 'Twoje konto'],
    ['zablokowana', { stan: 'zablokowana' }, 'Twoje konto'],
    ['czeka', { ...pusty, stan: 'czeka' }, 'Konto czeka na dostęp'],
  ] as const) {
    odpowiedz = dostep;
    await page.goto('/konto');
    await expect(naglowek(page, tytul)).toBeVisible();
    await przycisk(page, 'Usuń konto').click();
    await expect(przycisk(page, 'Usuń konto na stałe')).toBeVisible();
    await expect(przycisk(page, 'Wypisz mnie')).toBeVisible();
    await sprawdz(`/konto, ${stan}`);
  }
  odpowiedz = undefined;
  await page.goto('/konto');
  await expect(przycisk(page, 'Spróbuj ponownie')).toBeVisible();
  await sprawdz('/konto, awaria');
});

test('W-15/K1, W-25/K1, K3: każdy ekran panelu ISKT: WCAG 2.1 AA, bez cudzych serwerów', async ({ page, request }) => {
  test.setTimeout(120_000);
  const sprawdz = pilnujWygladu(page, PANEL_ISKT);
  const znak = randomUUID().slice(0, 8);
  const email = `e2e-dostepnosc-${znak}@iskt.example`;
  const id = await zalozKonto(request, email);
  kontaIskt.push(id);
  await sql`insert into redacta.konta (user_id, imie_nazwisko) values (${id}, 'Ewa Ekspercka')`;
  await sql`insert into redacta.role_iskt (user_id, rola)
            values (${id}, 'administrator'), (${id}, 'ekspert'), (${id}, 'zatwierdzajacy')`;
  const klient = `Gmina Dostępna ${znak}`;
  const [o] = await sql<{ id: string }[]>`
    insert into redacta.organizacje (nazwa, nip, typ) values (${klient}, ${losowyNip()}, 'samorzad') returning id`;
  await sql`insert into redacta.jednostki (organizacja_id, nazwa) values (${o!.id}, 'Urząd Dostępny')`;
  await sql`insert into redacta.licencje (organizacja_id) values (${o!.id})`;
  const lista = `e2e_${znak}`;
  const nazwa = `Lista dostępna ${znak}`;
  await sql`insert into redacta.listy (id, nazwa) values (${lista}, ${nazwa})`;
  const [w] = await sql<{ id: string }[]>`
    insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
    values (${lista}, '1.0', 'opublikowana', ${TRESC}::text::jsonb, now()) returning id`;
  wydane.push(w!.id);
  await sql`insert into redacta.wersje_list (lista_id, numer, tresc) values (${lista}, '1.1', ${TRESC}::text::jsonb)`;

  const zaloguj = async () => {
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Hasło').fill(HASLO);
    await page.getByRole('button', { name: 'Zaloguj się' }).click();
  };
  const krok = (name: string) => page.getByRole('heading', { level: 2, name, exact: true });
  await page.goto('/iskt/');
  await expect(krok('Zaloguj się')).toBeVisible();
  await sprawdz('logowanie');
  await zaloguj();
  await expect(krok('Włącz logowanie z kodem')).toBeVisible();
  await page.getByRole('button', { name: 'Pokaż kod QR' }).click();
  const sekret = await page.locator('code').innerText();
  await sprawdz('pierwszy kod');
  await page.getByLabel('Kod z aplikacji').fill(kodTotp(sekret));
  await page.getByRole('button', { name: 'Potwierdź' }).click();
  await expect(page.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: 'Klienci' })).toBeVisible();

  const otworz = async (sciezka: string, tytul: string) => {
    await page.goto(`/iskt${sciezka}`);
    await expect(naglowek(page, tytul)).toBeVisible();
    await expect(page.getByText('Wczytujemy…')).toHaveCount(0);
    await sprawdz(sciezka);
  };
  await otworz('/', 'Panel ISKT');
  await otworz('/klienci', 'Klienci i licencje');
  await otworz('/klienci/nowa', 'Nowa organizacja');
  await otworz(`/klienci/${o!.id}`, klient);
  await otworz('/zapisy', 'Zapisy na start');
  await otworz('/przepisy', 'Przepisy');
  await otworz('/listy', 'Listy kontrolne');
  await otworz(`/listy/${lista}/wersje/1.0`, `${nazwa}, wersja 1.0`);
  await otworz(`/listy/${lista}/wersje/1.1`, `${nazwa}, szkic wersji 1.1`);
  await otworz('/dokumenty-testowe', 'Dokumenty testowe');
  await otworz('/konta', 'Konta ISKT');
  await otworz('/dziennik', 'Dziennik');
  await otworz('/nie-ma', 'Nie ma takiej strony');
  await sql`delete from redacta.role_iskt where user_id = ${id} and rola = 'administrator'`;
  await otworz('/klienci', 'Brak dostępu');

  await page.getByRole('button', { name: 'Wyloguj się' }).click();
  await zaloguj();
  await expect(krok('Wpisz kod')).toBeVisible();
  await sprawdz('drugi krok logowania');
});

/** 320 px przy powiększeniu 200% to dla strony 160 px, a wysokość okna też maleje o połowę. */
const POWIEKSZONY = { width: 160, height: 400 };

/** Dochodzi do elementu samym tabulatorem i sprawdza, że widać go w całej szerokości. */
async function dojdz(page: Page, cel: Locator, klawisz: 'Tab' | 'Shift+Tab' = 'Tab') {
  await expect(cel).toBeVisible();
  // Safari na Macu pomija odnośniki przy samym Tab; w CI (Linux) nie.
  const alt = process.platform === 'darwin' && test.info().project.name === 'webkit' ? 'Alt+' : '';
  const maFokus = () => cel.evaluate((e) => e === document.activeElement);
  for (let i = 0; i < 60 && !(await maFokus()); i += 1) await page.keyboard.press(`${alt}${klawisz}`);
  await expect(cel).toBeFocused();
  const poza = () => cel.evaluate((e) => {
    const { left, right, top, bottom } = e.getBoundingClientRect();
    const { clientWidth, clientHeight, scrollWidth } = document.documentElement;
    return [
      left < -1 || right > clientWidth + 1 ? `poziomo: ${left}–${right}` : '',
      bottom <= 0 || top >= clientHeight ? `pionowo: ${top}–${bottom}` : '',
      e instanceof HTMLButtonElement && e.scrollWidth > e.clientWidth + 1 ? 'ucięty napis' : '',
      scrollWidth > clientWidth ? `ekran szerszy niż okno: ${scrollWidth}` : '',
    ].filter(Boolean);
  });
  // WebKit przewija stronę do elementu z fokusem chwilę po naciśnięciu klawisza.
  await expect.configure({ soft: true }).poll(poza, { message: `widoczność: ${String(cel)}`, timeout: 2_000 }).toEqual([]);
}
async function wybierz(page: Page, cel: Locator, klawisz?: 'Tab' | 'Shift+Tab') {
  await dojdz(page, cel, klawisz);
  await page.keyboard.press('Enter');
}

test('W-15/K1, K2, W-25/K1, K2, K3: panel przy 320 px i 200%: od logowania do raportu samą klawiaturą, każdy ekran bez naruszeń, 320 i 380 px', async ({
  page, request,
}) => {
  test.setTimeout(150_000);
  const sprawdz = pilnujWygladu(page, PANEL_WORDA);
  const znak = randomUUID().slice(0, 8);
  const email = `dostepnosc-${znak}@gmina.example`;
  const [w] = await sql<{ id: string }[]>`
    insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
    values ('umowa_powierzenia', ${`${randomInt(1000, 10_000)}.${randomInt(0, 10_000)}`}, 'opublikowana', ${TRESC_LISTY}::text::jsonb, now())
    returning id`;
  wydane.push(w!.id);
  await wydajPrzeglad(sql);
  const [o] = await sql<{ id: string }[]>`
    insert into redacta.organizacje (nazwa, nip, typ) values (${`Gmina Klawiaturowa ${znak}`}, ${losowyNip()}, 'samorzad') returning id`;
  const [j] = await sql<{ id: string }[]>`
    insert into redacta.jednostki (organizacja_id, nazwa) values (${o!.id}, 'Urząd Klawiaturowy') returning id`;
  await sql`
    insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy)
    values (${o!.id}, 'aktywna', current_date - 100, current_date + 30, current_date - 100, array['umowa_powierzenia'])`;
  await sql`
    insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan)
    values (${o!.id}, ${j!.id}, 'Ewa Próbna', ${email}, 'uzytkownik', 'zaproszona')`;
  await zalozKonto(request, email);

  await page.setViewportSize(POWIEKSZONY);
  await otworzWAtrapieWorda(page, {
    akapity: AKAPITY, pakiet: Buffer.from(plikDocx(AKAPITY.map(zdanie).join(''))).toString('base64'),
  });

  await test.step('logowanie i kod', async () => {
    await page.goto('/panel/');
    await dojdz(page, page.getByLabel('E-mail służbowy'));
    await page.keyboard.type(email);
    await dojdz(page, page.getByLabel('Hasło', { exact: true }));
    await page.keyboard.type(HASLO);
    await sprawdz('logowanie');
    await wybierz(page, przycisk(page, 'Zaloguj się'));
    await expect(naglowek(page, 'Potwierdź e-mail')).toBeVisible();
    await sprawdz('kod');
    let kod = '';
    await expect
      .poll(async () => {
        const s = await request.get('http://127.0.0.1:55624/api/v1/search', { params: { query: `to:${email}` } });
        for (const { ID } of ((await s.json()) as { messages: { ID: string }[] }).messages) {
          const { Text } = (await (await request.get(`http://127.0.0.1:55624/api/v1/message/${ID}`)).json()) as { Text: string };
          kod = /panelu Redacta w Wordzie:\s*(\d{6})/.exec(Text)?.[1] ?? '';
          if (kod) break;
        }
        return kod;
      }, { message: 'kod w wiadomości' })
      .not.toBe('');
    await dojdz(page, page.getByLabel('Kod z wiadomości'));
    await page.keyboard.type(kod);
    await wybierz(page, przycisk(page, 'Potwierdź'));
  });

  const wszystkie = page.getByRole('link', { name: 'Wszystkie wyniki' });
  const punkt = (nazwa: string) => page.getByRole('main').getByRole('listitem').getByRole('link').filter({ hasText: nazwa });

  await test.step('sprawdzenie i decyzje', async () => {
    await expect(naglowek(page, START)).toBeVisible();
    await sprawdz('start');
    await wybierz(page, page.getByRole('main').getByRole('link', { name: 'Sprawdź dokument' }));
    await expect(naglowek(page, WYBOR)).toBeVisible();
    await expect(opcja(page, 'Szczegółowo')).toBeChecked();
    await sprawdz('wybór sposobu');
    await dojdz(page, opcja(page, 'Szczegółowo'));
    await dojdz(page, rodzaj(page));
    await wybierz(page, przyciskSprawdz(page));
    await expect(naglowek(page, WYNIK)).toBeVisible();
    await sprawdz('wyniki');
    await wybierz(page, page.getByRole('button', { name: 'Pozostałe zapisy: 10' }));
    await wybierz(page, page.getByRole('button', { name: /^Pokaż wszystkie ?: Zapis jest$/ }));
    await expect(punkt('Zapis jest, sprawdź treść')).toHaveCount(10);
    await sprawdz('wyniki rozwinięte');

    await wybierz(page, punkt('Prawo do audytu'), 'Shift+Tab');
    await expect(naglowek(page, 'Prawo do audytu')).toBeVisible();
    await expect(przycisk(page, 'Wstaw zapis')).toBeEnabled();
    await sprawdz('szczegół');
    // #74: nagłówek kończy się nad treścią zapisu.
    const wzor = page.getByRole('region', { name: 'Proponowany zapis' });
    for (const width of [320, 380]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForFunction((w) => innerWidth === w, width);
      // Oba położenia z jednej chwili: WebKit zmienia rozmiar okna z opóźnieniem.
      const [koniecTytulu, poczatekTresci] = await wzor.evaluate((e) => [
        e.querySelector('h2')!.getBoundingClientRect().bottom, e.querySelector('.tresc')!.getBoundingClientRect().top,
      ]);
      expect.soft(koniecTytulu, `nagłówek zapisu nad treścią, ${width} px`).toBeLessThanOrEqual(poczatekTresci!);
    }
    await page.setViewportSize(POWIEKSZONY);
    await dojdz(page, przycisk(page, 'Wstaw zapis'));
    await wybierz(page, przycisk(page, 'Dodaj komentarz'));
    await expect(page.getByText('Komentarz dodany. W raporcie: do przeglądu.')).toBeVisible();
    await expect(przycisk(page, 'Cofnij')).toBeEnabled();
    await sprawdz('szczegół po decyzji');
    await dojdz(page, przycisk(page, 'Cofnij'));
    await dojdz(page, page.getByRole('link', { name: 'Następny wynik' }));
    await wybierz(page, wszystkie, 'Shift+Tab');

    await wybierz(page, punkt('Termin zgłaszania naruszeń'));
    await wybierz(page, przycisk(page, 'Wstaw zapis'));
    await expect(page.getByText(/^Zapis wstawiony/)).toBeVisible();
    await expect(przycisk(page, 'Cofnij')).toBeEnabled();
    await wybierz(page, wszystkie, 'Shift+Tab');

    await wybierz(page, punkt('Rodzaj danych i osoby'));
    await dojdz(page, page.getByRole('button', { name: 'Pokaż w dokumencie: miejsce 1' }));
    await wybierz(page, przycisk(page, 'Pomiń'));
    const powod = page.getByLabel('Dlaczego pomijasz krytyczny wynik?');
    await expect(powod).toBeFocused();
    await dojdz(page, powod);
    await sprawdz('powód pominięcia');
    // Wybór z listy klawiszami zależy od systemu, więc wartość ustawia test; pole ma już fokus z klawiatury.
    await powod.selectOption('Strony uzgodniły inaczej');
    await dojdz(page, przycisk(page, 'Anuluj'));
    await wybierz(page, przycisk(page, 'Pomiń wynik'));
    await expect(page.getByText('Wynik pominięty. Zapiszemy to w raporcie.')).toBeVisible();
    await expect(przycisk(page, 'Cofnij')).toBeEnabled();
    await wybierz(page, wszystkie, 'Shift+Tab');
  });

  await test.step('raport i konto', async () => {
    await wybierz(page, page.getByRole('link', { name: 'Utwórz raport' }));
    await expect(naglowek(page, 'Raport ze sprawdzenia')).toBeVisible();
    const pobranie = page.waitForEvent('download');
    await wybierz(page, przycisk(page, 'Zapisz PDF'));
    await pobranie;
    await expect(page.getByText('Raport pobrany. Zwykle trafia do folderu Pobrane.')).toBeVisible();
    await expect(przycisk(page, 'Otwórz jako dokument Worda')).toBeEnabled();
    await sprawdz('raport');
    await dojdz(page, przycisk(page, 'Otwórz jako dokument Worda'));

    await wybierz(page, page.getByRole('link', { name: 'Moje konto' }), 'Shift+Tab');
    await expect(naglowek(page, 'Moje konto')).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Zmiany w listach' })).toBeVisible();
    await sprawdz('konto');
    await dojdz(page, page.getByRole('link', { name: 'Napisz do ISKT' }));
    await dojdz(page, page.getByRole('link', { name: 'Zmień hasło' }));
    await dojdz(page, przycisk(page, 'Wyloguj'));
  });

  await test.step('ekrany stanu dostępu', async () => {
    await page.goto('/panel/#/');
    const poZmianie = async (tytul: string | RegExp, ekran: string) => {
      await page.reload();
      await expect(naglowek(page, tytul)).toBeVisible();
      await sprawdz(ekran);
    };
    await sql`update redacta.licencje set wazna_do = current_date - 20 where organizacja_id = ${o!.id}`;
    await poZmianie(/^Licencja wygasła/, 'licencja wygasła');
    await dojdz(page, przycisk(page, 'Pokaż same braki'));
    await sql`update redacta.osoby set stan = 'cofnieta' where email = ${email}`;
    await poZmianie('Dostęp wstrzymany', 'dostęp wstrzymany');
    await dojdz(page, przycisk(page, 'Sprawdź ponownie'));
    await page.route('**/api/**', (trasa) => trasa.abort());
    await poZmianie('Brak połączenia', 'brak połączenia');
    await dojdz(page, przycisk(page, 'Spróbuj ponownie'));
    await page.unroute('**/api/**');
    await sql`update redacta.osoby set stan = 'zaproszona', user_id = null where email = ${email}`;
    await poZmianie('Konto czeka na dostęp', 'konto czeka na dostęp');
    await dojdz(page, page.getByRole('link', { name: 'Poproś o dostęp' }));

    const stary = await page.context().newPage();
    await stary.setViewportSize(POWIEKSZONY);
    const sprawdzStary = pilnujWygladu(stary, PANEL_WORDA);
    await otworzWAtrapieWorda(stary, { wordApi: 5 });
    await stary.goto('/panel/');
    await expect(naglowek(stary, 'Za stary Word')).toBeVisible();
    await sprawdzStary('za stary Word');
  });
});
