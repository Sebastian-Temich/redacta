import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

const strony = [
  { sciezka: '/', naglowek: 'Anonimizuj i sprawdzaj dokumenty w Wordzie', pozycja: 'Redacta, strona główna', start: '/' },
  { sciezka: '/iskt/', naglowek: 'Panel ISKT', pozycja: 'Start', start: '/iskt/' },
  { sciezka: '/panel/', naglowek: 'Zaloguj się do Redacty', pozycja: 'Start', start: '/panel/#/' },
];

const serwery = [
  { nazwa: 'zbudowana aplikacja', adres: '' },
  // Drugi serwer z playwright.config.ts: dokładnie to, co uruchamia `pnpm dev`, na innym porcie.
  ...(process.env.BASE_URL ? [] : [{ nazwa: 'pnpm dev', adres: 'https://localhost:3444' }]),
];

for (const { nazwa, adres } of serwery) {
  for (const { sciezka, naglowek, pozycja: nazwaPozycji, start } of strony) {
    test(`${nazwa}: ${sciezka} ma treść i nawigację`, async ({ page, baseURL }) => {
      const cel = new URL(sciezka, adres || baseURL).href;
      expect((await page.goto(cel))?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1, name: naglowek, exact: true })).toBeVisible();

      const pozycja = page.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: nazwaPozycji });
      await expect(pozycja).toHaveAttribute('aria-current', 'page');
      await pozycja.click();
      await expect(page).toHaveURL((url) => {
        const oczekiwany = new URL(start, cel);
        return url.origin === oczekiwany.origin && url.href.replace(/\/$/, '') === oczekiwany.href.replace(/\/$/, '');
      });
      await expect(page.getByRole('heading', { level: 1, name: naglowek, exact: true })).toBeVisible();
    });
  }
}

test('GET /api/health przez HTTPS odpowiada 200 z lokalnej funkcji Supabase', async ({ request, baseURL }) => {
  expect(new URL(baseURL ?? '').protocol).toBe('https:');
  // Pierwsze wywołanie funkcji pobiera jej zależności.
  const odpowiedz = await request.get('/api/health', { timeout: 60_000 });
  expect(odpowiedz.status()).toBe(200);
  expect(await odpowiedz.json()).toEqual({ status: 'ok', usluga: 'redacta-api' });
});

test('ścieżki Supabase Auth, REST i Studio nie są dostępne przez adres aplikacji', async ({ request }) => {
  for (const sciezka of ['/auth/v1/health', '/rest/v1/', '/project/default']) {
    expect((await request.get(sciezka)).status(), sciezka).toBe(404);
  }
});

test('wiadomość z Supabase Auth trafia do lokalnej skrzynki i daje się odczytać', async ({ request }) => {
  const klucz = process.env.SUPABASE_ANON_KEY;
  expect(klucz, 'SUPABASE_ANON_KEY z lokalnego Supabase').toBeTruthy();
  const adres = `przyklad-${randomUUID()}@example.com`;

  const wyslanie = await request.post('http://127.0.0.1:55621/auth/v1/otp', {
    headers: { apikey: klucz! },
    data: { email: adres, create_user: true },
  });
  expect(wyslanie.status()).toBe(200);

  const skrzynka = 'http://127.0.0.1:55624/api/v1';
  let id = '';
  await expect
    .poll(async () => {
      const o = await request.get(`${skrzynka}/search`, { params: { query: `to:${adres}` } });
      const { messages } = (await o.json()) as { messages: { ID: string }[] };
      id = messages[0]?.ID ?? '';
      return messages.length;
    })
    .toBe(1);

  const wiadomosc = (await (await request.get(`${skrzynka}/message/${id}`)).json()) as {
    To: { Address: string }[];
    Text: string;
  };
  expect(wiadomosc.To[0]?.Address).toBe(adres);
  expect(wiadomosc.Text.trim()).not.toBe('');
});
