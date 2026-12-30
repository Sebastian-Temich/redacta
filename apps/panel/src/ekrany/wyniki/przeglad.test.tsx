// @vitest-environment happy-dom
/** Wynik w dwóch częściach: lista szczegółowa i przegląd ogólny (W-18). Reguły przeglądu są o klubie sportowym. */
import type { NoweSprawdzenieWersji2 } from '@redacta/kontrakt';
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { plikDocx, zdanie } from '../../odczyt/plikTestowy.ts';
import {
  gotowy, idz, kliknij, kliknijGotowy, naglowek, opcja, otworz, otworzWybor, posprzataj, przeglad, sprawdzUmowe, status,
  udawaneApi, wDemo, WYNIK, zalogowany, type UdawaneApi,
} from '../../testy.tsx';

let api: UdawaneApi;
beforeEach(() => {
  api = udawaneApi();
  vi.useFakeTimers({ toFake: ['Date'] });
  zalogowany(api);
});
afterEach(posprzataj);

const PRZEGLAD = 'Przegląd RODO i AI Act';
const TRESC = ['Prowadzimy księgę zawodników i spis drużyn.', 'Numer koszulki jest na karcie.', 'Brudnopis.'];
const plik = (...zdania: string[]) => plikDocx(zdania.map(zdanie).join(''));
const umowaKlubu = plik('Umowa powierzenia przetwarzania danych', ...TRESC);
const OPIEKUN = 'Opiekun księgi Nie znaleźliśmy informacji';
const CZAS = 'Czas trzymania księgi Nie znaleźliśmy informacji';
const SYGNALY = ['Numer koszulki Zwróć uwagę', 'Znacznik brudnopisu Zwróć uwagę'];

const czesc = (nazwa: string) => within(screen.getByRole('region', { name: nazwa }));
const punkty = (nazwa: string) => czesc(nazwa).getAllByRole('link').map((l) => l.textContent);
const czesci = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
const zapisy = () =>
  api.zapytania.filter((z) => z.trasa === 'POST /api/sprawdzenia').map((z) => z.tresc as NoweSprawdzenieWersji2);

async function sprawdzOgolnie() {
  await otworzWybor();
  await waitFor(() => opcja('Ogólnie'));
  act(() => opcja('Ogólnie').click());
  await kliknijGotowy('Sprawdź');
  await naglowek(WYNIK);
}

it('W-18/K3, K5: umowa powierzenia ma dwie części bez zastąpionych punktów, a „Ogólnie” sam przegląd z nimi', async () => {
  otworz({ pakiet: umowaKlubu });
  await sprawdzUmowe();
  expect(czesci()).toEqual(['Umowa powierzenia', PRZEGLAD]);
  expect(punkty(PRZEGLAD)).toEqual([CZAS, ...SYGNALY]);
  expect(czesc(PRZEGLAD).getByRole('heading', { level: 3 }).textContent).toBe('Zwróć uwagę: 2');

  await idz('#/');
  await sprawdzOgolnie();
  expect(czesci()).toEqual([PRZEGLAD]);
  expect(punkty(PRZEGLAD)).toEqual([OPIEKUN, CZAS, ...SYGNALY]);
});

it('W-18/K12: długa grupa pokazuje 5 punktów, a „Pokaż wszystkie” resztę', async () => {
  const lista = przeglad();
  if (lista.reguly?.rodzaj !== 'ogolna') throw new Error('przegląd bez reguł');
  const wzor = lista.reguly.punkty.at(-1)!;
  lista.reguly.punkty = Array.from({ length: 7 }, (_, i) => ({ ...wzor, id: `znacznik-${i}`, nazwa: `Znacznik ${i}` }));
  api.listy.listy = [lista];
  otworz({ pakiet: umowaKlubu });
  await sprawdzOgolnie();
  expect(punkty(PRZEGLAD)).toHaveLength(5);
  const przycisk = screen.getByRole('button', { name: /^Pokaż wszystkie/ });
  expect(przycisk.getAttribute('aria-expanded')).toBe('false');
  act(() => przycisk.click());
  expect(przycisk.getAttribute('aria-expanded')).toBe('true');
  expect(punkty(PRZEGLAD)).toHaveLength(7);
});

describe('zapis i licznik', () => {
  it.each([['organizacja', 12], ['demo', 0]] as const)('W-18/K6, K4: dwie listy to jedno sprawdzenie: %s', async (dostep, przed) => {
    if (dostep === 'demo') api.dostep.tresc = wDemo(0);
    const panel = otworz({ pakiet: umowaKlubu });
    await sprawdzUmowe();
    await waitFor(() => expect(api.historia).toHaveLength(2));
    const [a, b] = zapisy();
    expect([a!.lista, b!.lista]).toEqual(['umowa_powierzenia', 'przeglad_ogolny']);
    expect(a!.grupa).toBe(b!.grupa);
    expect(new Set([a!.id, b!.id, a!.grupa]).size).toBe(3);
    expect(b!.wyniki).not.toHaveProperty('przyklad-opiekun');

    // Wstawiony zapis zmienia dokument, a obie części dalej do niego należą.
    await idz('#/szczegol?lista=umowa_powierzenia&punkt=audyt');
    await kliknijGotowy('Wstaw zapis');
    await gotowy('Cofnij');
    expect(new Set(api.historia.map((h) => h.skrot)).size).toBe(1);

    await idz('#/konto');
    await naglowek('Moje konto');
    if (dostep === 'demo') await screen.findByText('Wykorzystano 1 z 5', { selector: 'dd' });
    else await screen.findByText(new RegExp(`\\b${przed + 1}\\b`));
    panel.zamknij();
    window.location.hash = '';

    // Serwer liczy skrót z dokumentu po zmianie; w teście dokument jest ten sam, więc skrót wraca.
    for (const h of api.historia) h.skrot = a!.skrot;
    otworz({ pakiet: umowaKlubu });
    await otworzWybor();
    const sekcja = (await screen.findByRole('heading', { name: 'Poprzednie sprawdzenie tego dokumentu' })).closest('section')!;
    expect(sekcja.textContent).toMatch(/Umowa powierzenia.*Przegląd/s);
    expect(sekcja.textContent).toContain('Czas trzymania księgi');
  });

  it('W-18/K15: gdy nic nie dotyczy dokumentu, zapis nie idzie, a ekran mówi, że to nie jest ocena zgodności', async () => {
    otworz({ pakiet: plik('Zamówienie krzeseł') });
    await sprawdzOgolnie();
    await status('Przegląd ogólny nic nie wskazał.To nie znaczy, że dokument jest zgodny z przepisami.');
    await act(async () => {});
    expect(zapisy()).toEqual([]);
  });

  it('W-18/K15: dokument, w którym są wszystkie informacje, jest zapisany', async () => {
    otworz({ pakiet: plik('Księga zawodników, spis drużyn', 'Opiekunem księgi jest trener.', 'Trzymamy ją do końca sezonu.') });
    await sprawdzOgolnie();
    await waitFor(() => expect(zapisy()).toHaveLength(1));
    expect(zapisy()[0]!.wyniki).toMatchObject({ 'przyklad-opiekun': 'jest', 'przyklad-czas': 'jest' });
  });

  it('lista cofnięta w trakcie: zostaje sam przegląd, już z punktami, które ta lista zastępowała', async () => {
    otworz({ pakiet: umowaKlubu });
    api.pozaLicencja.add('umowa_powierzenia');
    await sprawdzUmowe();
    await status('Lista „Umowa powierzenia” nie jest w Twojej licencji. Zrobiliśmy przegląd ogólny.');
    expect(czesci()).toEqual([PRZEGLAD]);
    expect(punkty(PRZEGLAD)).toContain(OPIEKUN);
    await waitFor(() => expect(api.historia).toHaveLength(1));
    expect(api.historia[0]!.wyniki).toHaveProperty('przyklad-opiekun', 'brak');
    expect(screen.getAllByRole('alert').map((a) => a.textContent).join('')).toBe('');
  });
});

describe('W-18/K7: punkt „Zwróć uwagę”', () => {
  const otworzSygnal = async (nazwa = 'Numer koszulki') => {
    const panel = otworz({ pakiet: umowaKlubu });
    await sprawdzOgolnie();
    await waitFor(() => expect(api.historia).toHaveLength(1));
    await idz(screen.getByRole('link', { name: new RegExp(`^${nazwa}`) }).getAttribute('href')!);
    await naglowek(nazwa);
    return panel;
  };

  it('pokazuje fragment i pytanie, przechodzi do niego w dokumencie i nie ma wzoru', async () => {
    const { word } = await otworzSygnal();
    expect(document.querySelector('mark')!.textContent).toBe('Numer koszulki');
    expect(screen.getByText('Czy numer koszulki jest w tym dokumencie potrzebny?')).toBeTruthy();
    await status('Zaznaczyliśmy ten fragment w dokumencie.');
    expect(word.zaznaczenie).toBe('Numer koszulki');
    expect(screen.queryByText('Proponowany zapis')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Wstaw zapis' })).toBeNull();
    expect(api.zapytania.some((z) => z.trasa.includes('/api/wzory/'))).toBe(false);
  });

  it('można dodać komentarz z podpisem Redacty', async () => {
    const { word } = await otworzSygnal();
    await kliknijGotowy('Dodaj komentarz');
    await gotowy('Cofnij');
    expect(word.komentarze[0]).toMatch(/^Redacta: Numer koszulki\./);
    await waitFor(() => expect(api.historia[0]!.decyzje).toEqual({ 'przyklad-koszulka': { decyzja: 'komentarz', powod: null } }));
  });

  it.each([['Treść wystarcza', 'sprawdzone'], ['Pomiń', 'pominieto']])('„%s” zapisuje się bez pytania o powód', async (przycisk, decyzja) => {
    await otworzSygnal();
    await gotowy(przycisk);
    kliknij(przycisk);
    await waitFor(() => expect(api.historia[0]!.decyzje).toEqual({ 'przyklad-koszulka': { decyzja, powod: null } }));
  });
});
