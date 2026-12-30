// @vitest-environment happy-dom
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  akapit, plikDocx, poleTekstowe, stopka, ukryte, usuniete, wstawione, ZALACZNIK, zdanie,
} from '../../odczyt/plikTestowy.ts';
import {
  alarm, kliknij, naglowek, otworz, paczkaList, posprzataj, status, udawaneApi, wrocDoPanelu, zalogowany, type UdawaneApi,
} from '../../testy.tsx';
import { liczbaPunktow, ostrzezenie } from './teksty.ts';

let api: UdawaneApi;
beforeEach(() => {
  api = udawaneApi();
  vi.useFakeTimers({ toFake: ['Date'] });
  zalogowany(api);
});
afterEach(() => {
  posprzataj();
  vi.restoreAllMocks();
});

const START = 'Co sprawdzić w tym dokumencie?';
const LISTY = 'GET /api/listy';
const FRAZA = 'fraza kontrolna Redacty';
const UMOWA = zdanie('Umowa powierzenia przetwarzania danych');
const umowa = plikDocx(UMOWA + zdanie(FRAZA));
const najem = plikDocx(zdanie('Umowa najmu sali'));

const opcja = (nazwa: RegExp) => screen.findByRole<HTMLInputElement>('radio', { name: nazwa });
const POWIERZENIE = /^Umowa powierzenia/;
const zaznaczona = async (nazwa: RegExp) => {
  const o = await opcja(nazwa);
  await waitFor(() => expect(o.checked).toBe(true));
};
/** Ekran wyniku na liście w podanej wersji. */
async function odczytany(wersja: string) {
  await screen.findByRole('group', { name: 'Pokaż wyniki' });
  expect(window.location.hash).toBe('#/wyniki');
  expect(screen.getByText(/^Lista „Umowa powierzenia”/).textContent).toContain(`wersja ${wersja}, stan prawny na 1 stycznia 2026.`);
}

async function otworzStart(pakiet = umowa) {
  const panel = otworz({ pakiet });
  await naglowek(START);
  await opcja(POWIERZENIE);
  return panel;
}

describe('wybór listy', () => {
  it('W-07/K3: umowa powierzenia ma zaznaczoną listę z nazwą i wersją z API, a dwie następne mają „Wkrótce”', async () => {
    api.listy = paczkaList('3.7', { nazwa: 'Umowa powierzenia (nazwa z API)' });
    await otworzStart();
    await zaznaczona(/^Umowa powierzenia \(nazwa z API\) Art\. 28 RODO, 12 punktów, wersja 3\.7$/);
    for (const nazwa of [/^Klauzula informacyjna .*Wkrótce$/, /^Polityka korzystania z AI .*Wkrótce$/]) {
      expect((await opcja(nazwa)).disabled).toBe(true);
    }
    expect(screen.getByRole('radiogroup', { name: 'Listy kontrolne' })).toBeTruthy();
    expect(screen.getByText('Dokument zostaje na Twoim komputerze.')).toBeTruthy();
    expect(screen.queryByText(/nie wygląda na umowę/)).toBeNull();
  });

  it('R3: inny dokument nie ma zaznaczonej listy, ale można go sprawdzić', async () => {
    await otworzStart(najem);
    await status('Ten dokument nie wygląda na umowę powierzenia. Możesz sprawdzić go mimo to.');
    expect((await opcja(POWIERZENIE)).checked).toBe(false);
    kliknij('Sprawdź dokument');
    await alarm('Wybierz listę.');
    act(() => screen.getByRole('radio', { name: POWIERZENIE }).click());
    await zaznaczona(POWIERZENIE);
    kliknij('Sprawdź dokument');
    await odczytany('1.0');
  });

  it('W-06: lista bez obowiązującej wersji znika z wyboru, a panel mówi dlaczego', async () => {
    api.listy = paczkaList(null);
    otworz({ pakiet: umowa });
    expect(await screen.findByText(/^Lista „Umowa powierzenia” jest teraz niedostępna, bo żadna jej wersja/)).toBeTruthy();
    expect(screen.queryByRole('radio', { name: POWIERZENIE })).toBeNull();
    kliknij('Sprawdź dokument');
    await alarm('Wybierz listę.');
  });

  it('W-06/R7: liczba punktów nie obejmuje punktu, którego przepis jeszcze nie obowiązuje', async () => {
    const [punkt] = paczkaList('1.0').listy[0]!.reguly!.punkty;
    api.listy = paczkaList('1.0', { od: { [punkt!.id]: '2099-01-01' } });
    await otworzStart();
    await opcja(/11 punktów/);
  });
});

describe('wersje i brak sieci', () => {
  it('W-06/K4, K5: po powrocie do panelu jest nowa wersja, a po jej wycofaniu poprzednia', async () => {
    await otworzStart();
    await opcja(/wersja 1\.0$/);
    api.listy = paczkaList('1.1');
    await wrocDoPanelu();
    await opcja(/wersja 1\.1$/);
    api.listy = paczkaList('1.0');
    await wrocDoPanelu();
    await opcja(/wersja 1\.0$/);
  });

  it('W-06/K4: rozpoczęte sprawdzenie kończy się na wersji, od której się zaczęło', async () => {
    const { word } = await otworzStart();
    await zaznaczona(POWIERZENIE);
    let oddaj: (pakiet: Uint8Array) => void = () => {};
    word.pobierzPakiet = () => new Promise((ok) => (oddaj = ok));
    kliknij('Sprawdź dokument');
    await status('Czytamy dokument…');
    api.listy = paczkaList('1.1');
    await wrocDoPanelu();
    await opcja(/wersja 1\.1$/);
    await act(async () => oddaj(umowa));
    await odczytany('1.0');
  });

  it('niezmienione reguły przychodzą jako 304, a bez sieci działają z pamięci do 24 godzin', async () => {
    const panel = await otworzStart();
    panel.zamknij();
    const drugi = await otworzStart();
    await opcja(/wersja 1\.0$/);
    expect(api.odpowiedzi.filter((o) => o.startsWith(LISTY))).toEqual([`${LISTY} 200`, `${LISTY} 304`]);
    drugi.zamknij();
    vi.setSystemTime(Date.now() + 23 * 60 * 60 * 1000);
    // Dostęp z pamięci liczy się od ostatniej odpowiedzi serwera, tak samo jak reguły.
    api.polaczenie = false;
    const trzeci = await otworzStart();
    await zaznaczona(POWIERZENIE);
    kliknij('Sprawdź dokument');
    await odczytany('1.0');
    trzeci.zamknij();
  });

  it('gdy serwer nie oddał list albo oddał złe, można spróbować ponownie', async () => {
    const zla = structuredClone(paczkaList('1.0')) as unknown as { listy: { reguly: { punkty: { warunek?: string }[] } }[] };
    zla.listy[0]!.reguly.punkty[0]!.warunek = 'nie powinien wyjść z serwera';
    for (const o of [{ status: 500, tresc: { kod: 'blad_serwera' } }, { status: 200, tresc: zla }]) {
      api.zamiast[LISTY] = o;
      const panel = otworz({ pakiet: umowa });
      await alarm('Nie udało się wczytać listy. Spróbuj ponownie.');
      delete api.zamiast[LISTY];
      kliknij('Spróbuj ponownie');
      await zaznaczona(POWIERZENIE);
      panel.zamknij();
      localStorage.removeItem('partycja-redacta-listy');
    }
  });

  it('W-04/K7: odmowa przy pobieraniu list zmienia ekran i usuwa reguły z komputera', async () => {
    await otworzStart();
    await waitFor(() => expect(localStorage.getItem('partycja-redacta-listy')).not.toBeNull());
    api.zamiast[LISTY] = { status: 403, tresc: { kod: 'brak_dostepu', powod: 'cofniety' } };
    await wrocDoPanelu();
    await naglowek('Dostęp wstrzymany');
    expect(localStorage.getItem('partycja-redacta-listy')).toBeNull();
  });
});

describe('ostrzeżenia i stany odczytu', () => {
  it('W-07/K2: ostrzeżenie wymienia śledzone zmiany, pola tekstowe, ukryty tekst i załączniki przed sprawdzeniem', async () => {
    await otworzStart(plikDocx(UMOWA + wstawione('a') + usuniete('b') + poleTekstowe('c') + ukryte('d'), ZALACZNIK));
    const tytul = await screen.findByRole('heading', { level: 2, name: /Ten dokument ma/ });
    expect(tytul.textContent).toContain('Ten dokument ma śledzone zmiany, pola tekstowe, ukryty tekst i załączniki');
    expect(tytul.closest('[role=status]')).not.toBeNull();
    expect(screen.queryByText('Czego nie sprawdzimy')).toBeNull();
  });

  it('treść ostrzeżenia o śledzonych zmianach jest z karty, a uszkodzona część jest wymieniona', () => {
    const zero = { zmiany: 0, pola: 0, ukryty: 0, zalaczniki: 0, nieodczytane: [] };
    expect(ostrzezenie({ ...zero, zmiany: 3 })).toEqual({
      tytul: 'Ten dokument ma śledzone zmiany',
      tresc: 'Nie sprawdzimy ich treści. Zatwierdź je na karcie „Recenzja” albo sprawdź dokument bez nich.',
    });
    expect(ostrzezenie({ ...zero, zalaczniki: 1 })?.tresc).toBe('Nie sprawdzimy ich treści.');
    expect(ostrzezenie({ ...zero, nieodczytane: ['naglowek', 'stopka'] })?.tresc).toBe('Nie udało się odczytać: nagłówki i stopki.');
    expect(ostrzezenie(zero)).toBeUndefined();
    expect(ostrzezenie({ ...zero, zmiany: 3 }, true)?.tresc).toBe(
      'Nie sprawdziliśmy ich treści. Zatwierdź je na karcie „Recenzja” i sprawdź dokument ponownie.',
    );
    expect([1, 2, 5, 12, 22].map(liczbaPunktow)).toEqual(['1 punkt', '2 punkty', '5 punktów', '12 punktów', '22 punkty']);
  });

  it('zwykły dokument pokazuje „Czego nie sprawdzimy”, a pusty mówi, że jest pusty', async () => {
    await otworzStart(plikDocx(akapit('')));
    expect(screen.getByRole('heading', { level: 2, name: 'Czego nie sprawdzimy' })).toBeTruthy();
    act(() => screen.getByRole('radio', { name: POWIERZENIE }).click());
    kliknij('Sprawdź dokument');
    await alarm('Ten dokument jest pusty. Otwórz umowę albo wklej tekst.');
    expect(screen.queryByText(/nie wygląda na umowę/)).toBeNull();
  });

  it('W-07/K4: dokument ponad limit pokazuje limit i pozwala sprawdzić zaznaczenie', async () => {
    const { word } = await otworzStart(plikDocx(UMOWA + zdanie('a'.repeat(180_000))));
    await zaznaczona(POWIERZENIE);
    expect(screen.queryByRole('button', { name: 'Sprawdź zaznaczenie' })).toBeNull();
    kliknij('Sprawdź dokument');
    await alarm('Dokument jest za długi. Sprawdzamy do 60 stron. Zaznacz fragment i wybierz „Sprawdź zaznaczenie”.');
    kliknij('Sprawdź zaznaczenie');
    await alarm('Zaznacz dłuższy fragment.');
    word.zaznaczenie = 'Zapis umowy. '.repeat(20);
    kliknij('Sprawdź zaznaczenie');
    await odczytany('1.0');
    expect(screen.getByRole('heading', { level: 2, name: /Sprawdziliśmy tylko zaznaczenie/ })).toBeTruthy();
    expect(
      screen.getByText('Tekst wstawiony w śledzonych zmianach i tekst ukryty w zaznaczeniu też mógł zostać sprawdzony.'),
    ).toBeTruthy();
  });

  it('zmiana listy czyści poprzednie sprawdzenie, a samo wejście na ekran startowy go nie gubi', async () => {
    api.listy.listy.push({ ...paczkaList('2.0').listy[0]!, id: 'druga_lista', nazwa: 'Druga lista' });
    await otworzStart();
    await zaznaczona(POWIERZENIE);
    kliknij('Sprawdź dokument');
    await odczytany('1.0');
    const przejdz = (adres: string) => act(async () => void (window.location.hash = adres));
    await przejdz('#/');
    await opcja(/^Druga lista/);
    await przejdz('#/wyniki');
    await odczytany('1.0');
    await przejdz('#/');
    const druga = await opcja(/^Druga lista/);
    act(() => druga.click());
    await przejdz('#/wyniki');
    await naglowek(START);
  });

  it('osoba, która w trakcie odczytu przeszła na inny ekran, nie jest zabierana do wyniku', async () => {
    const { word } = await otworzStart();
    await zaznaczona(POWIERZENIE);
    let oddaj: (pakiet: Uint8Array) => void = () => {};
    word.pobierzPakiet = () => new Promise((ok) => (oddaj = ok));
    kliknij('Sprawdź dokument');
    await status('Czytamy dokument…');
    await act(async () => void (window.location.hash = '#/proba'));
    await act(async () => oddaj(umowa));
    await naglowek('Próba możliwości Worda');
    expect(window.location.hash).toBe('#/proba');
  });

  it('W-07/K4: uszkodzony plik i błąd Worda dają komunikat, a następna próba działa', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { word } = await otworzStart();
    await zaznaczona(POWIERZENIE);
    const dobry = word.pobierzPakiet;
    word.pobierzPakiet = () => Promise.resolve(umowa.slice(0, 100));
    kliknij('Sprawdź dokument');
    await alarm('Nie udało się odczytać dokumentu. Zapisz go, otwórz ponownie i spróbuj jeszcze raz.');
    word.pobierzPakiet = dobry;
    kliknij('Sprawdź dokument');
    await odczytany('1.0');
  });

  it('W-07/K5: po odczycie frazy z dokumentu nie ma w zapytaniach, pamięci przeglądarki ani na ekranie', async () => {
    await otworzStart(plikDocx(UMOWA + zdanie(FRAZA), { 'word/footer1.xml': stopka(FRAZA) }));
    await zaznaczona(POWIERZENIE);
    kliknij('Sprawdź dokument');
    await odczytany('1.0');
    expect(JSON.stringify(api.zapytania)).not.toContain(FRAZA);
    expect(JSON.stringify(Object.entries(localStorage))).not.toContain(FRAZA);
    expect(document.body.textContent).not.toContain(FRAZA);
  });

  it('podwójne kliknięcie „Sprawdź dokument” czyta dokument raz', async () => {
    const { word } = await otworzStart();
    await zaznaczona(POWIERZENIE);
    const przed = word.wywolania.length;
    kliknij('Sprawdź dokument');
    kliknij('Sprawdź dokument');
    await odczytany('1.0');
    expect(word.wywolania.length - przed).toBe(1);
  });
});
