// @vitest-environment happy-dom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  akapit, komentarze, naglowek as naglowekStrony, plikDocx, poleTekstowe, stopka, tabela, ukryte, usuniete, wstawione,
  ZALACZNIK, zdanie,
} from '../../odczyt/plikTestowy.ts';
import {
  alarm, idz, kliknij, LISTY, najem as listaNajmu, naglowek, opcja, otworz, otworzWybor, paczkaList, posprzataj,
  powierzenie, przeglad, START, status, udawaneApi, uprawnienia, wDemo, WYBOR, WYNIK, wrocDoPanelu, zalogowany, zaznaczone,
  type UdawaneApi,
} from '../../testy.tsx';
import { AtrapaWorda } from '../../word/atrapa.ts';
import { liczbaPunktow, opisRozpoznania, ostrzezenie } from './teksty.ts';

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

const SPRAWDZ = 'Sprawdź';
const ZAPIS = 'POST /api/sprawdzenia';
const WYBIERZ = 'Wybierz rodzaj dokumentu albo sprawdź ogólnie.';
const BLAD_PRZEGLADU = 'Nie udało się wczytać przeglądu ogólnego. Spróbuj ponownie albo sprawdź samą listę.';
const OGOLNY = 'Zrobimy przegląd ogólny. Jeśli to umowa powierzenia, wybierz „Szczegółowo”.';
const PEWNA = 'To wygląda na umowę powierzenia. Sprawdzimy też wymagane w niej zapisy.';
const MOZLIWA = 'To może być umowa powierzenia. Wybierz „Szczegółowo”, jeśli chcesz sprawdzić wymagane w niej zapisy.';
const FRAZA = 'fraza kontrolna Redacty';
const UMOWA = zdanie('Umowa powierzenia przetwarzania danych');
const umowa = plikDocx(UMOWA + zdanie(FRAZA));
const najem = plikDocx(zdanie('Umowa najmu sali'));

const wybierz = (nazwa: 'Ogólnie' | 'Szczegółowo') => act(() => opcja(nazwa).click());
const rodzaj = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Rodzaj dokumentu' });
const wybierzRodzaj = (id: string) => fireEvent.change(rodzaj(), { target: { value: id } });
const czesci = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);

/** Ekran wyniku na liście w podanej wersji. */
async function odczytany(wersja: string) {
  await naglowek(WYNIK);
  expect(window.location.hash).toBe('#/wyniki');
  expect(screen.getByText(/^Lista „/).textContent).toContain(
    `Lista „Umowa powierzenia”, wersja ${wersja}, stan prawny na 1 stycznia 2026.`,
  );
}

async function otworzUmowe(pakiet = umowa) {
  const panel = otworz({ pakiet });
  await otworzWybor();
  await waitFor(() => opcja('Ogólnie'));
  return panel;
}

describe('ekran startowy', () => {
  it('ma „Sprawdź dokument”, które otwiera wybór sposobu, i nie czyta jeszcze dokumentu', async () => {
    const { word } = otworz({ pakiet: umowa });
    await naglowek(START);
    expect(screen.getByText('Dokument zostaje na Twoim komputerze.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sprawdź dokument' }).getAttribute('href')).toBe('#/wybor');
    expect(word.wywolania).toEqual([]);
    expect(document.body.textContent).not.toMatch(/Anonimizuj|Przywróć|Oceń zapisy/);
    await otworzWybor();
    expect(screen.getByRole('radiogroup', { name: WYBOR })).toBeTruthy();
    expect(screen.getAllByRole('radio').map((r) => r.closest('.fui-Radio')?.textContent)).toEqual([
      'Ogólnie Przegląd RODO i AI Act', 'Szczegółowo Przegląd i zapisy wymagane w wybranym dokumencie',
    ]);
  });
});

describe('wybór sposobu', () => {
  it('rozpoznana umowa powierzenia ma zaznaczone oba wybory, a nazwa i wersja listy są z API', async () => {
    api.listy = paczkaList('3.7');
    await otworzUmowe();
    await zaznaczone('Szczegółowo');
    await status(PEWNA);
    expect(rodzaj().value).toBe('umowa_powierzenia');
    expect(screen.getByText('12 punktów, wersja 3.7')).toBeTruthy();
  });

  it('W-18/K2: umowa serwisowa ze wzmianką o powierzeniu ma zaznaczone „Ogólnie” i podpowiedź', async () => {
    await otworzUmowe(plikDocx(zdanie('Umowa serwisowa') + zdanie('Strony zawrą umowę powierzenia. Umowa powierzenia będzie załącznikiem.')));
    await status(MOZLIWA);
    expect(opcja('Ogólnie').checked).toBe(true);
    kliknij(SPRAWDZ);
    await naglowek(WYNIK);
    expect(czesci()).toEqual(['Przegląd RODO i AI Act']);
  });

  it.each<[string, Uint8Array, string]>([
    ['aneks', plikDocx(zdanie('Aneks do umowy: umowa powierzenia z 2025 r.')), MOZLIWA],
    ['tytuł w tabeli', plikDocx(tabela('Umowa powierzenia') + zdanie('Treść')), PEWNA],
    ['tytuł w nagłówku strony', plikDocx(zdanie('Treść'), { 'word/header1.xml': naglowekStrony('Umowa powierzenia') }), PEWNA],
    ['tytuł tylko w stopce krótkiego dokumentu', plikDocx(zdanie('Zamówienie'), { 'word/footer1.xml': stopka('Umowa powierzenia') }), OGOLNY],
    ['komentarz Redacty', plikDocx(zdanie('Zamówienie'), { 'word/comments.xml': komentarze('Redacta: Umowa powierzenia.') }), OGOLNY],
    ['inny dokument', najem, OGOLNY],
  ])('rozpoznanie: %s', async (_, pakiet, tekst) => {
    await otworzUmowe(pakiet);
    await status(tekst);
    expect(opcja(tekst === PEWNA ? 'Szczegółowo' : 'Ogólnie').checked).toBe(true);
  });

  it('W-18/K13: „Szczegółowo” bez rodzaju daje komunikat i nie zaczyna sprawdzenia', async () => {
    const { word } = await otworzUmowe(najem);
    await status(OGOLNY);
    const odczyty = word.wywolania.length;
    wybierz('Szczegółowo');
    expect(rodzaj().value).toBe('');
    kliknij(SPRAWDZ);
    await alarm(WYBIERZ);
    expect(document.activeElement).toBe(rodzaj());
    expect(rodzaj().getAttribute('aria-invalid')).toBe('true');
    expect(word.wywolania).toHaveLength(odczyty);
    expect(window.location.hash).toBe('#/wybor');

    wybierzRodzaj('umowa_powierzenia');
    expect(screen.queryByText(WYBIERZ)).toBeNull();
    kliknij(SPRAWDZ);
    await odczytany('1.0');
  });

  it('zapowiada sprawdzenie zapisów tylko wtedy, gdy wybrana jest rozpoznana lista', async () => {
    api.listy.listy.push(listaNajmu());
    await otworzUmowe();
    await status(PEWNA);
    wybierz('Ogólnie');
    await status('To wygląda na umowę powierzenia.');
    expect(screen.queryByText(/Sprawdzimy też wymagane/)).toBeNull();
    wybierz('Szczegółowo');
    await status(PEWNA);
    wybierzRodzaj('lista_najmu');
    await status('To wygląda na umowę powierzenia.');
    expect(screen.queryByText(/Sprawdzimy też wymagane/)).toBeNull();
  });

  it('W-18/K14: druga lista z licencji jest w wyborze i ma swoje rozpoznanie', async () => {
    api.listy.listy.push(listaNajmu());
    await otworzUmowe(najem);
    await status('To wygląda na umowę najmu. Sprawdzimy też wymagane w niej zapisy.');
    expect([...rodzaj().options].map((o) => o.textContent)).toEqual(['Umowa powierzenia', 'Umowa najmu']);
    expect(rodzaj().value).toBe('lista_najmu');
    kliknij(SPRAWDZ);
    await naglowek(WYNIK);
    expect(czesci()).toEqual(['Umowa najmu', 'Przegląd RODO i AI Act']);
    await waitFor(() => expect(api.historia.map((h) => h.lista)).toEqual(['lista_najmu']));
  });

  it('przy kilku rodzajach i nierozpoznanym dokumencie nie podpowiada żadnego', async () => {
    api.listy.listy.push(listaNajmu());
    await otworzUmowe(plikDocx(zdanie('Zamówienie krzeseł')));
    await status('Zrobimy przegląd ogólny. Jeśli znasz rodzaj dokumentu, wybierz „Szczegółowo”.');
  });

  it('zdanie o rodzaju powstaje z nazwy listy, a nazwa, której nie umiemy odmienić, zostaje w cudzysłowie', () => {
    const pewna = (nazwa: string) => opisRozpoznania('pewna', [nazwa], [nazwa], true);
    expect(pewna('Umowa zlecenia')).toBe('To wygląda na umowę zlecenia. Sprawdzimy też wymagane w niej zapisy.');
    expect(pewna('Umowa licencyjna')).toBe('To wygląda na dokument „Umowa licencyjna”. Sprawdzimy też wymagane w nim zapisy.');
    expect(opisRozpoznania('mozliwa', ['Klauzula informacyjna'], ['Klauzula informacyjna'], false)).toBe(
      'To może być dokument „Klauzula informacyjna”. Wybierz „Szczegółowo”, jeśli chcesz sprawdzić wymagane w nim zapisy.',
    );
    expect(opisRozpoznania('mozliwa', ['A', 'B'], ['A', 'B'], false)).toContain('Jeśli znasz rodzaj dokumentu');
    expect(opisRozpoznania('brak', [], [], false)).toBe('Zrobimy przegląd ogólny.');
  });

  it('W-18/K12: licencja bez list szczegółowych daje sam przegląd', async () => {
    api.dostep.tresc = uprawnienia('aktywna', { listy: [] });
    api.listy.listy = [przeglad()];
    await otworzUmowe();
    await status('Zrobimy przegląd ogólny.');
    expect(opcja('Szczegółowo').disabled).toBe(true);
    kliknij(SPRAWDZ);
    await naglowek(WYNIK);
    expect(czesci()).toEqual(['Przegląd RODO i AI Act']);
  });

  it('wybrana lista, która zniknęła z licencji: komunikat i sam przegląd', async () => {
    await otworzUmowe(najem);
    await status(OGOLNY);
    wybierz('Szczegółowo');
    wybierzRodzaj('umowa_powierzenia');
    api.listy = { znacznik: 'bez-listy', listy: [przeglad()] };
    await wrocDoPanelu();
    await waitFor(() => expect(screen.queryByRole('option', { name: 'Umowa powierzenia', selected: true })).toBeTruthy());
    await waitFor(() => expect(screen.queryByText('12 punktów, wersja 1.0')).toBeNull());
    kliknij(SPRAWDZ);
    await status('Lista „Umowa powierzenia” nie jest w Twojej licencji. Zrobiliśmy przegląd ogólny.');
    expect(czesci()).toEqual(['Przegląd RODO i AI Act']);
  });

  it('bez przeglądu: komunikat z ponowieniem, a lista szczegółowa działa', async () => {
    api.listy.listy = [powierzenie('1.0')];
    await otworzUmowe();
    await alarm(BLAD_PRZEGLADU);
    await zaznaczone('Szczegółowo');
    wybierz('Ogólnie');
    kliknij(SPRAWDZ);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Spróbuj ponownie' })));
    expect(window.location.hash).toBe('#/wybor');
    wybierz('Szczegółowo');
    kliknij(SPRAWDZ);
    await odczytany('1.0');
    expect(czesci()).toEqual(['Umowa powierzenia']);

    api.listy = paczkaList('1.0');
    api.listy.znacznik = 'z-przegladem';
    await idz('#/wybor');
    await waitFor(() => expect(screen.queryByText(BLAD_PRZEGLADU)).toBeNull());
  });

  it('W-06: lista bez obowiązującej wersji znika z wyboru, a panel mówi dlaczego', async () => {
    api.listy = paczkaList(null);
    otworz({ pakiet: umowa });
    await otworzWybor();
    expect(await screen.findByText(/^Lista „Umowa powierzenia” jest teraz niedostępna, bo żadna jej wersja/)).toBeTruthy();
    expect(opcja('Szczegółowo').disabled).toBe(true);
  });

  it('W-06/R7: liczba punktów nie obejmuje punktu, którego przepis jeszcze nie obowiązuje', async () => {
    const [punkt] = powierzenie('1.0').reguly!.punkty;
    api.listy = paczkaList('1.0', { od: { [punkt!.id]: '2099-01-01' } });
    await otworzUmowe();
    await screen.findByText('11 punktów, wersja 1.0');
  });
});

describe('#68: „Sprawdź” kliknięte przed końcem wczytywania', () => {
  const BLAD_LIST = 'Nie udało się wczytać listy. Spróbuj ponownie.';
  const komunikaty = () => screen.getAllByRole('alert').map((a) => a.textContent).filter(Boolean);
  const trwa = () => screen.getByRole('button', { name: SPRAWDZ }).getAttribute('aria-disabled') === 'true';

  /** Ekran wyboru, na którym listy albo dokument przyjdą dopiero na znak testu. */
  async function otworzWolny({ listy = false, dokument = false }, pakiet = umowa) {
    let oddajListy: (o: { status: number; tresc?: unknown }) => void = () => {};
    let oddajDokument: () => void = () => {};
    if (listy) api.zamiast[LISTY] = new Promise((ok) => (oddajListy = ok));
    const czytaj = AtrapaWorda.prototype.pobierzPakiet;
    const odczyty = vi.spyOn(AtrapaWorda.prototype, 'pobierzPakiet');
    if (dokument) {
      odczyty.mockImplementationOnce(async function (this: AtrapaWorda) {
        await new Promise<void>((ok) => (oddajDokument = ok));
        return czytaj.call(this);
      });
    }
    otworz({ pakiet });
    await otworzWybor();
    await waitFor(() => expect(odczyty).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(api.ile(LISTY)).toBe(1));
    return {
      odczyty,
      oddajListy: (o: { status: number; tresc?: unknown }) => act(async () => oddajListy(o)),
      oddajDokument: () => act(async () => oddajDokument()),
    };
  }

  it('przed listami: czeka z „Czytamy dokument…” i rusza samo, raz mimo dwóch kliknięć', async () => {
    const { odczyty, oddajListy } = await otworzWolny({ listy: true });
    kliknij(SPRAWDZ);
    await status('Czytamy dokument…');
    kliknij(SPRAWDZ);
    expect(trwa()).toBe(true);
    expect(komunikaty()).toEqual([]);
    await oddajListy({ status: 200, tresc: paczkaList('2.5') });
    await odczytany('2.5');
    // Odczyt wstępny i jedno sprawdzenie.
    expect(odczyty).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(api.ile(ZAPIS)).toBe(1));
  });

  it('przed odczytem wstępnym: czeka na podpowiedź z dokumentu', async () => {
    const { odczyty, oddajDokument } = await otworzWolny({ dokument: true });
    await waitFor(() => opcja('Ogólnie'));
    kliknij(SPRAWDZ);
    await status('Czytamy dokument…');
    expect(komunikaty()).toEqual([]);
    await oddajDokument();
    await odczytany('1.0');
    expect(odczyty).toHaveBeenCalledTimes(2);
  });

  it('wybór osoby sprzed końca odczytu wygrywa z podpowiedzią z dokumentu', async () => {
    const { oddajDokument } = await otworzWolny({ dokument: true });
    await waitFor(() => opcja('Ogólnie'));
    wybierz('Szczegółowo');
    wybierz('Ogólnie');
    kliknij(SPRAWDZ);
    await status('Czytamy dokument…');
    await oddajDokument();
    await naglowek(WYNIK);
    expect(czesci()).toEqual(['Przegląd RODO i AI Act']);
  });

  it('błąd list kończy czekanie, także przy trwającym odczycie, a w trakcie ponowienia kliknięcie znów czeka', async () => {
    const { oddajListy, oddajDokument } = await otworzWolny({ listy: true, dokument: true });
    kliknij(SPRAWDZ);
    await status('Czytamy dokument…');
    await oddajListy({ status: 500, tresc: { kod: 'blad_serwera' } });
    await alarm(BLAD_LIST);
    await waitFor(() => expect(trwa()).toBe(false));
    expect(komunikaty()).toEqual([BLAD_LIST]);

    let oddaj: (o: { status: number; tresc?: unknown }) => void = () => {};
    api.zamiast[LISTY] = new Promise((ok) => (oddaj = ok));
    kliknij('Spróbuj ponownie');
    kliknij(SPRAWDZ);
    await status('Czytamy dokument…');
    expect(trwa()).toBe(true);
    await act(async () => oddaj({ status: 200, tresc: paczkaList('1.0') }));
    await oddajDokument();
    await odczytany('1.0');
  });

  it('osoba, która w trakcie czekania przeszła na inny ekran, zostaje na nim, a sprawdzenie nie rusza', async () => {
    const { odczyty, oddajListy } = await otworzWolny({ listy: true });
    kliknij(SPRAWDZ);
    await status('Czytamy dokument…');
    await idz('#/proba');
    await naglowek('Próba możliwości Worda');
    await oddajListy({ status: 200, tresc: paczkaList('1.0') });
    expect(window.location.hash).toBe('#/proba');
    expect(odczyty).toHaveBeenCalledTimes(1);
    expect(api.ile(ZAPIS)).toBe(0);
  });

  it('demo: start idzie raz i dopiero po udanym odczycie dokumentu', async () => {
    api.dostep.tresc = wDemo(0);
    const { odczyty, oddajListy } = await otworzWolny({ listy: true });
    let oddajDrugi: (pakiet: Uint8Array) => void = () => {};
    odczyty.mockImplementationOnce(() => new Promise((ok) => (oddajDrugi = ok)));
    kliknij(SPRAWDZ);
    kliknij(SPRAWDZ);
    await status('Czytamy dokument…');
    await oddajListy({ status: 200, tresc: paczkaList('1.0') });
    await waitFor(() => expect(odczyty).toHaveBeenCalledTimes(2));
    expect(api.ile('POST /api/sprawdzenia/start')).toBe(0);
    await act(async () => oddajDrugi(umowa));
    await odczytany('1.0');
    expect(api.ile('POST /api/sprawdzenia/start')).toBe(1);
    expect(api.uzyciaDemo.size).toBe(1);
  });
});

describe('wersje i brak sieci', () => {
  const wersja = (w: string) => screen.findByText(`12 punktów, wersja ${w}`);

  it('W-06/K4, K5: po powrocie do panelu jest nowa wersja, a po jej wycofaniu poprzednia', async () => {
    await otworzUmowe();
    await wersja('1.0');
    api.listy = paczkaList('1.1');
    await wrocDoPanelu();
    await wersja('1.1');
    api.listy = paczkaList('1.0');
    await wrocDoPanelu();
    await wersja('1.0');
  });

  it('W-06/K4: rozpoczęte sprawdzenie kończy się na wersji, od której się zaczęło', async () => {
    const { word } = await otworzUmowe();
    await wersja('1.0');
    let oddaj: (pakiet: Uint8Array) => void = () => {};
    word.pobierzPakiet = () => new Promise((ok) => (oddaj = ok));
    kliknij(SPRAWDZ);
    await status('Czytamy dokument…');
    api.listy = paczkaList('1.1');
    await wrocDoPanelu();
    await wersja('1.1');
    await act(async () => oddaj(umowa));
    await odczytany('1.0');
  });

  it('niezmienione reguły przychodzą jako 304, a bez sieci działają z pamięci do 24 godzin', async () => {
    const otworzIWroc = async () => {
      window.location.hash = '';
      const panel = await otworzUmowe();
      await wersja('1.0');
      return panel;
    };
    (await otworzIWroc()).zamknij();
    (await otworzIWroc()).zamknij();
    expect(api.odpowiedzi.filter((o) => o.startsWith(LISTY))).toEqual([`${LISTY} 200`, `${LISTY} 304`]);
    vi.setSystemTime(Date.now() + 23 * 60 * 60 * 1000);
    // Dostęp z pamięci liczy się od ostatniej odpowiedzi serwera, tak samo jak reguły.
    api.polaczenie = false;
    await otworzIWroc();
    kliknij(SPRAWDZ);
    await odczytany('1.0');
  });

  it('paczka zapisana przez poprzedni panel nie ma rodzaju listy, więc panel pobiera listy od nowa', async () => {
    const stara = { znacznik: 'wersja-1.0', listy: [{ id: 'umowa_powierzenia', nazwa: 'Umowa powierzenia', wersja: null, reguly: null, od: {} }] };
    localStorage.setItem('partycja-redacta-listy', JSON.stringify({ kiedy: Date.now(), paczka: stara }));
    await otworzUmowe();
    await wersja('1.0');
    expect(api.odpowiedzi).toContain(`${LISTY} 200`);
  });

  it('gdy serwer nie oddał list albo oddał złe, można spróbować ponownie', async () => {
    const zla = structuredClone(paczkaList('1.0')) as unknown as { listy: { reguly: { punkty: { warunek?: string }[] } }[] };
    zla.listy[0]!.reguly.punkty[0]!.warunek = 'nie powinien wyjść z serwera';
    for (const o of [{ status: 500, tresc: { kod: 'blad_serwera' } }, { status: 200, tresc: zla }]) {
      api.zamiast[LISTY] = o;
      window.location.hash = '';
      const panel = otworz({ pakiet: umowa });
      await otworzWybor();
      await alarm('Nie udało się wczytać listy. Spróbuj ponownie.');
      delete api.zamiast[LISTY];
      kliknij('Spróbuj ponownie');
      await waitFor(() => expect(opcja('Szczegółowo').checked).toBe(true));
      panel.zamknij();
      localStorage.removeItem('partycja-redacta-listy');
    }
  });

  it('W-04/K7: odmowa przy pobieraniu list zmienia ekran i usuwa reguły z komputera', async () => {
    await otworzUmowe();
    await waitFor(() => expect(localStorage.getItem('partycja-redacta-listy')).not.toBeNull());
    api.zamiast[LISTY] = { status: 403, tresc: { kod: 'brak_dostepu', powod: 'cofniety' } };
    await wrocDoPanelu();
    await naglowek('Dostęp wstrzymany');
    expect(localStorage.getItem('partycja-redacta-listy')).toBeNull();
  });
});

describe('ostrzeżenia i stany odczytu', () => {
  it('W-07/K2: ostrzeżenie wymienia śledzone zmiany, pola tekstowe, ukryty tekst i załączniki przed sprawdzeniem', async () => {
    await otworzUmowe(plikDocx(UMOWA + wstawione('a') + usuniete('b') + poleTekstowe('c') + ukryte('d'), ZALACZNIK));
    const tytul = await screen.findByRole('heading', { level: 2, name: /Ten dokument ma/ });
    expect(tytul.textContent).toContain('Ten dokument ma śledzone zmiany, pola tekstowe, ukryty tekst i załączniki');
    expect(tytul.closest('[role=status]')).not.toBeNull();
    expect(screen.queryByText('Czego nie sprawdzimy?')).toBeNull();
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

  it('zwykły dokument pokazuje „Czego nie sprawdzimy?”, a pusty mówi, że jest pusty, i nie ma rodzaju', async () => {
    await otworzUmowe(plikDocx(akapit('')));
    expect(screen.getByRole('heading', { level: 2, name: 'Czego nie sprawdzimy?' })).toBeTruthy();
    kliknij(SPRAWDZ);
    await alarm('Ten dokument jest pusty. Otwórz dokument albo wklej tekst.');
    expect(screen.queryByText(/przegląd ogólny|To wygląda|To może/)).toBeNull();
  });

  it('W-07/K4: dokument ponad limit pozwala sprawdzić zaznaczenie, a rodzaj jest z całego dokumentu (W-18)', async () => {
    const { word } = await otworzUmowe(plikDocx(UMOWA + zdanie('a'.repeat(180_000))));
    await zaznaczone('Szczegółowo');
    expect(screen.queryByRole('button', { name: 'Sprawdź zaznaczenie' })).toBeNull();
    kliknij(SPRAWDZ);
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

  it.each<[string, () => void]>([
    ['sposobu', () => wybierz('Ogólnie')], ['rodzaju', () => wybierzRodzaj('lista_najmu')],
  ])('zmiana %s czyści poprzednie sprawdzenie, a samo wejście na ekran wyboru go nie gubi', async (_, zmien) => {
    api.listy.listy.push(listaNajmu());
    await otworzUmowe();
    await zaznaczone('Szczegółowo');
    kliknij(SPRAWDZ);
    await odczytany('1.0');
    await idz('#/wybor');
    await waitFor(() => expect(rodzaj().value).toBe('umowa_powierzenia'));
    await idz('#/wyniki');
    await odczytany('1.0');
    await idz('#/wybor');
    await waitFor(() => expect(rodzaj().value).toBe('umowa_powierzenia'));
    zmien();
    await idz('#/wyniki');
    await naglowek(START);
  });

  it('osoba, która w trakcie odczytu przeszła na inny ekran, nie jest zabierana do wyniku', async () => {
    const { word } = await otworzUmowe();
    await zaznaczone('Szczegółowo');
    let oddaj: (pakiet: Uint8Array) => void = () => {};
    word.pobierzPakiet = () => new Promise((ok) => (oddaj = ok));
    kliknij(SPRAWDZ);
    await status('Czytamy dokument…');
    await idz('#/proba');
    await act(async () => oddaj(umowa));
    await naglowek('Próba możliwości Worda');
    expect(window.location.hash).toBe('#/proba');
  });

  it('W-07/K4: uszkodzony plik i błąd Worda dają komunikat, a następna próba działa', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { word } = await otworzUmowe();
    await zaznaczone('Szczegółowo');
    const dobry = word.pobierzPakiet;
    word.pobierzPakiet = () => Promise.resolve(umowa.slice(0, 100));
    kliknij(SPRAWDZ);
    await alarm('Nie udało się odczytać dokumentu. Zapisz go, otwórz ponownie i spróbuj jeszcze raz.');
    word.pobierzPakiet = dobry;
    kliknij(SPRAWDZ);
    await odczytany('1.0');
  });

  it('W-07/K5: po odczycie frazy z dokumentu nie ma w zapytaniach, pamięci przeglądarki ani na ekranie', async () => {
    await otworzUmowe(plikDocx(UMOWA + zdanie(FRAZA), { 'word/footer1.xml': stopka(FRAZA) }));
    await zaznaczone('Szczegółowo');
    kliknij(SPRAWDZ);
    await odczytany('1.0');
    expect(JSON.stringify(api.zapytania)).not.toContain(FRAZA);
    expect(JSON.stringify(Object.entries(localStorage))).not.toContain(FRAZA);
    expect(document.body.textContent).not.toContain(FRAZA);
  });

  it('W-18/R10: rozpoznany rodzaj nie wychodzi z komputera, gdy osoba sprawdza ogólnie', async () => {
    await otworzUmowe();
    await status(PEWNA);
    wybierz('Ogólnie');
    kliknij(SPRAWDZ);
    await naglowek(WYNIK);
    expect(JSON.stringify(api.zapytania)).not.toMatch(/powierzeni/i);
  });

  it('podwójne kliknięcie „Sprawdź” czyta dokument raz', async () => {
    const { word } = await otworzUmowe();
    await zaznaczone('Szczegółowo');
    const przed = word.wywolania.length;
    kliknij(SPRAWDZ);
    kliknij(SPRAWDZ);
    await odczytany('1.0');
    expect(word.wywolania.length - przed).toBe(1);
  });
});
