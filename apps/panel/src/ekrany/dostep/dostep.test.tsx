// @vitest-environment happy-dom
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSesja } from '../../sesja/kontekst.ts';
import {
  alarm, EMAIL, kliknij, naglowek, otworz, posprzataj, START, status, udawaneApi, uprawnienia, wrocDoPanelu, zaloguj,
  zalogowany, type UdawaneApi,
} from '../../testy.tsx';
import { ekrany, type Ekran } from '../../ekrany.tsx';
import { AtrapaWorda } from '../../word/atrapa.ts';

let api: UdawaneApi;
beforeEach(() => {
  api = udawaneApi();
  // Sam zegar: przesunięcie daty bez zatrzymywania setTimeout.
  vi.useFakeTimers({ toFake: ['Date'] });
});
afterEach(posprzataj);

const LOGOWANIE = 'Zaloguj się do Redacty';
const POLACZENIE = 'Nie możemy połączyć się z Redactą. Sprawdź internet i spróbuj ponownie.';
const BEZ_POLACZENIA = 'Nie udało się sprawdzić dostępu. Braki nadal możesz sprawdzać. Spróbuj ponownie.';
const DOSTEP = 'GET /api/uprawnienia';
const GODZINA = 60 * 60 * 1000;
const odmowa = (powod: string) => ({ status: 403, tresc: { kod: 'brak_dostepu', powod } });

describe('sesja na komputerze', () => {
  it('W-03/K2: panel uruchomiony ponownie przed upływem 30 dni nie wymaga logowania, a token odnawia się sam', async () => {
    zalogowany(api);
    otworz().zamknij();
    vi.setSystemTime(Date.now() + 29 * 24 * GODZINA);
    api.token = 'inny: poprzedni działał godzinę';
    otworz();
    await naglowek(START);
    expect(api.ile('POST /api/sesja/odnow')).toBe(1);
    expect(api.ile('POST /api/sesja/zaloguj')).toBe(0);
  });

  it('W-03/K3: sesja zakończona po 30 dniach prosi o logowanie', async () => {
    zalogowany(api);
    api.sesjaZyje = false;
    otworz();
    await naglowek(LOGOWANIE);
    expect(screen.queryByRole('link', { name: 'Sprawdź dokument' })).toBeNull();
  });

  it('wyczyszczona pamięć panelu oznacza nowy komputer', async () => {
    zalogowany(api);
    localStorage.clear();
    otworz();
    await zaloguj();
    await naglowek('Potwierdź e-mail');
  });

  it('gdy Word nie pozwala zapisywać danych, logowanie działa do zamknięcia panelu', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('', 'QuotaExceededError');
    });
    otworz();
    await zaloguj();
    await naglowek('Potwierdź e-mail');
    vi.restoreAllMocks();
  });

  it('dwa równoczesne zapytania z tokenem po terminie odnawiają sesję raz', async () => {
    zalogowany(api);
    const wyniki: unknown[] = [];
    const Podwojny = () => {
      const { sesja } = useSesja();
      return (
        <button
          onClick={() => {
            api.token = 'po terminie';
            for (let i = 0; i < 2; i += 1) void sesja.zadanie('GET', '/api/uprawnienia').then((w) => wyniki.push(w));
          }}
        >
          Dwa zapytania
        </button>
      );
    };
    otworz({ ekrany: [{ sciezka: '/', etykieta: 'Start', Widok: Podwojny }] });
    (await screen.findByRole('button', { name: 'Dwa zapytania' })).click();
    await waitFor(() => expect(wyniki).toHaveLength(2));
    expect(api.ile('POST /api/sesja/odnow')).toBe(1);
  });

  it('sesja, która wygasła w trakcie pracy, po zalogowaniu wraca na ten sam ekran', async () => {
    zalogowany(api);
    const lista: [Ekran, ...Ekran[]] = [...ekrany, { sciezka: '/nowy', etykieta: 'Nowy', Widok: () => <h1>Nowy ekran</h1> }];
    window.location.hash = '#/nowy';
    otworz({ ekrany: lista });
    await naglowek('Nowy ekran');
    api.sesjaZyje = false;
    await wrocDoPanelu();
    await zaloguj();
    await naglowek('Nowy ekran');
  });

  it('panele dwóch dokumentów mają wspólną sesję: zalogowanie i wylogowanie w jednym widać w drugim', async () => {
    otworz();
    await naglowek(LOGOWANIE);
    zalogowany(api);
    const zmiana = () =>
      act(async () => void window.dispatchEvent(new StorageEvent('storage', { key: 'partycja-redacta-sesja' })));
    await zmiana();
    await naglowek(START);
    localStorage.removeItem('partycja-redacta-sesja');
    await zmiana();
    await naglowek(LOGOWANIE);
  });
});

describe('odmowa i brak dostępu', () => {
  it.each(['cofniety', 'zablokowana'])('W-03/K4: dostęp %s przy otwartym panelu daje ekran blokady', async (powod) => {
    zalogowany(api);
    otworz();
    await naglowek(START);
    expect(screen.getByRole('link', { name: 'Sprawdź dokument' })).toBeTruthy();
    api.dostep = odmowa(powod) as typeof api.dostep;
    await wrocDoPanelu();
    await naglowek('Dostęp wstrzymany');
    expect(screen.getByText('Dostęp do Redacty jest wstrzymany. Skontaktuj się z ISKT.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Sprawdź dokument' })).toBeNull();

    api.polaczenie = false;
    kliknij('Sprawdź ponownie');
    // Bez internetu nie wraca dostęp zapamiętany przed cofnięciem.
    await naglowek('Brak połączenia');
  });

  it('odmowa z zapytania dowolnego ekranu też zmienia ekran panelu', async () => {
    zalogowany(api);
    const Ekranik = () => {
      const { sesja } = useSesja();
      return <button onClick={() => void sesja.zadanie('GET', '/api/listy?wersja=2').catch(() => {})}>Pobierz</button>;
    };
    otworz({ ekrany: [{ sciezka: '/', etykieta: 'Start', Widok: Ekranik }] });
    const przycisk = await screen.findByRole('button', { name: 'Pobierz' });
    api.dostep = odmowa('cofniety') as typeof api.dostep;
    przycisk.click();
    await naglowek('Dostęp wstrzymany');
  });

  it('konto bez dostępu: gotowa wiadomość, „Sprawdź ponownie” i „Wyloguj”', async () => {
    zalogowany(api);
    api.dostep.tresc = uprawnienia('czeka');
    otworz();
    await naglowek('Konto czeka na dostęp');
    const prosba = screen.getByRole('link', { name: 'Poproś o dostęp' }).getAttribute('href')!;
    expect(prosba).toMatch(/^mailto:redacta@iskt\.example\?subject=/);
    expect(decodeURIComponent(prosba)).toContain(`dla konta ${EMAIL}.`);
    // Wybór dostępu jest w serwisie, więc otwiera się w przeglądarce (W-22).
    expect(screen.getByRole('heading', { level: 2, name: 'Pracujesz samodzielnie?' })).toBeTruthy();
    const demo = screen.getByRole('link', { name: 'Włącz tryb demo w serwisie' });
    expect([demo.getAttribute('href'), demo.getAttribute('target'), demo.className]).toEqual(['/dostep', '_blank', 'odnosnik']);

    kliknij('Sprawdź ponownie');
    await status('Dostęp nie został jeszcze nadany.');
    api.polaczenie = false;
    kliknij('Sprawdź ponownie');
    await status(POLACZENIE);
    kliknij('Wyloguj');
    await alarm(POLACZENIE);
    api.polaczenie = true;
    api.dostep.tresc = uprawnienia('aktywna');
    kliknij('Sprawdź ponownie');
    await naglowek(START);
  });

  it('„Wyloguj” kończy sesję i usuwa ją z komputera, a znacznik komputera zostaje', async () => {
    zalogowany(api);
    api.dostep.tresc = uprawnienia('czeka');
    otworz();
    await naglowek('Konto czeka na dostęp');
    kliknij('Wyloguj');
    await naglowek(LOGOWANIE);
    expect(api.sesjaZyje).toBe(false);
    expect(Object.keys(localStorage)).toEqual(['partycja-redacta-urzadzenie']);
  });

  it('wygasła licencja: data, spokojna treść, „Napisz w sprawie odnowienia” i „Pokaż same braki”', async () => {
    zalogowany(api);
    api.dostep.tresc = uprawnienia('wygasla', { wazna_do: '2026-11-30' });
    otworz();
    await naglowek('Licencja wygasła 30 listopada 2026');
    expect(screen.getByText('Twoje dokumenty i zapisane raporty zostają bez zmian.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Napisz w sprawie odnowienia' }).getAttribute('href')).toMatch(/^mailto:/);
    kliknij('Pokaż same braki');
    const h1 = await naglowek(START);
    await waitFor(() => expect(document.activeElement).toBe(h1));
  });
});

describe('paski', () => {
  it('dostęp pokazowy i zaległa płatność mają stały pasek w role="status", a aktywna licencja nie', async () => {
    zalogowany(api);
    api.dostep.tresc = uprawnienia('probna');
    otworz();
    await naglowek(START);
    await status('Dostęp pokazowy. Używaj tylko dokumentów fikcyjnych.');
    expect(screen.getByText('Dostęp pokazowy')).toBeTruthy();

    api.dostep.tresc = uprawnienia('zalegla_platnosc', { pelny_dostep_do: '2027-01-10' });
    await wrocDoPanelu();
    await status('Minął termin płatności. Pełny dostęp działa do 10 stycznia 2027.');

    api.dostep.tresc = uprawnienia('aktywna');
    await wrocDoPanelu();
    await waitFor(() => expect(document.querySelectorAll('.pasek')).toHaveLength(0));
  });
});

describe('bez połączenia (W-03 R5)', () => {
  it('przez 24 godziny od ostatniej odpowiedzi panel działa z paskiem, a potem już nie', async () => {
    zalogowany(api);
    const panel = otworz();
    await naglowek(START);
    panel.zamknij();
    api.polaczenie = false;

    vi.setSystemTime(Date.now() + 23 * GODZINA);
    const drugi = otworz();
    await naglowek(START);
    await status(BEZ_POLACZENIA);
    drugi.zamknij();

    vi.setSystemTime(Date.now() + 2 * GODZINA);
    otworz();
    await naglowek('Brak połączenia');
    await alarm(POLACZENIE);
    api.polaczenie = true;
    kliknij('Spróbuj ponownie');
    await naglowek(START);
  });

  it('W-20: gdy komputer nie ma internetu, ekran mówi „Brak połączenia z internetem”', async () => {
    zalogowany(api);
    api.polaczenie = false;
    const siec = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    otworz();
    await naglowek('Brak połączenia z internetem');
    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toBeTruthy();
    siec.mockRestore();
  });

  it('po powrocie internetu pasek znika bez udziału użytkownika', async () => {
    zalogowany(api);
    otworz();
    await naglowek(START);
    api.polaczenie = false;
    await wrocDoPanelu();
    await status(BEZ_POLACZENIA);
    api.polaczenie = true;
    await act(async () => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(screen.queryByText(BEZ_POLACZENIA)).toBeNull());
  });

  it('awaria serwera działa tak samo jak brak internetu, a cofnięty zegar nie przedłuża dostępu', async () => {
    zalogowany(api);
    const panel = otworz();
    await naglowek(START);
    panel.zamknij();
    api.zamiast[DOSTEP] = { status: 500, tresc: { kod: 'blad_serwera' } };
    const drugi = otworz();
    await status(BEZ_POLACZENIA);
    drugi.zamknij();
    vi.setSystemTime(Date.now() - 48 * GODZINA);
    otworz();
    await naglowek('Brak połączenia');
  });
});

describe('Word', () => {
  it('W-03/K6: Word bez WordApi 1.6 pokazuje „Za stary Word”, bez wywołań Worda i serwera', async () => {
    zalogowany(api);
    const { word } = otworz({ wordApi: '1.5' });
    await naglowek('Za stary Word');
    expect(
      screen.getByText(
        'Ta wersja Worda nie obsługuje Redacty. Potrzebny jest Microsoft 365 od wersji 2308, Word na Maca od 16.76, Office 2024 albo Word w przeglądarce.',
      ),
    ).toBeTruthy();
    expect(word.wywolania).toEqual([]);
    expect(api.zapytania).toEqual([]);
  });

  it('Word z WordApi 1.6 wystarcza', async () => {
    otworz({ wordApi: '1.6' });
    await naglowek(LOGOWANIE);
  });

  it('ekran próby z W-01 działa bez logowania i bez serwera', async () => {
    window.location.hash = '#/proba';
    otworz();
    await naglowek('Próba możliwości Worda');
    expect(api.zapytania).toEqual([]);
  });
});

describe('#41: Word nie oddaje danych środowiska', () => {
  const BRAK_WORDA = 'Brak połączenia z Wordem';
  const TRESC = 'Nie udało się połączyć z Wordem. Spróbuj ponownie.';
  const PONOW = 'Spróbuj ponownie';
  const odczyt = () => vi.spyOn(AtrapaWorda.prototype, 'srodowisko').mockRejectedValueOnce(new Error('Office'));
  afterEach(() => void vi.restoreAllMocks());

  it('odrzucony odczyt pokazuje komunikat i przycisk zamiast „Sprawdzamy dostęp…”', async () => {
    odczyt();
    otworz();
    await naglowek(BRAK_WORDA);
    await alarm(TRESC);
    expect(screen.getByRole('button', { name: PONOW })).toBeTruthy();
    expect(screen.queryByText('Sprawdzamy dostęp…')).toBeNull();
    expect(api.zapytania).toEqual([]);
  });

  it('udane ponowienie przechodzi do logowania', async () => {
    odczyt();
    otworz();
    await naglowek(BRAK_WORDA);
    kliknij(PONOW);
    await naglowek(LOGOWANIE);
    expect(screen.queryByText(TRESC)).toBeNull();
  });

  it('drugie kliknięcie w trakcie ponowienia nie zaczyna drugiego odczytu', async () => {
    let odrzuc: (blad: Error) => void = () => {};
    const srodowisko = odczyt().mockReturnValueOnce(new Promise((_, nie) => (odrzuc = nie)));
    otworz();
    await naglowek(BRAK_WORDA);
    const przycisk = screen.getByRole('button', { name: PONOW });
    // Dwa kliknięcia przed odświeżeniem ekranu i trzecie po nim.
    act(() => {
      przycisk.click();
      przycisk.click();
    });
    przycisk.click();
    expect(srodowisko).toHaveBeenCalledTimes(2); // otwarcie panelu i jedno ponowienie

    // Nieudane ponowienie zostawia ekran, z którego można spróbować jeszcze raz.
    await act(async () => odrzuc(new Error('Office')));
    await alarm(TRESC);
    kliknij(PONOW);
    await naglowek(LOGOWANIE);
    expect(srodowisko).toHaveBeenCalledTimes(3);
  });
});

it('pierwszy ekran nie zabiera fokusu z dokumentu, a po zmianie ekranu fokus jest na nagłówku', async () => {
  otworz();
  const pierwszy = await naglowek(LOGOWANIE);
  expect(document.activeElement).not.toBe(pierwszy);
  await zaloguj();
  const h1 = await naglowek('Potwierdź e-mail');
  await waitFor(() => expect(document.activeElement).toBe(h1));
});

it('w trakcie sprawdzania widać „Sprawdzamy dostęp…”', async () => {
  zalogowany(api);
  let pusc: (odpowiedz: { status: number; tresc: unknown }) => void = () => {};
  api.zamiast[DOSTEP] = new Promise((ok) => (pusc = ok));
  otworz();
  await status('Sprawdzamy dostęp…');
  pusc({ status: 200, tresc: uprawnienia('aktywna') });
  await naglowek(START);
});
