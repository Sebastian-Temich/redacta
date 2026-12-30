/** Konto w serwisie (W-02) przez prawdziwe Supabase Auth i lokalną skrzynkę. */
import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { pilnujWygladu, SERWIS } from './pomoc/wyglad.ts';

const HASLO = 'przykladowe-haslo-1';
const NOWE_HASLO = 'nowe-przykladowe-haslo-2';
const SKRZYNKA = 'http://127.0.0.1:55624/api/v1';
const STRONY = [
  '/', '/rejestracja', '/logowanie', '/haslo', '/haslo/nowe#token=x', '/instalacja', '/regulamin', '/informacja-o-danych',
];

/** Osoby z supabase/seed.sql. Każda przeglądarka ma własną, bo baza jest wspólna dla całego przebiegu. */
const Z_LISTY: Record<string, string> = {
  chromium: 'jan.testowy@gmina.example',
  webkit: 'anna.wzorcowa@gmina.example',
};

const nowyAdres = () => `osoba-${randomUUID()}@example.com`;
const alert = (page: Page) => page.getByRole('main').getByRole('alert').filter({ visible: true });
const przycisk = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true });
const odnosnik = (page: Page, name: string) => page.getByRole('main').getByRole('link', { name, exact: true });
/** „Wyloguj” jest w nagłówku strony konta. */
const wyloguj = (page: Page) => page.getByRole('banner').getByRole('button', { name: 'Wyloguj', exact: true });

/** Strona główna ma „Zaloguj się” w menu, a czasem też w treści. */
async function doLogowania(page: Page) {
  await page.goto('/');
  await page.getByRole('link', { name: 'Zaloguj się', exact: true }).first().click();
  await expect(page).toHaveURL('/logowanie');
}

test.beforeAll(async ({ request }) => {
  // Pierwsze wywołanie funkcji pobiera jej zależności.
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
});

async function wiadomosci(request: APIRequestContext, adres: string) {
  const o = await request.get(`${SKRZYNKA}/search`, { params: { query: `to:${adres}` } });
  return ((await o.json()) as { messages: { ID: string }[] }).messages;
}

/** Czeka na `ile` wiadomości i zwraca treść najnowszej. */
async function najnowsza(request: APIRequestContext, adres: string, ile: number) {
  await expect.poll(async () => (await wiadomosci(request, adres)).length).toBe(ile);
  const [pierwsza] = await wiadomosci(request, adres);
  return (await (await request.get(`${SKRZYNKA}/message/${pierwsza!.ID}`)).json()) as { Text: string; HTML: string };
}

async function kodZeSkrzynki(request: APIRequestContext, adres: string, ile = 1) {
  const kod = /\b\d{6}\b/.exec((await najnowsza(request, adres, ile)).Text)?.[0];
  expect(kod, 'kod w wiadomości').toBeTruthy();
  return kod!;
}

/** Auth pomija drugą wiadomość na ten sam adres w tej samej sekundzie, więc prośbę trzeba czasem powtórzyć. */
async function doDrugiejWiadomosci(request: APIRequestContext, adres: string, popros: () => Promise<void>) {
  await expect(async () => {
    await popros();
    await expect.poll(async () => (await wiadomosci(request, adres)).length, { timeout: 2_000 }).toBe(2);
  }).toPass({ timeout: 20_000 });
}

async function wypelnijRejestracje(page: Page, email: string, haslo = HASLO) {
  await page.getByLabel('Imię i nazwisko').fill('Jan Testowy');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Hasło').fill(haslo);
  await page.getByLabel('Akceptuję regulamin').check();
}

async function zalozKonto(page: Page, email: string) {
  await doLogowania(page);
  await odnosnik(page, 'Załóż konto').click();
  await expect(page).toHaveURL('/rejestracja');
  await wypelnijRejestracje(page, email);
  await przycisk(page, 'Załóż konto').click();
  await expect(page).toHaveURL('/potwierdz');
}

async function potwierdz(page: Page, kod: string) {
  await page.getByLabel('Kod z wiadomości').fill(kod);
  await przycisk(page, 'Potwierdź').click();
}

async function zaloguj(page: Page, email: string, haslo: string) {
  await page.getByLabel('E-mail służbowy').fill(email);
  await page.getByLabel('Hasło').fill(haslo);
  await przycisk(page, 'Zaloguj się').click();
}

/** Konto spoza list organizacji widzi najpierw wybór dostępu (W-22/K1). */
async function otworzKontoZWyboru(page: Page) {
  await expect(page).toHaveURL('/dostep');
  await odnosnik(page, 'Przejdź do konta').click();
  await expect(page).toHaveURL('/konto#konto');
}

test('W-02/K1: osoba z listy zakłada konto z kodem ze skrzynki, widzi dostęp Aktywny i loguje się ponownie', async ({
  page,
  request,
}, info) => {
  const email = Z_LISTY[info.project.name]!;
  await zalozKonto(page, email);
  const kod = await kodZeSkrzynki(request, email);

  await page.reload();
  await expect(page.getByText(`Wysłaliśmy 6-cyfrowy kod na adres ${email}.`)).toBeVisible();
  await potwierdz(page, kod === '000000' ? '000001' : '000000');
  await expect(alert(page)).toHaveText('Kod jest nieprawidłowy albo wygasł. Sprawdź go lub wyślij nowy.');
  await expect(page.getByLabel('Kod z wiadomości')).toBeFocused();
  await potwierdz(page, `${kod.slice(0, 3)} ${kod.slice(3)}`);

  await expect(page).toHaveURL('/konto');
  await expect(page.getByRole('heading', { level: 1, name: 'Twoje konto' })).toBeVisible();
  const dane = page.getByRole('main').locator('dl');
  await expect(dane).toContainText('Gmina Przykładowa');
  await expect(dane).toContainText(email);
  await expect(page.locator('#dostep')).toHaveText('Aktywny');
  await expect(page.getByRole('heading', { name: 'Otwórz Redactę w Wordzie' })).toBeVisible();

  await wyloguj(page).click();
  await expect(page).toHaveURL('/logowanie');
  await page.goto('/konto');
  await expect(page).toHaveURL('/logowanie');

  await doLogowania(page);
  await zaloguj(page, email, HASLO);
  await expect(page.locator('#dostep')).toHaveText('Aktywny');
});

test('W-02/K2, K5, K6: konto spoza listy czeka na dostęp, zmienia hasło linkiem i usuwa konto', async ({
  page,
  request,
  browser,
}) => {
  const email = nowyAdres();
  await zalozKonto(page, email);
  await kodZeSkrzynki(request, email);
  await doDrugiejWiadomosci(request, email, async () => {
    await przycisk(page, 'Wyślij nowy kod').click();
    await expect(page.getByText('Wysłaliśmy nowy kod. Poprzedni już nie działa.')).toBeVisible();
  });
  await potwierdz(page, await kodZeSkrzynki(request, email, 2));

  await otworzKontoZWyboru(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Konto czeka na dostęp' })).toBeVisible();
  await expect(
    page.getByText('E-mail jest potwierdzony. Twoje konto nie jest jeszcze przypisane do licencji organizacji.'),
  ).toBeVisible();
  await expect(page.locator('#dostep')).toHaveText('Brak');
  await expect(odnosnik(page, 'Poproś o dostęp')).toHaveAttribute('href', '/dostep/organizacja');

  const token = await page.evaluate(() => (JSON.parse(sessionStorage.getItem('redacta.sesja')!) as { token: string }).token);
  for (const sciezka of ['/api/uprawnienia', '/api/listy', '/api/wzory/1']) {
    const o = await request.get(sciezka, { headers: { authorization: `Bearer ${token}` } });
    expect(o.status(), sciezka).toBeGreaterThanOrEqual(400);
  }

  // Drugi komputer zmienia hasło.
  const drugi = await browser.newContext({ ignoreHTTPSErrors: true, baseURL: new URL(page.url()).origin });
  const strona2 = await drugi.newPage();
  await strona2.goto('/logowanie');
  await odnosnik(strona2, 'Nie pamiętam hasła').click();
  await strona2.getByLabel('E-mail służbowy').fill(email);
  await przycisk(strona2, 'Wyślij link').click();
  await expect(strona2.getByText('Jeśli mamy konto z tym adresem, link jest już w drodze.')).toBeVisible();
  const link = /href="([^"]*\/haslo\/nowe#token=[^"]+)"/.exec((await najnowsza(request, email, 3)).HTML)?.[1];
  expect(link, 'link w wiadomości').toBeTruthy();
  const { pathname, hash } = new URL(link!);
  await strona2.goto(`${pathname}${hash}`);
  await strona2.getByLabel('Nowe hasło').fill('za-krotkie1');
  await przycisk(strona2, 'Zapisz hasło').click();
  await expect(alert(strona2)).toHaveText('Hasło musi mieć co najmniej 12 znaków.');
  await strona2.getByLabel('Nowe hasło').fill(NOWE_HASLO);
  await przycisk(strona2, 'Zapisz hasło').click();
  await expect(strona2).toHaveURL('/logowanie#haslo');

  // Link działa tylko raz.
  const trzecia = await drugi.newPage();
  await trzecia.goto(`${pathname}${hash}`);
  await trzecia.getByLabel('Nowe hasło').fill(NOWE_HASLO);
  await przycisk(trzecia, 'Zapisz hasło').click();
  await expect(alert(trzecia)).toHaveText('Link wygasł albo był już użyty. Wyślij nowy link.');
  await expect(odnosnik(trzecia, 'Wyślij nowy link')).toHaveAttribute('href', '/haslo');

  // Pierwszy komputer jest wylogowany, a stare hasło nie działa.
  await page.reload();
  await expect(page).toHaveURL('/logowanie');
  await zaloguj(page, email, HASLO);
  await expect(alert(page)).toHaveText('E-mail lub hasło są nieprawidłowe.');
  await zaloguj(page, email, NOWE_HASLO);
  await otworzKontoZWyboru(page);

  await przycisk(page, 'Usuń konto').click();
  await przycisk(page, 'Zostaw konto').click();
  await expect(przycisk(page, 'Usuń konto na stałe')).toBeHidden();
  await przycisk(page, 'Usuń konto').click();
  await przycisk(page, 'Usuń konto na stałe').click();
  await expect(page).toHaveURL('/logowanie#usuniete');
  await expect(page.getByText('Konto zostało usunięte.')).toBeVisible();
  await zaloguj(page, email, NOWE_HASLO);
  await expect(alert(page)).toHaveText('E-mail lub hasło są nieprawidłowe.');
  await drugi.close();
});

test('W-02/K4: rejestracja istniejącego adresu wygląda tak samo i nie zmienia hasła', async ({ page, request }) => {
  const email = nowyAdres();
  // Treść czytana po drodze: po przejściu na /potwierdz przeglądarka może jej już nie mieć.
  const odpowiedzi: { status: number; tresc: string }[] = [];
  await page.route('**/api/konto/rejestracja', async (trasa) => {
    const response = await trasa.fetch();
    odpowiedzi.push({ status: response.status(), tresc: await response.text() });
    await trasa.fulfill({ response });
  });
  await zalozKonto(page, email);
  await potwierdz(page, await kodZeSkrzynki(request, email));
  await expect(page).toHaveURL('/dostep');

  await page.goto('/rejestracja');
  await wypelnijRejestracje(page, email, 'haslo-obcej-osoby');
  await przycisk(page, 'Załóż konto').click();
  await expect(page).toHaveURL('/potwierdz');
  expect(odpowiedzi).toHaveLength(2);
  expect(odpowiedzi[0]!.status).toBe(200);
  expect(odpowiedzi[1]).toEqual(odpowiedzi[0]);

  await page.goto('/logowanie');
  await zaloguj(page, email, 'haslo-obcej-osoby');
  await expect(alert(page)).toHaveText('E-mail lub hasło są nieprawidłowe.');
  await zaloguj(page, email, HASLO);
  await expect(page).toHaveURL('/dostep');
});

test('logowanie przed potwierdzeniem adresu wysyła nowy kod, a hasło zostaje', async ({ page, request }) => {
  const email = nowyAdres();
  await zalozKonto(page, email);
  await kodZeSkrzynki(request, email);
  await page.evaluate(() => sessionStorage.clear());
  await doDrugiejWiadomosci(request, email, async () => {
    await page.goto('/logowanie');
    await zaloguj(page, email, HASLO);
    await expect(page).toHaveURL('/potwierdz');
  });
  await potwierdz(page, await kodZeSkrzynki(request, email, 2));
  await expect(page).toHaveURL('/dostep');
  await wyloguj(page).click();
  await expect(page).toHaveURL('/logowanie');
  await zaloguj(page, email, HASLO);
  await expect(page).toHaveURL('/dostep');
});

test('W-02/K3 i błędy formularza: treść z karty, fokus na błędnym polu, nic nie jest wysyłane', async ({ page }) => {
  const wyslane: string[] = [];
  page.on('request', (z) => {
    if (z.method() !== 'GET') wyslane.push(z.url());
  });
  await page.goto('/rejestracja');
  await expect(page.getByText('Co najmniej 12 znaków.')).toBeVisible();
  await przycisk(page, 'Załóż konto').click();
  await expect(alert(page)).toHaveText('Wpisz imię i nazwisko, poprawny e-mail i hasło.');
  await expect(page.getByLabel('Imię i nazwisko')).toBeFocused();
  await expect(page.getByLabel('Imię i nazwisko')).toHaveAttribute('aria-describedby', 'blad');

  await wypelnijRejestracje(page, nowyAdres(), 'a'.repeat(11));
  await przycisk(page, 'Załóż konto').click();
  await expect(alert(page)).toHaveText('Hasło musi mieć co najmniej 12 znaków.');
  await expect(page.getByLabel('Hasło')).toBeFocused();

  await page.getByLabel('Hasło').fill('a'.repeat(73));
  await przycisk(page, 'Załóż konto').click();
  await expect(alert(page)).toHaveText(/^Hasło jest za długie\./);

  await page.getByLabel('Hasło').fill(HASLO);
  await page.getByLabel('Akceptuję regulamin').uncheck();
  await przycisk(page, 'Załóż konto').click();
  await expect(alert(page)).toHaveText('Zaakceptuj regulamin, aby założyć konto.');
  expect(wyslane).toEqual([]);
  expect(new URL(page.url()).search, 'dane nie trafiają do adresu').toBe('');
});

test('podwójne kliknięcie zakłada jedno konto i wysyła jeden kod', async ({ page, request }) => {
  const email = nowyAdres();
  let zapytania = 0;
  await page.route('**/api/konto/rejestracja', async (trasa) => {
    zapytania += 1;
    await trasa.continue();
  });
  await page.goto('/rejestracja');
  await wypelnijRejestracje(page, email);
  await przycisk(page, 'Załóż konto').dblclick();
  await expect(page).toHaveURL('/potwierdz');
  await kodZeSkrzynki(request, email);
  expect(zapytania).toBe(1);
});

test('wysyłanie, awaria i za dużo prób mają treść z karty, a wpisane dane zostają', async ({ page }) => {
  const email = nowyAdres();
  await page.goto('/rejestracja');
  await wypelnijRejestracje(page, email);

  let pusc = () => {};
  const czekaj = new Promise<void>((ok) => (pusc = ok));
  await page.route('**/api/konto/rejestracja', async (trasa) => {
    await czekaj;
    await trasa.abort();
  });
  await przycisk(page, 'Załóż konto').click();
  await expect(przycisk(page, 'Zakładamy konto…')).toBeDisabled();
  pusc();
  await expect(alert(page)).toHaveText(
    'Nie udało się połączyć z serwisem. Wpisane dane zostały. Spróbuj ponownie za chwilę.',
  );
  await expect(page.getByLabel('E-mail')).toHaveValue(email);
  await expect(page.getByLabel('Hasło')).toHaveValue(HASLO);

  await page.goto('/logowanie');
  for (let i = 0; i < 5; i += 1) {
    await zaloguj(page, email, HASLO);
    await expect(alert(page)).toHaveText('E-mail lub hasło są nieprawidłowe.');
  }
  await zaloguj(page, email, HASLO);
  await expect(alert(page)).toHaveText('Za dużo prób. Spróbuj ponownie za 15 minut.');
});

/** Położenie elementów względem okna; brak elementu to błąd testu. */
async function ramka(page: Page, selektor: string) {
  const r = await page.locator(selektor).boundingBox();
  expect(r, selektor).not.toBeNull();
  return r!;
}

test('W-17/K1: opis jest po lewej, a karta po prawej; na telefonie karta jest pod opisem', async ({ page }) => {
  await page.goto('/logowanie');
  await page.evaluate(() => sessionStorage.setItem('redacta.rejestracja', '{"email":"osoba@example.com","klucz":"x"}'));
  for (const adres of ['/rejestracja', '/potwierdz', '/logowanie', '/haslo', '/haslo/nowe#token=x', '/instalacja']) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(adres);
    if (adres !== '/instalacja') await expect(page.locator('form'), adres).toBeVisible();
    let [opis, karta] = [await ramka(page, '.opis'), await ramka(page, '.karta')];
    expect(karta.x, adres).toBeGreaterThanOrEqual(opis.x + opis.width);
    expect(karta.y, adres).toBeLessThan(opis.y + opis.height);

    await page.setViewportSize({ width: 390, height: 800 });
    [opis, karta] = [await ramka(page, '.opis'), await ramka(page, '.karta')];
    expect(karta.y, `${adres}, telefon`).toBeGreaterThanOrEqual(opis.y + opis.height);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const adres of ['/regulamin', '/informacja-o-danych']) {
    await page.goto(adres);
    const [spis, punkty] = [await ramka(page, '.spis'), await ramka(page, '.punkty')];
    expect(punkty.x, adres).toBeGreaterThanOrEqual(spis.x + spis.width);
    await page.getByRole('navigation', { name: 'Spis treści' }).getByRole('link').last().click();
    await expect(page.locator('.punkty section').last()).toBeInViewport();
  }
});

test('W-17/K3: na 390 px cała rejestracja mieści się w szerokości ekranu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await doLogowania(page);
  await odnosnik(page, 'Załóż konto').click();
  const miesciSie = async (nazwa: string) => {
    const pola = page.getByRole('main').locator('input, button, a').filter({ visible: true });
    expect(await pola.count(), nazwa).toBeGreaterThan(2);
    for (const pole of await pola.all()) {
      await pole.scrollIntoViewIfNeeded();
      const { x, width } = (await pole.boundingBox())!;
      expect(x, `${nazwa}: ${String(pole)}`).toBeGreaterThanOrEqual(0);
      expect(x + width, `${nazwa}: ${String(pole)}`).toBeLessThanOrEqual(390);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth), nazwa).toBeLessThanOrEqual(390);
  };
  await expect(przycisk(page, 'Załóż konto')).toBeVisible();
  await miesciSie('/rejestracja');
  await przycisk(page, 'Załóż konto').click();
  await expect(alert(page)).toBeVisible();
  await miesciSie('/rejestracja z błędem');
  await wypelnijRejestracje(page, nowyAdres());
  await przycisk(page, 'Załóż konto').click();
  await expect(page).toHaveURL('/potwierdz');
  await expect(przycisk(page, 'Potwierdź')).toBeVisible();
  await miesciSie('/potwierdz');
});

test('W-17/K2: z konta otwiera się instrukcja instalacji z krokami, bez odnośnika do sklepu', async ({ page }) => {
  const sprawdz = pilnujWygladu(page, SERWIS);
  // Dane konta podstawia test: instrukcja nie zależy od organizacji, a prawdziwe konto sprawdzają testy wyżej.
  await page.goto('/logowanie');
  await page.evaluate(() => sessionStorage.setItem('redacta.sesja', '{"token":"x","token_odnowienia":"x"}'));
  let stan = '';
  await page.route('**/api/zapisy/moje', (trasa) => trasa.fulfill({ json: { zapisany: false } }));
  await page.route('**/api/konto', (trasa) =>
    trasa.fulfill({
      json: { imie_nazwisko: 'Ewa Próbna', email: 'osoba@example.com', dostep: { stan, organizacja: 'Gmina Przykładowa' } },
    }),
  );
  for (stan of ['aktywna', 'czeka']) {
    await page.goto('/konto');
    await odnosnik(page, 'Jak zainstalować Redactę w Wordzie').click();
    await expect(page).toHaveURL('/instalacja');
    await expect(page.getByRole('heading', { level: 1, name: 'Zainstaluj Redactę w Wordzie' })).toBeVisible();
  }
  const kroki = page.getByRole('main').getByRole('listitem');
  await expect(kroki.first()).toHaveText('Zapisz na komputerze plik wtyczki od ISKT.');
  expect(await kroki.count()).toBeGreaterThanOrEqual(4);
  await expect(page.locator('a[href*="//"]')).toHaveCount(0);
  await sprawdz('/instalacja');
  await odnosnik(page, 'Przejdź do konta').click();
  await expect(page).toHaveURL('/konto');
});

/** Safari na Macu pomija odnośniki przy samym Tab; w CI (Linux) nie. */
const klawiszTab = () => (process.platform === 'darwin' && test.info().project.name === 'webkit' ? 'Alt+Tab' : 'Tab');

test('„Przejdź do treści” pojawia się po pierwszym Tab i przenosi fokus do treści strony', async ({ page }) => {
  const tab = klawiszTab();
  const pomin = page.getByRole('link', { name: 'Przejdź do treści', exact: true });
  const tresc = page.getByRole('main');
  for (const adres of STRONY) {
    await page.goto(adres);
    await expect(pomin, adres).not.toBeInViewport();
    await page.keyboard.press(tab);
    await expect(pomin, adres).toBeFocused();
    await expect(pomin, adres).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Enter');
    await expect(tresc, adres).toBeFocused();
    await expect(page).toHaveURL(adres);
    await expect(pomin, adres).not.toBeInViewport();
    await page.keyboard.press(tab);
    await expect(tresc.locator(':focus'), `${adres}: następny Tab`).toHaveCount(1);
  }
});

test('po „Przejdź do treści” i odświeżeniu link do hasła i zaproszenie nadal działają', async ({ page }) => {
  const doTresci = async (adres: string) => {
    // Kolejne adresy różnią się tylko częścią po #, a sama jej zmiana nie wczytuje strony od nowa.
    await page.goto('about:blank');
    await page.goto(adres);
    await page.keyboard.press(klawiszTab());
    await expect(page.getByRole('link', { name: 'Przejdź do treści', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
    await expect(page).toHaveURL(adres);
  };
  const wyslane = (sciezka: string) =>
    page.waitForRequest((z) => z.method() === 'POST' && new URL(z.url()).pathname === sciezka);
  // Tokeny są zmyślone, więc odpowiedzi serwera nie są potrzebne: liczy się to, co strona wysyła.
  await page.route(/\/api\/konto\/(haslo\/nowe|zaproszenie)$/, (trasa) => trasa.abort());

  for (const [adres, zaproszenie] of [
    ['/haslo/nowe#token=przykladowy', false],
    ['/haslo/nowe#zaproszenie=przykladowy', true],
  ] as const) {
    await doTresci(adres);
    await page.reload();
    await page.getByLabel('Nowe hasło').fill(NOWE_HASLO);
    const zapis = wyslane('/api/konto/haslo/nowe');
    await przycisk(page, 'Zapisz hasło').click();
    expect((await zapis).postDataJSON(), adres).toEqual({ token: 'przykladowy', haslo: NOWE_HASLO, zaproszenie });
  }

  await doTresci('/rejestracja#zaproszenie=przykladowy');
  const odczyt = wyslane('/api/konto/zaproszenie');
  await page.reload();
  expect((await odczyt).postDataJSON()).toEqual({ token: 'przykladowy' });
});

test('regulamin i informacja o danych mają napis Wersja robocza', async ({ page }) => {
  await page.goto('/rejestracja');
  for (const nazwa of ['przeczytaj regulamin w nowej karcie', 'Informacja o przetwarzaniu danych']) {
    const [karta] = await Promise.all([page.waitForEvent('popup'), odnosnik(page, nazwa).click()]);
    await expect(karta.getByText('Wersja robocza', { exact: true })).toBeVisible();
    await karta.close();
  }
});

test('bez JavaScriptu strony konta mówią, że jest wymagany, i nie pokazują formularza', async ({ browser, baseURL }) => {
  const kontekst = await browser.newContext({ javaScriptEnabled: false, ignoreHTTPSErrors: true, baseURL });
  const page = await kontekst.newPage();
  for (const adres of ['/rejestracja', '/potwierdz', '/logowanie', '/haslo', '/haslo/nowe', '/konto', '/dostep', '/dostep/demo', '/dostep/organizacja', '/zapis/potwierdz', '/zapis/wypisz']) {
    await page.goto(adres);
    // getByText pomija wnętrze <noscript>, także gdy przeglądarka je pokazuje.
    const komunikat = page.locator('noscript p');
    await expect(komunikat, adres).toBeVisible();
    await expect(komunikat, adres).toContainText('Ta strona wymaga JavaScriptu.');
    await expect(page.locator('form'), adres).toBeHidden();
  }
  await kontekst.close();
});

test('strony są dostępne (axe) i mieszczą się na 375, 768 i 1440 px', async ({ page, request }) => {
  const sprawdz = async (adres: string) => {
    for (const width of [375, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const nadmiar = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(nadmiar, `${adres} przy ${width} px`).toBeLessThanOrEqual(0);
    }
    const { violations } = await new AxeBuilder({ page }).analyze();
    const powazne = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(powazne.map((v) => v.id), adres).toEqual([]);
  };
  for (const adres of STRONY) {
    await page.goto(adres);
    await sprawdz(adres);
  }
  const email = nowyAdres();
  await zalozKonto(page, email);
  await sprawdz('/potwierdz');
  await potwierdz(page, await kodZeSkrzynki(request, email));
  await otworzKontoZWyboru(page);
  await expect(page.locator('#dostep')).toBeVisible();
  await przycisk(page, 'Usuń konto').click();
  await sprawdz('/konto');
});
