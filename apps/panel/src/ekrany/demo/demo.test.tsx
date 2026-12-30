// @vitest-environment happy-dom
/** Demo osoby w panelu: start przed szukaniem, licznik i ekran końca (W-22). */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { plikDocx, zdanie } from '../../odczyt/plikTestowy.ts';
import {
  alarm, EMAIL, idz, kliknij, kliknijGotowy, najem, naglowek, otworz, otworzWybor, posprzataj, przejdzDoTresci, START, status,
  udawaneApi, uprawnienia, wDemo, WYNIK, wrocDoPanelu, zalogowany, zaznaczone, type UdawaneApi,
} from '../../testy.tsx';

const KONIEC = 'Wykorzystano 5 z 5 sprawdzeń';
const TRASA_STARTU = 'POST /api/sprawdzenia/start';
const TRASA_ZAPISU = 'POST /api/sprawdzenia';
const AWARIA = 'Nie udało się połączyć z serwisem. Spróbuj ponownie za chwilę.';
const pasek = (n: number) => `Tryb demo. Używaj tylko dokumentów fikcyjnych. Wykorzystano ${n} z 5`;
const umowa = plikDocx(zdanie('Umowa powierzenia przetwarzania danych'));

let api: UdawaneApi;
beforeEach(() => {
  api = udawaneApi();
  vi.useFakeTimers({ toFake: ['Date'] });
  zalogowany(api);
  api.dostep.tresc = wDemo(0);
});
afterEach(() => {
  posprzataj();
  vi.restoreAllMocks();
});

async function doWyboru() {
  await otworzWybor();
  await zaznaczone('Szczegółowo');
}
async function otworzGotowy() {
  const panel = otworz({ pakiet: umowa });
  await doWyboru();
  return panel;
}
const wynik = () => naglowek(WYNIK);
const wyslane = (trasa: string) =>
  api.zapytania.filter((z) => z.trasa === trasa).map((z) => z.tresc as { id: string; grupa?: string });
const wykorzystane = () => (api.dostep.tresc as { demo: { wykorzystane: number } }).demo.wykorzystane;

describe('licznik', () => {
  it('start idzie przed wynikiem z tym samym id co grupa zapisu, a zmianę licznika ogłasza stały obszar aria-live', async () => {
    otworz({ pakiet: umowa });
    await naglowek(START);
    await status(pasek(0));
    expect(screen.getByText('Tryb demo', { selector: 'dd' })).toBeTruthy();
    const obszar = screen.getByText(/^Tryb demo\. Używaj/).closest('[aria-live="polite"]')!;
    expect(obszar.getAttribute('role')).toBe('status');

    await doWyboru();
    kliknij('Sprawdź');
    await wynik();
    await waitFor(() => expect(wyslane(TRASA_ZAPISU)).toHaveLength(1));
    const trasy = api.zapytania.map((z) => z.trasa);
    expect(trasy.indexOf(TRASA_STARTU)).toBeLessThan(trasy.indexOf(TRASA_ZAPISU));
    const [start] = wyslane(TRASA_STARTU);
    expect(start).toEqual({ id: wyslane(TRASA_ZAPISU)[0]!.grupa, lista: 'umowa_powierzenia' });
    expect(wykorzystane()).toBe(1);
    // Ten sam element na następnym ekranie, więc czytnik przeczyta nową treść.
    expect(obszar.isConnected).toBe(true);
    expect(obszar.textContent).toBe(pasek(1));
  });

  it('„Moje konto” pokazuje licznik i przypomnienie, bez wierszy i czynności licencji organizacji', async () => {
    api.dostep.tresc = wDemo(3);
    await otworzGotowy();
    await idz('#/konto');
    await naglowek('Moje konto');
    await screen.findByRole('heading', { level: 2, name: 'Zmiany w listach' });
    await status(pasek(3));
    const wiersze = [...document.querySelectorAll('dl > div')].map((w) => [...w.children].map((e) => e.textContent));
    expect(wiersze).toEqual([['Status', 'Tryb demo'], ['Sprawdzenia', 'Wykorzystano 3 z 5']]);
    expect(screen.getByText('Dostęp dla osób pracujących samodzielnie jest w przygotowaniu.')).toBeTruthy();
    expect(screen.queryByText('Zmiana licencji lub osób')).toBeNull();
  });
});

describe('W-22/K4: co się nie liczy', () => {
  it('nieudany odczyt i pusty dokument nie wołają startu', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { word } = await otworzGotowy();
    word.pobierzPakiet = () => Promise.resolve(umowa.slice(0, 100));
    kliknij('Sprawdź');
    await alarm('Nie udało się odczytać dokumentu. Zapisz go, otwórz ponownie i spróbuj jeszcze raz.');
    word.pobierzPakiet = () => Promise.resolve(plikDocx(''));
    kliknij('Sprawdź');
    await alarm('Ten dokument jest pusty. Otwórz dokument albo wklej tekst.');
    expect(api.ile(TRASA_STARTU)).toBe(0);
    await status(pasek(0));
  });

  it('po utraconej odpowiedzi ponowienie idzie z tym samym id, a licznik rośnie raz', async () => {
    await otworzGotowy();
    api.utracona = TRASA_STARTU;
    kliknij('Sprawdź');
    await alarm(AWARIA);
    expect(window.location.hash).not.toBe('#/wyniki');
    // Wyjście z ekranu między próbami nie gubi identyfikatora.
    await idz('#/konto');
    await naglowek('Moje konto');
    await idz('#/');
    await doWyboru();
    api.utracona = '';
    await kliknijGotowy('Sprawdź');
    await wynik();
    const [pierwszy, drugi] = wyslane(TRASA_STARTU);
    expect(drugi).toEqual(pierwszy);
    await status(pasek(1));
    expect(wykorzystane()).toBe(1);

    // Następne sprawdzenie ma już nowy identyfikator.
    await idz('#/');
    await doWyboru();
    await kliknijGotowy('Sprawdź');
    await wynik();
    await status(pasek(2));
    expect(wyslane(TRASA_STARTU)[2]!.id).not.toBe(pierwszy!.id);
  });

  it('bez połączenia i po 5xx demo nie sprawdza dokumentu, a licznik stoi', async () => {
    await otworzGotowy();
    api.zamiast[TRASA_STARTU] = { status: 500, tresc: { kod: 'blad_serwera' } };
    kliknij('Sprawdź');
    await alarm(AWARIA);
    await status(pasek(0));
    api.polaczenie = false;
    await wrocDoPanelu();
    await status(`${pasek(0)}Nie udało się sprawdzić dostępu. Spróbuj ponownie.`);
    await kliknijGotowy('Sprawdź');
    await alarm(AWARIA);
    expect(wyslane(TRASA_ZAPISU)).toEqual([]);
  });

  it('W-18: lista, której serwer już odmawia, nie zużywa sprawdzenia dwa razy, a przegląd działa', async () => {
    await otworzGotowy();
    api.pozaLicencja.add('umowa_powierzenia');
    kliknij('Sprawdź');
    await wynik();
    await status('Lista „Umowa powierzenia” nie jest w Twojej licencji. Zrobiliśmy przegląd ogólny.');
    expect(wyslane(TRASA_STARTU)).toMatchObject([{ lista: 'umowa_powierzenia' }, { lista: 'przeglad_ogolny' }]);
    expect(wykorzystane()).toBe(1);
  });
});

describe('W-22/K5: koniec demo', () => {
  it('szóste „Sprawdź” otwiera ekran końca, a ostatni wynik, wzór, decyzja i raport działają', async () => {
    api.dostep.tresc = wDemo(4);
    await otworzGotowy();
    kliknij('Sprawdź');
    await wynik();
    await status(pasek(5));

    await idz('#/');
    await doWyboru();
    const przewin = vi.spyOn(window, 'scrollTo');
    await kliknijGotowy('Sprawdź');
    const h1 = await naglowek(KONIEC);
    expect(window.location.hash).toBe('#/koniec-demo');
    await waitFor(() => expect(document.activeElement).toBe(h1));
    expect(przewin).toHaveBeenCalledWith(0, 0);
    expect(screen.getByText('To był ostatni dokument w trybie demo. Zapisane raporty zostają u Ciebie.')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Co dalej?' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Powiadom mnie' })).toBeTruthy();
    await przejdzDoTresci();
    expect(api.historia).toHaveLength(1);

    const powrot = within(screen.getByRole('main')).getByRole('link', { name: 'Wszystkie wyniki' });
    await idz(powrot.getAttribute('href')!);
    await wynik();
    await idz('#/szczegol?punkt=audyt');
    await naglowek('Prawo do audytu');
    await kliknijGotowy('Dodaj komentarz');
    await waitFor(() => expect(api.historia[0]!.decyzje.audyt?.decyzja).toBe('komentarz'));
    expect(api.odpowiedzi.some((o) => /^GET \/api\/wzory\/audyt.* 200$/.test(o))).toBe(true);
    await idz('#/raport');
    await naglowek('Raport ze sprawdzenia');
    expect(screen.getByRole('button', { name: 'Zapisz PDF' })).toBeTruthy();
  });

  it('przy wykorzystanym limicie zmiana listy nie kasuje ostatniego wyniku', async () => {
    api.dostep.tresc = wDemo(4);
    api.listy.listy.push(najem());
    await otworzGotowy();
    kliknij('Sprawdź');
    await wynik();
    await idz('#/wybor');
    await zaznaczone('Szczegółowo');
    fireEvent.change(screen.getByLabelText('Rodzaj dokumentu'), { target: { value: 'lista_najmu' } });
    await idz('#/wyniki');
    await wynik();
  });

  it('adres ekranu końca przy wolnych sprawdzeniach i w organizacji prowadzi na start', async () => {
    for (const dostep of [wDemo(4), uprawnienia('aktywna')]) {
      api.dostep.tresc = dostep;
      window.location.hash = '#/koniec-demo';
      const panel = otworz({ pakiet: umowa });
      await naglowek(START);
      panel.zamknij();
    }
  });
});

describe('W-24/K6: „Powiadom mnie” na ekranie końca', () => {
  const TRASA = 'POST /api/zapisy/moje';
  const NAPISZEMY = `Napiszemy na ${EMAIL}`;
  async function otworzKoniec() {
    api.dostep.tresc = wDemo(5);
    window.location.hash = '#/koniec-demo';
    const panel = otworz({ pakiet: umowa });
    await naglowek(KONIEC);
    return panel;
  }

  it('zapisuje raz, zmienia przycisk w „Napiszemy na” i adres, a po ponownym otwarciu to pamięta', async () => {
    const panel = await otworzKoniec();
    kliknij('Powiadom mnie');
    kliknij('Zapisujemy…');
    await status(NAPISZEMY);
    expect(screen.queryByRole('button', { name: 'Powiadom mnie' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByText(NAPISZEMY));
    expect(api.zapytania.filter((z) => z.trasa === TRASA).map((z) => z.tresc)).toEqual([{ strona: 'word' }]);
    panel.zamknij();
    await otworzKoniec();
    await status(NAPISZEMY);
    expect(api.ile(TRASA)).toBe(1);
  });

  it('fokus jest na wyniku już w chwili, gdy przycisk znika', async () => {
    await otworzKoniec();
    const fokus: (Element | null)[] = [];
    const obserwator = new MutationObserver(() => {
      if (screen.queryByText(NAPISZEMY)) fokus.push(document.activeElement);
    });
    obserwator.observe(document.body, { childList: true, subtree: true, characterData: true });
    kliknij('Powiadom mnie');
    await status(NAPISZEMY);
    obserwator.disconnect();
    expect(fokus[0]).toBe(screen.getByText(NAPISZEMY));
  });

  it('fokus przechodzi na wynik także wtedy, gdy odczyt zapisu wyprzedzi odpowiedź na kliknięcie', async () => {
    let odczyt: (o: { status: number; tresc: unknown }) => void = () => {};
    let zapis = odczyt;
    api.zamiast['GET /api/zapisy/moje'] = new Promise((ok) => (odczyt = ok));
    api.zamiast[TRASA] = new Promise((ok) => (zapis = ok));
    await otworzKoniec();
    kliknij('Powiadom mnie');
    await waitFor(() => expect(api.ile(TRASA)).toBe(1));
    const tak = { status: 200, tresc: { zapisany: true } };
    odczyt(tak);
    await status(NAPISZEMY);
    await act(async () => zapis(tak));
    expect(document.activeElement).toBe(screen.getByText(NAPISZEMY));
  });

  it('po awarii zostaje przycisk, którym można spróbować ponownie', async () => {
    await otworzKoniec();
    api.zamiast[TRASA] = { status: 500, tresc: { kod: 'blad_serwera' } };
    kliknij('Powiadom mnie');
    await alarm('Nie możemy połączyć się z Redactą. Sprawdź internet i spróbuj ponownie.');
    delete api.zamiast[TRASA];
    await kliknijGotowy('Powiadom mnie');
    await status(NAPISZEMY);
  });
});

describe('dostęp organizacji', () => {
  it('sprawdza bez startu, paska i licznika', async () => {
    api.dostep.tresc = uprawnienia('aktywna');
    await otworzGotowy();
    kliknij('Sprawdź');
    await wynik();
    await waitFor(() => expect(wyslane(TRASA_ZAPISU)).toHaveLength(1));
    expect(api.ile(TRASA_STARTU)).toBe(0);
    expect(document.body.textContent).not.toMatch(/demo|Wykorzystano/);
  });

  it('zapis odrzucony przez limit mówi dlaczego i nie proponuje ponowienia', async () => {
    api.dostep.tresc = uprawnienia('aktywna');
    api.zamiast[TRASA_ZAPISU] = { status: 403, tresc: { kod: 'limit_demo' } };
    await otworzGotowy();
    kliknij('Sprawdź');
    await wynik();
    await alarm('Limit sprawdzeń w trybie demo jest wykorzystany, więc nie zapisaliśmy tego sprawdzenia.');
    expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).toBeNull();
  });

  it('osoba z demo przypisana w trakcie do organizacji sprawdza bez limitu, a pasek demo znika', async () => {
    api.dostep.tresc = wDemo(5);
    await otworzGotowy();
    await status(pasek(5));
    api.dostep.tresc = uprawnienia('aktywna');
    kliknij('Sprawdź');
    await wynik();
    await waitFor(() => expect(document.querySelectorAll('.pasek')).toHaveLength(0));
  });
});
