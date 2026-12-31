// @vitest-environment happy-dom
/** #111: strony pokazują od razu ostatnie dane, a zapytania się nie powtarzają. */
import type {
  ListaKontrolna, OrganizacjaNaLiscie, OrganizacjaSzczegoly, RolaIskt, UmowaTestowaNaLiscie, WersjaListy,
} from '@redacta/kontrakt';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pobierz, zapamietane, zapomnijDane } from './pamiec.ts';
import { ADMINISTRATOR, ID, kliknij, organizacja, otworz, posprzataj, wpisz, type Trasy } from './testy.tsx';

afterEach(posprzataj);

const KLIENCI = 'GET /api/admin/organizacje';
const KLIENT = `GET /api/admin/organizacje/${ID}`;
const LISTY = 'GET /api/redakcja/listy';
const klient = (nazwa: string): OrganizacjaNaLiscie => ({
  id: ID, nazwa, typ: 'samorzad', jednostki: 1, stanowiska: 3, osoby: 1, stan: 'szkic', wazna_do: null, demo: null,
});
const menu = (name: string) =>
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Główna' })).getByRole('link', { name }));
const naglowek = (name: string) => screen.findByRole('heading', { level: 1, name });
const przycisk = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const wartosc = (etykieta: string) => (screen.getByLabelText(etykieta) as HTMLInputElement).value;
const jako = (...role: RolaIskt[]) => ({ stan: { ...ADMINISTRATOR, role } });
/** Kilka obrotów pętli zdarzeń: tyle, ile trzeba, żeby niechciana odpowiedź zdążyła coś zmienić. */
const chwila = () => act(() => new Promise((ok) => setTimeout(ok, 30)));

/** API z bieżących `dane`. Po `wstrzymaj` odpowiedź ma treść z chwili zapytania, ale czeka na `zwolnij`. */
function api(dane: Record<string, unknown>) {
  const czekaja = new Map<string, (() => void)[]>();
  const wstrzymane = new Set<string>();
  const trasy: Trasy = Object.fromEntries(Object.keys(dane).map((trasa) => [trasa, async () => {
    const tresc = dane[trasa];
    if (wstrzymane.has(trasa)) await new Promise<void>((ok) => czekaja.set(trasa, [...(czekaja.get(trasa) ?? []), ok]));
    return { status: 200, tresc };
  }]));
  return {
    dane, trasy,
    wstrzymaj: (...ktore: string[]) => ktore.forEach((t) => wstrzymane.add(t)),
    czekaNa: (trasa: string) => waitFor(() => expect(czekaja.has(trasa)).toBe(true)),
    zwolnij: (trasa: string) => {
      wstrzymane.delete(trasa);
      czekaja.get(trasa)?.forEach((ok) => ok());
      czekaja.delete(trasa);
    },
  };
}

describe('ponowne wejście na stronę', () => {
  it('„Klienci” z menu: poprzednie dane są przed odpowiedzią, a po niej nowe', async () => {
    const a = api({ [KLIENCI]: [klient('Gmina Dawna')] });
    otworz('/klienci', a.trasy);
    await screen.findByRole('link', { name: 'Gmina Dawna' });
    menu('Start');
    await naglowek('Panel ISKT');
    a.dane[KLIENCI] = [klient('Gmina Nowa')];
    a.wstrzymaj(KLIENCI);
    menu('Klienci');
    await a.czekaNa(KLIENCI);
    expect(screen.getByRole('link', { name: 'Gmina Dawna' })).toBeTruthy();
    expect(screen.queryByText('Wczytujemy…')).toBeNull();
    a.zwolnij(KLIENCI);
    await screen.findByRole('link', { name: 'Gmina Nowa' });
    expect(screen.queryByRole('link', { name: 'Gmina Dawna' })).toBeNull();
  });

  it('nieudane odświeżenie zostawia dane z komunikatem i ponowieniem', async () => {
    let status = 200;
    otworz('/klienci', { [KLIENCI]: () => ({ status, tresc: [klient('Gmina Dawna')] }) });
    await screen.findByRole('link', { name: 'Gmina Dawna' });
    menu('Start');
    status = 500;
    menu('Klienci');
    expect((await screen.findByRole('alert')).textContent).toContain('Nie udało się pobrać danych.');
    expect(screen.getByRole('link', { name: 'Gmina Dawna' })).toBeTruthy();
    status = 200;
    kliknij('Spróbuj ponownie');
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });
});

describe('koniec sesji i zmiana ról', () => {
  const sesja = { token: 't2', token_odnowienia: 'o2', wazny_przez: 3600, ...ADMINISTRATOR };
  const LOGOWANIE: Trasy = {
    'POST /api/sesja/wyloguj': () => ({ status: 204 }),
    'POST /api/sesja/zaloguj': () => ({ status: 200, tresc: sesja }),
  };
  const zaloguj = async () => {
    await screen.findByRole('heading', { name: 'Zaloguj się' });
    expect(zapamietane('/api/admin/organizacje')).toBeUndefined();
    wpisz('E-mail', 'druga@iskt.example');
    wpisz('Hasło', 'przykladowe-haslo-1');
    kliknij('Zaloguj się');
  };

  it('po wylogowaniu następna osoba czeka na swoje dane, także gdy odpowiedź dla poprzedniej przyszła później', async () => {
    const a = api({ [KLIENCI]: [klient('Gmina Pierwszej Osoby')] });
    otworz('/klienci', { ...a.trasy, ...LOGOWANIE });
    await screen.findByRole('link', { name: 'Gmina Pierwszej Osoby' });
    // Odświeżenie poprzedniej osoby jest w toku w chwili wylogowania.
    menu('Start');
    a.wstrzymaj(KLIENCI);
    menu('Klienci');
    await a.czekaNa(KLIENCI);
    kliknij('Wyloguj się');
    await screen.findByRole('heading', { name: 'Zaloguj się' });
    a.zwolnij(KLIENCI);
    await chwila();
    a.dane[KLIENCI] = [klient('Gmina Drugiej Osoby')];
    a.wstrzymaj(KLIENCI);
    await zaloguj();
    await a.czekaNa(KLIENCI);
    expect(screen.getByText('Wczytujemy…')).toBeTruthy();
    expect(screen.queryByText('Gmina Pierwszej Osoby')).toBeNull();
    a.zwolnij(KLIENCI);
    await screen.findByRole('link', { name: 'Gmina Drugiej Osoby' });
  });

  it('po wygaśnięciu sesji pamięć jest pusta', async () => {
    let status = 200;
    otworz('/klienci', {
      ...LOGOWANIE,
      [KLIENCI]: () => (status === 200 ? { status, tresc: [klient('Gmina Dawna')] } : { status, tresc: { kod: 'brak_sesji' } }),
      'POST /api/sesja/odnow': () => ({ status: 401, tresc: { kod: 'brak_sesji' } }),
    });
    await screen.findByRole('link', { name: 'Gmina Dawna' });
    menu('Start');
    status = 401;
    menu('Klienci');
    await screen.findByText('Sesja wygasła. Zaloguj się ponownie.');
    expect(zapamietane('/api/admin/organizacje')).toBeUndefined();
    expect(screen.queryByText('Gmina Dawna')).toBeNull();
  });

  it('po odmowie z powodu ról pamięć jest pusta także dla pozostałych stron', async () => {
    let status = 200;
    otworz('/klienci', {
      [KLIENCI]: () => ({ status: 200, tresc: [klient('Gmina Dawna')] }),
      'GET /api/admin/konta': () => ({ status, tresc: status === 200 ? [] : { kod: 'brak_roli' } }),
    });
    await screen.findByRole('link', { name: 'Gmina Dawna' });
    expect(zapamietane('/api/admin/organizacje')).toBeDefined();
    status = 403;
    menu('Konta ISKT');
    await waitFor(() => expect(zapamietane('/api/admin/organizacje')).toBeUndefined());
  });

  it.each(['brak_roli', 'brak_drugiego_skladnika'])(
    'odmowa %s dopiero po odnowieniu tokenu też czyści pamięć i sprawdza role na nowo',
    async (kod) => {
      let odebrana = false;
      const { wywolania } = otworz('/klienci', {
        [KLIENCI]: () => ({ status: 200, tresc: [klient('Gmina Dawna')] }),
        'GET /api/admin/konta': (_t: never, n) =>
          n.get('authorization') === 'Bearer t2' ? { status: 403, tresc: { kod } } : { status: 401, tresc: { kod: 'brak_sesji' } },
        'POST /api/sesja/odnow': () => {
          odebrana = true;
          return { status: 200, tresc: sesja };
        },
        'GET /api/sesja': () => ({ status: 200, tresc: { ...ADMINISTRATOR, role: odebrana ? [] : ['administrator'] } }),
      });
      await screen.findByRole('link', { name: 'Gmina Dawna' });
      expect(zapamietane('/api/admin/organizacje')).toBeDefined();
      menu('Konta ISKT');
      await screen.findByText('Nie masz uprawnień do tej części panelu.');
      expect(zapamietane('/api/admin/organizacje')).toBeUndefined();
      expect(wywolania.filter((w) => w.trasa === 'GET /api/admin/konta')).toHaveLength(2);
      // Drugi odczyt sesji: pierwszy był przy otwarciu panelu.
      await waitFor(() => expect(wywolania.filter((w) => w.trasa === 'GET /api/sesja')).toHaveLength(2));
    },
  );
});

describe('zapis i formularze edycji', () => {
  const zapisz = (o: OrganizacjaSzczegoly) => ({ [KLIENT]: o, [KLIENCI]: [klient('Gmina Przykładowa')], 'GET /api/admin/listy': [] });

  it('po zapisie strona ma nową treść, a lista klientów nie pokazuje danych sprzed zapisu', async () => {
    const a = api(zapisz(organizacja()));
    otworz('/klienci', {
      ...a.trasy,
      [`PUT /api/admin/organizacje/${ID}`]: ({ nazwa }: { nazwa: string }) => {
        a.dane[KLIENT] = organizacja({ nazwa, wersja: 2 });
        a.dane[KLIENCI] = [klient(nazwa)];
        return { status: 200, tresc: {} };
      },
    });
    fireEvent.click(await screen.findByRole('link', { name: 'Gmina Przykładowa' }));
    await screen.findByLabelText('Nazwa organizacji');
    wpisz('Nazwa organizacji', 'Gmina Zmieniona');
    kliknij('Zapisz organizację');
    await naglowek('Gmina Zmieniona');
    a.wstrzymaj(KLIENCI);
    menu('Klienci');
    await a.czekaNa(KLIENCI);
    expect(screen.getByText('Wczytujemy…')).toBeTruthy();
    expect(screen.queryByText('Gmina Przykładowa')).toBeNull();
    a.zwolnij(KLIENCI);
    await screen.findByRole('link', { name: 'Gmina Zmieniona' });
  });

  it('strona klienta: dane od razu, edycja na świeżych danych, a tekst wpisany w trakcie odświeżania zostaje', async () => {
    const a = api(zapisz(organizacja()));
    otworz(`/klienci/${ID}`, a.trasy);
    await screen.findByLabelText('Nazwa organizacji');
    menu('Klienci');
    a.dane[KLIENT] = organizacja({ nazwa: 'Gmina Zmieniona', wersja: 2 });
    a.wstrzymaj(KLIENT);
    fireEvent.click(await screen.findByRole('link', { name: 'Gmina Przykładowa' }));
    await a.czekaNa(KLIENT);
    await naglowek('Gmina Przykładowa');
    expect(screen.queryByLabelText('Nazwa organizacji')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Zapisz licencję' })).toBeNull();
    expect(przycisk('Zmień: Jan Testowy').disabled).toBe(true);
    wpisz('E-mail osoby', 'nowa@gmina.example');
    a.zwolnij(KLIENT);
    await naglowek('Gmina Zmieniona');
    expect(wartosc('Nazwa organizacji')).toBe('Gmina Zmieniona');
    expect(przycisk('Zmień: Jan Testowy').disabled).toBe(false);
    expect(wartosc('E-mail osoby')).toBe('nowa@gmina.example');
  });

  it('szkic listy: treść z pamięci nie trafia do edytora, testów ani publikacji', async () => {
    const a = api(REDAKCJA());
    otworz(SZKIC, a.trasy, jako('ekspert', 'zatwierdzajacy'));
    await screen.findByLabelText('Pytanie kontrolne');
    menu('Listy');
    a.dane[WERSJA] = wersja({ rewizja: 6, tresc: tresc('Czy to nowe pytanie?') });
    a.wstrzymaj(WERSJA);
    fireEvent.click(await screen.findByRole('link', { name: 'Umowa klubowa, wersja 1.0' }));
    await a.czekaNa(WERSJA);
    await naglowek('Umowa klubowa, szkic wersji 1.0');
    expect(screen.queryByLabelText('Pytanie kontrolne')).toBeNull();
    expect(przycisk('Uruchom testy').disabled).toBe(true);
    expect(przycisk('Zatwierdź i opublikuj').closest('fieldset')!.disabled).toBe(true);
    a.zwolnij(WERSJA);
    await screen.findByLabelText('Pytanie kontrolne');
    expect(wartosc('Pytanie kontrolne')).toBe('Czy to nowe pytanie?');
    expect(przycisk('Uruchom testy').disabled).toBe(false);
    expect(przycisk('Zatwierdź i opublikuj').closest('fieldset')!.disabled).toBe(false);
  });

  it('dokument testowy: oczekiwane wyniki czekają na świeże punkty listy', async () => {
    const a = api(REDAKCJA());
    otworz(SZKIC, a.trasy, jako('ekspert'));
    await screen.findByLabelText('Pytanie kontrolne');
    a.wstrzymaj(WERSJA, LISTY);
    menu('Dokumenty testowe');
    await screen.findByRole('rowheader', { name: 'Dokument d1' });
    expect(przycisk('Dodaj dokument').disabled).toBe(true);
    a.zwolnij(LISTY);
    await waitFor(() => expect(przycisk('Dodaj dokument').disabled).toBe(false));
    kliknij('Dodaj dokument');
    wpisz('Lista', 'szczegolowa');
    await a.czekaNa(WERSJA);
    expect(screen.queryByLabelText('Audyt')).toBeNull();
    a.zwolnij(WERSJA);
    await screen.findByLabelText('Audyt');
  });
});

const SZKIC = '/listy/szczegolowa/wersje/1.0';
const WERSJA = 'GET /api/redakcja/listy/szczegolowa/wersje/1.0';
const PRZEGLAD = 'GET /api/redakcja/listy/ogolna/wersje/1.0';
const REGULACJE = 'GET /api/redakcja/regulacje';
const UMOWY = 'GET /api/redakcja/umowy-testowe';
const tresc = (pytanie: string): WersjaListy['tresc'] => ({
  nazwa: 'Umowa klubowa', stan_prawny: '2026-01-01',
  punkty: [{ id: 'audyt', nazwa: 'Audyt', pytanie, podstawa: 'art. 1', waga: 'istotny', frazy: ['fraza'], warunek: 'Warunek.' }],
});
const wersja = (zmiany: Partial<WersjaListy> = {}): WersjaListy => ({
  lista: { id: 'szczegolowa', nazwa: 'Umowa klubowa', rodzaj: 'szczegolowa' }, numer: '1.0', stan: 'szkic', rewizja: 5, powod: null,
  obowiazuje_od: null, tresc: tresc('Czy to pytanie?'), poprzednia: null, obowiazujaca: null, po_wycofaniu: null, wlasny: false,
  wlasne_szkice: true, ocena: { dokumenty: 2, sprawdzone: 2, rozne: 0, zaliczone: true },
  dokumenty: ['d1', 'd2'].map((id) => ({
    id, nazwa: `Dokument ${id}`, oczekiwane: { audyt: 'jest' }, wyniki: { audyt: 'jest' }, poprzednie: null,
  })),
  ...zmiany,
});
const lista = (rodzaj: 'ogolna' | 'szczegolowa', nazwa: string): ListaKontrolna => ({
  id: rodzaj, nazwa, rodzaj, obowiazujaca: null, wersje: [{ numer: '1.0', stan: 'szkic', obowiazuje_od: null }],
});
const umowy: UmowaTestowaNaLiscie[] = [{ id: 'd1', lista: 'szczegolowa', nazwa: 'Dokument d1', punkty: 1 }];
const REDAKCJA = (): Record<string, unknown> => ({
  [LISTY]: [lista('ogolna', 'Przegląd'), lista('szczegolowa', 'Umowa klubowa')], [WERSJA]: wersja(), [REGULACJE]: [], [UMOWY]: umowy,
  [PRZEGLAD]: wersja({ lista: { id: 'ogolna', nazwa: 'Przegląd', rodzaj: 'ogolna' } }),
});

describe('zapytania strony', () => {
  const OCZEKUJACE = 'GET /api/admin/oczekujace';
  const LISTY_ADMINISTRATORA = 'GET /api/admin/listy';
  const DZIENNIK = 'GET /api/admin/dziennik?';
  const KONTA = 'GET /api/admin/konta';
  const USTAWIENIA = 'GET /api/admin/ustawienia';
  const ADMIN: Record<string, unknown> = {
    [OCZEKUJACE]: [], [LISTY_ADMINISTRATORA]: [], [DZIENNIK]: { wpisy: [], dalej: null }, [KLIENCI]: [klient('Gmina')],
    [KLIENT]: organizacja(), [KONTA]: [], [USTAWIENIA]: { wlasne_szkice: true },
  };

  it.each<[string, string, RolaIskt, Record<string, unknown>, string[], string[]]>([
    ['Dziennik', '/dziennik', 'administrator', ADMIN, [OCZEKUJACE, DZIENNIK, LISTY_ADMINISTRATORA, KLIENCI], []],
    ['klient', `/klienci/${ID}`, 'administrator', ADMIN, [OCZEKUJACE, KLIENT, LISTY_ADMINISTRATORA], []],
    ['Konta ISKT', '/konta', 'administrator', ADMIN, [OCZEKUJACE, KONTA, USTAWIENIA], []],
    ['Dokumenty testowe', '/dokumenty-testowe', 'ekspert', REDAKCJA(), [UMOWY, LISTY], []],
    // Adres przeglądu jest znany dopiero z listy list.
    ['edytor szkicu', SZKIC, 'ekspert', REDAKCJA(), [WERSJA, LISTY, REGULACJE], [PRZEGLAD]],
  ])('%s: niezależne wychodzą razem, każde raz', async (_nazwa, adres, rola, dane, razem, potem) => {
    const a = api(dane);
    a.wstrzymaj(...Object.keys(dane));
    const { wywolania } = otworz(adres, a.trasy, jako(rola));
    const wyslane = () => wywolania.map((w) => w.trasa).filter((t) => t !== 'GET /api/sesja').sort();
    // Żadne nie dostało jeszcze odpowiedzi.
    await waitFor(() => expect(wyslane()).toEqual([...razem].sort()));
    for (const trasa of Object.keys(dane)) a.zwolnij(trasa);
    await waitFor(() => expect(wyslane()).toEqual([...razem, ...potem].sort()));
    await chwila();
    expect(wyslane()).toEqual([...razem, ...potem].sort());
  });

  it('wybór innej listy na stronie wersji odczytuje listę list na nowo', async () => {
    const a = api(REDAKCJA());
    const { wywolania } = otworz(SZKIC, a.trasy, jako('ekspert'));
    await screen.findByLabelText('Pytanie kontrolne');
    wpisz('Lista', 'ogolna');
    await naglowek('Przegląd, szkic wersji 1.0');
    await waitFor(() => expect(wywolania.filter((w) => w.trasa === LISTY)).toHaveLength(2));
  });

  it('to samo zapytanie w kilku miejscach naraz wychodzi raz, a po zapisie w tym czasie jest nowe', async () => {
    const odpowiedzi: ((w: string) => void)[] = [];
    const zapytaj = vi.fn(() => new Promise<string>((ok) => odpowiedzi.push(ok)));
    const pierwsze = pobierz('/api/x', zapytaj);
    const drugie = pobierz('/api/x', zapytaj);
    expect(zapytaj).toHaveBeenCalledTimes(1);
    zapomnijDane();
    const poZapisie = pobierz('/api/x', zapytaj);
    expect(zapytaj).toHaveBeenCalledTimes(2);
    odpowiedzi[1]!('nowe');
    expect(await poZapisie).toBe('nowe');
    odpowiedzi[0]!('stare');
    expect(await Promise.all([pierwsze, drugie])).toEqual(['stare', 'stare']);
    expect(zapamietane('/api/x')).toBe('nowe');
  });
});

it('testy listy idą po kolei, z postępem po każdym dokumencie i wynikami z odczytu po ostatnim', async () => {
  const a = api(REDAKCJA());
  a.dane[WERSJA] = wersja({ ocena: { dokumenty: 2, sprawdzone: 0, rozne: 0, zaliczone: false } });
  const koniec: (() => void)[] = [];
  const { zapisy } = otworz(SZKIC, {
    ...a.trasy,
    [`POST ${WERSJA.slice(4)}/testy`]: () => new Promise((ok) => koniec.push(() => ok({ status: 200, tresc: {} }))),
  }, jako('ekspert'));
  await screen.findByLabelText('Pytanie kontrolne');
  kliknij('Uruchom testy');
  await screen.findByText('Testujemy: 0 z 2 dokumentów');
  await waitFor(() => expect(koniec).toHaveLength(1));
  await chwila();
  expect(koniec).toHaveLength(1);
  koniec[0]!();
  await screen.findByText('Testujemy: 1 z 2 dokumentów');
  await waitFor(() => expect(koniec).toHaveLength(2));
  a.dane[WERSJA] = wersja();
  koniec[1]!();
  await screen.findByText('Testy przeszły. Możesz przekazać wersję do zatwierdzenia.');
  expect(zapisy().map((z) => z.tresc)).toEqual([{ umowa: 'd1' }, { umowa: 'd2' }]);
});
