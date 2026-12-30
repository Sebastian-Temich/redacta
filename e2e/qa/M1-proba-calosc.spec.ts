import { expect, test, type Page } from '@playwright/test';
import { ETYKIETY } from '../../apps/panel/src/ekrany/proba/umowa.ts';
import { akapityPakietu } from '../../apps/panel/src/word/pakiet.ts';
import { otworzWAtrapieWorda } from '../atrapy/word.ts';

// Scenariusz O-1 (W-01) na atrapie Worda: osoba testująca przechodzi całą listę prób z instrukcji.
const PANEL = 'https://localhost:3444/panel/';

test.skip(Boolean(process.env.BASE_URL), 'Ekran jest tylko w trybie deweloperskim, którego nie ma pod BASE_URL.');

interface StanAtrapy {
  akapity: string[];
  kopie: string[];
  komentarze: unknown[];
  zmiany: unknown[];
}

const stanAtrapy = (page: Page) =>
  page.evaluate(() => {
    const { akapity, kopie, komentarze, zmiany } = (globalThis as unknown as { atrapaWorda: StanAtrapy }).atrapaWorda;
    return { akapity, kopie, komentarze, zmiany };
  });

const proba = (page: Page, nazwa: string) => page.getByRole('listitem', { name: nazwa, exact: true });
const tabela = (page: Page) => page.getByRole('textbox', { name: 'Tabela wyników' });

async function wykonaj(page: Page, nazwa: string, pytanie = true) {
  await proba(page, nazwa).getByRole('button', { name: 'Uruchom' }).click();
  if (pytanie) await proba(page, nazwa).getByRole('button', { name: 'Tak' }).click();
  await expect(proba(page, nazwa).getByRole('status')).toContainText('działa:');
}

test('O-1: cała lista prób daje komplet wyników w jednej tabeli, a umowa wraca do stanu sprzed prób', async ({
  page,
  context,
}) => {
  await otworzWAtrapieWorda(page);
  await page.goto(PANEL);
  await page.getByRole('navigation', { name: 'Główna' }).getByRole('link', { name: 'Próba' }).click();
  await expect(proba(page, 'Połączenie z iMakiem')).toBeVisible();
  const przed = await stanAtrapy(page);

  await wykonaj(page, 'Połączenie z iMakiem', false);
  await wykonaj(page, 'Odczyt dokumentu', false);
  await wykonaj(page, 'Przejście do miejsca w tekście');
  await wykonaj(page, 'Podkreślenie');
  await wykonaj(page, 'Wstawienie śledzonej zmiany');
  await wykonaj(page, 'Cofnięcie śledzonej zmiany');
  await wykonaj(page, 'Dodanie komentarza');
  await wykonaj(page, 'Cofnięcie komentarza');
  await wykonaj(page, 'Pobranie pliku PDF z panelu');
  await wykonaj(page, 'Kopia dokumentu z etykietami');

  const po = await stanAtrapy(page);
  expect(po.akapity).toEqual(przed.akapity);
  expect(po.zmiany).toEqual(przed.zmiany);
  expect(po.komentarze).toEqual(przed.komentarze);
  expect(po.kopie).toHaveLength(1);

  // Kopia otwiera się w drugim oknie, z tą samą pamięcią panelu.
  const pakietKopii = po.kopie[0]!;
  const akapityKopii = akapityPakietu(new Uint8Array(Buffer.from(pakietKopii, 'base64')));
  for (const [dana, etykieta] of ETYKIETY) {
    expect(akapityKopii.join('\n')).not.toContain(dana);
    expect(akapityKopii.join('\n')).toContain(etykieta);
  }
  const kopia = await context.newPage();
  await otworzWAtrapieWorda(kopia, { pakiet: pakietKopii, akapity: akapityKopii });
  await kopia.goto(`${PANEL}#/proba`);
  await wykonaj(kopia, 'Przywrócenie danych w kopii');
  const przywrocone = (await stanAtrapy(kopia)).akapity.join('\n');
  for (const [dana, etykieta] of ETYKIETY) {
    expect(przywrocone).toContain(dana);
    expect(przywrocone).not.toContain(etykieta);
  }
  await kopia.close();

  await proba(page, 'Sesja po ponownym uruchomieniu').getByRole('button', { name: 'Uruchom' }).click();
  await expect(proba(page, 'Sesja po ponownym uruchomieniu').getByRole('status')).toContainText('Znacznik zapisany');
  await page.reload();
  await wykonaj(page, 'Sesja po ponownym uruchomieniu');

  const wiersze = (await tabela(page).inputValue()).split('\n').filter((w) => w.startsWith('| Word w przeglądarce |'));
  expect(wiersze).toHaveLength(12);
  for (const wiersz of wiersze) expect(wiersz).toContain('| działa |');
});

test('#86: spóźniona lista zmian i pominięta zamiana nie psują prób 5, 6 i 11', async ({ page }) => {
  const akapit = 'Miejsce próby Redacty. [ORGANIZACJA_1], [OSOBA_1], [EMAIL_1].';
  await otworzWAtrapieWorda(page, {
    akapity: [akapit],
    spoznioneZmiany: 2,
    pominZamiany: { '[OSOBA_1]': 1 },
    spoznionyTekst: 1,
  });
  // Klucz etykiet zapisuje próba 10, tutaj z tego samego okna.
  await page.goto(`${PANEL}#/proba`);
  await wykonaj(page, 'Wstawienie śledzonej zmiany');
  const wstawione = await stanAtrapy(page);
  expect(wstawione.zmiany).toHaveLength(1);
  expect(wstawione.akapity.join().split('Zapis próbny Redacty')).toHaveLength(2);
  await wykonaj(page, 'Cofnięcie śledzonej zmiany');
  expect((await stanAtrapy(page)).akapity).toEqual([akapit]);

  await wykonaj(page, 'Kopia dokumentu z etykietami');
  await wykonaj(page, 'Przywrócenie danych w kopii');
  const [organizacja, osoba, email] = ['[ORGANIZACJA_1]', '[OSOBA_1]', '[EMAIL_1]'].map(
    (etykieta) => ETYKIETY.find(([, e]) => e === etykieta)![0],
  );
  expect((await stanAtrapy(page)).akapity).toEqual([`Miejsce próby Redacty. ${organizacja}, ${osoba}, ${email}.`]);
});

test('O-1: Word bez podkreśleń (WordApi 1.6) dostaje w tabeli kod błędu i zamiennik, a reszta prób działa', async ({
  page,
}) => {
  await otworzWAtrapieWorda(page, { platforma: 'Mac', wordApi: 6 });
  await page.goto(`${PANEL}#/proba`);
  await proba(page, 'Podkreślenie').getByRole('button', { name: 'Uruchom' }).click();
  await expect(proba(page, 'Podkreślenie').getByRole('status')).toContainText('brak_WordApi_1.7');
  await wykonaj(page, 'Przejście do miejsca w tekście');
  await wykonaj(page, 'Wstawienie śledzonej zmiany');
  await expect(tabela(page)).toHaveValue(
    /\| Word na Macu \|.*\| Podkreślenie \| błąd \| brak_WordApi_1\.7: .*\| przejście do miejsca w tekście \|/,
  );
});
