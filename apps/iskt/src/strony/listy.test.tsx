// @vitest-environment happy-dom
import type { ListaKontrolna, PunktListy, Regulacja, RolaIskt, SzkicDane, WersjaListy } from '@redacta/kontrakt';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ADMINISTRATOR, kliknij, otworz, posprzataj, wpisz, type Trasy } from '../testy.tsx';

afterEach(posprzataj);

const PRZEPIS = '00000000-0000-4000-8000-0000000000c1';
const ADRES = '/api/redakcja/listy/umowa_powierzenia/wersje/2.4';
const regulacje: Regulacja[] = [{
  id: 'r1', nazwa: 'Ustawa przykładowa', numer: '1', zrodlo: 'https://prawo.example', wersja: 1,
  przepisy: [{ id: PRZEPIS, oznaczenie: 'art. 28', tresc: 'Treść', od: '2018-05-25', do: null, wersja: 1 }],
}];
const punkt = (id: string, nazwa: string, zmiany: Partial<PunktListy> = {}): PunktListy => ({
  id, nazwa, pytanie: `Czy umowa ma punkt ${nazwa}?`, podstawa: 'art. 28', waga: 'krytyczny', frazy: ['fraza'],
  warunek: 'Warunek przykładowy.', przepisy: [PRZEPIS], ...zmiany,
});
const tresc = (...punkty: PunktListy[]) => ({ nazwa: 'Umowa powierzenia', stan_prawny: '2026-01-01', punkty });
const poprzednia = tresc(punkt('audyt', 'Audyt'), punkt('naruszenia', 'Naruszenia', { frazy: ['stara fraza'] }));
const wersja = (zmiany: Partial<WersjaListy> = {}): WersjaListy => ({
  lista: { id: 'umowa_powierzenia', nazwa: 'Umowa powierzenia' }, numer: '2.4', stan: 'szkic', rewizja: 5, powod: null,
  obowiazuje_od: null, tresc: tresc(punkt('audyt', 'Audyt'), punkt('naruszenia', 'Naruszenia')),
  poprzednia: { numer: '2.3', tresc: poprzednia }, obowiazujaca: '2.3', po_wycofaniu: '2.3', wlasny: false,
  wlasne_szkice: true, ocena: { dokumenty: 2, sprawdzone: 0, rozne: 0, zaliczone: false },
  dokumenty: ['d1', 'd2'].map((id) => ({
    id, nazwa: `Dokument ${id}`, oczekiwane: { audyt: 'jest', naruszenia: 'brak' }, wyniki: null, poprzednie: null,
  })),
  ...zmiany,
});
const zaliczone = { dokumenty: 2, sprawdzone: 2, rozne: 0, zaliczone: true };

const jako = (...role: RolaIskt[]) => ({ stan: { ...ADMINISTRATOR, role } });
const naglowek = (name: string) => screen.findByRole('heading', { level: 1, name });
const przycisk = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const opis = (p: HTMLElement) => document.getElementById(p.getAttribute('aria-describedby')!)!.textContent;
const status = async (tekst: string) =>
  waitFor(() => expect(screen.getAllByRole('status').map((a) => a.textContent)).toContain(tekst));

async function szkic(w: WersjaListy | (() => WersjaListy), trasy: Trasy = {}, role: RolaIskt[] = ['ekspert']) {
  const wynik = otworz('/listy/umowa_powierzenia/wersje/2.4', {
    [`GET ${ADRES}`]: () => ({ status: 200, tresc: typeof w === 'function' ? w() : w }),
    'GET /api/redakcja/regulacje': () => ({ status: 200, tresc: regulacje }),
    'GET /api/redakcja/listy': () => ({ status: 200, tresc: [] }),
    ...trasy,
  }, jako(...role));
  await naglowek('Umowa powierzenia, szkic wersji 2.4');
  await waitFor(() => expect(wynik.wywolania.some((x) => x.trasa.endsWith('/regulacje'))).toBe(true));
  return wynik;
}

describe('listy', () => {
  const lista = (zmiany: Partial<ListaKontrolna> = {}): ListaKontrolna => ({
    id: 'umowa_powierzenia', nazwa: 'Umowa powierzenia', obowiazujaca: null, wersje: [], ...zmiany,
  });
  const otworzListy = (listy: ListaKontrolna[], role: RolaIskt[] = ['ekspert'], trasy: Trasy = {}) =>
    otworz('/listy', { 'GET /api/redakcja/listy': () => ({ status: 200, tresc: listy }), ...trasy }, jako(...role));

  it('pusta ma treść z karty', async () => {
    otworzListy([]);
    await screen.findByText('Nie ma jeszcze list. Dodaj pierwszą.');
  });

  it('wycofana jedyna wersja: wyjaśnienie, dlaczego lista zniknęła z Worda', async () => {
    otworzListy([lista({ wersje: [{ numer: '1.0', stan: 'wycofana', obowiazuje_od: '2026-01-01T00:00:00Z' }] })], ['zatwierdzajacy']);
    await screen.findByText('Żadna wersja tej listy nie obowiązuje, więc klienci nie widzą jej w Wordzie.');
    expect(screen.queryByRole('button', { name: /szkic/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Dodaj listę' })).toBeNull();
  });

  it('nowa lista otwiera swój szkic, a powtórzona nazwa ma komunikat przy polu', async () => {
    let status = 409;
    otworzListy([], ['ekspert'], {
      'POST /api/redakcja/listy': () =>
        status === 409 ? { status, tresc: { kod: 'lista_istnieje' } } : { status, tresc: { lista: 'umowa_powierzenia', numer: '2.4' } },
      [`GET ${ADRES}`]: () => ({ status: 200, tresc: wersja() }),
    });
    await screen.findByText(/Nie ma jeszcze list/);
    kliknij('Dodaj listę');
    wpisz('Nazwa listy', 'Umowa powierzenia');
    kliknij('Dodaj listę');
    await screen.findByText('Lista o tej nazwie już istnieje.');
    expect(document.activeElement).toBe(screen.getByLabelText('Nazwa listy'));
    status = 201;
    kliknij('Dodaj listę');
    await naglowek('Umowa powierzenia, szkic wersji 2.4');
  });
});

describe('szkic', () => {
  it('pokazuje obowiązującą wersję i słowem „zmieniony” punkty inne niż w niej', async () => {
    await szkic(wersja());
    await screen.findByText('Klienci pracują na wersji 2.3 do czasu publikacji. Zmienione punkty: 1.');
    const punkty = within(screen.getByRole('list', { name: 'Punkty listy' })).getAllByRole('button');
    expect(punkty.map((p) => p.textContent)).toEqual(['1. Audyt', '2. Naruszenia, zmieniony']);
    fireEvent.click(punkty[1]!);
    expect((screen.getByLabelText('Nazwa punktu') as HTMLInputElement).value).toBe('Naruszenia');
    expect(punkty[1]!.getAttribute('aria-current')).toBe('true');
  });

  it('zapis wysyła rewizję, powód i frazy bez pustych wierszy, a potem zostaje na punkcie', async () => {
    let w = wersja();
    const { zapisy } = await szkic(() => w, {
      [`PUT ${ADRES}`]: (t: SzkicDane) => {
        w = wersja({ rewizja: 6, tresc: t.tresc });
        return { status: 200, tresc: { rewizja: 6 } };
      },
    });
    kliknij('2. Naruszenia, zmieniony');
    wpisz('Czego szukać w Wordzie', 'pierwsza fraza\n\n naruszeni* \n');
    wpisz('Powód zmiany', 'Nowe frazy');
    kliknij('Zapisz szkic');
    await status('Szkic jest zapisany.');
    expect(zapisy()[0]!.tresc).toMatchObject({
      rewizja: 5, powod: 'Nowe frazy', tresc: { punkty: [{ id: 'audyt' }, { frazy: ['pierwsza fraza', 'naruszeni*'] }] },
    });
    expect((screen.getByLabelText('Nazwa punktu') as HTMLInputElement).value).toBe('Naruszenia');
    expect((screen.getByLabelText('Powód zmiany') as HTMLTextAreaElement).value).toBe('');
  });

  it('w trakcie zapisu i odświeżenia pola są zablokowane, więc nic wpisanego nie ginie', async () => {
    let zapisano!: () => void;
    let odswiezono: (() => void) | undefined;
    let w = wersja();
    let opoznij = false;
    await szkic(w, {
      [`GET ${ADRES}`]: () =>
        opoznij ? new Promise((ok) => (odswiezono = () => ok({ status: 200, tresc: w }))) : { status: 200, tresc: w },
      [`PUT ${ADRES}`]: (t: SzkicDane) =>
        new Promise((ok) => (zapisano = () => {
          w = wersja({ rewizja: 6, tresc: t.tresc });
          ok({ status: 200, tresc: { rewizja: 6 } });
        })),
    });
    const pole = () => screen.getByLabelText('Pytanie kontrolne') as HTMLTextAreaElement;
    const zablokowane = () => pole().closest('fieldset')!.disabled;
    wpisz('Pytanie kontrolne', 'Czy to pytanie zostanie?');
    wpisz('Powód zmiany', 'Nowe pytanie');
    expect(zablokowane()).toBe(false);
    opoznij = true;
    kliknij('Zapisz szkic');
    await waitFor(() => expect(zapisano).toBeTruthy());
    expect(zablokowane()).toBe(true);
    zapisano();
    await waitFor(() => expect(odswiezono).toBeTruthy());
    expect(zablokowane()).toBe(true);
    odswiezono!();
    await status('Szkic jest zapisany.');
    expect(zablokowane()).toBe(false);
    expect(pole().value).toBe('Czy to pytanie zostanie?');
  });

  it('po nieudanym zapisie pola są znów aktywne z wpisanym tekstem', async () => {
    await szkic(wersja(), { [`PUT ${ADRES}`]: () => ({ status: 500, tresc: {} }) });
    wpisz('Pytanie kontrolne', 'Czy to pytanie zostanie?');
    kliknij('Zapisz szkic');
    await screen.findByRole('alert');
    const pole = screen.getByLabelText('Pytanie kontrolne') as HTMLTextAreaElement;
    expect([pole.value, pole.closest('fieldset')!.disabled]).toEqual(['Czy to pytanie zostanie?', false]);
  });

  it.each([
    ['Pytanie kontrolne', '', 'Wpisz pytanie kontrolne.'],
    ['Podstawa prawna', '', 'Uzupełnij podstawę prawną.'],
    ['Czego szukać w Wordzie', '', 'Dodaj co najmniej jedną frazę.'],
    ['Kiedy punkt jest spełniony', '', 'Uzupełnij warunek spełnienia.'],
    ['Proponowany zapis', 'x'.repeat(4001), 'Zapis jest za długi.'],
  ])('W-06/K5: błąd pola „%s” ma treść z karty, fokus i nic nie wysyła', async (etykieta, wartosc, tekst) => {
    const { zapisy } = await szkic(wersja());
    kliknij('2. Naruszenia, zmieniony');
    wpisz(etykieta, wartosc);
    // Błąd jest w innym punkcie niż otwarty, więc zapis ma do niego wrócić.
    kliknij('1. Audyt');
    kliknij('Zapisz szkic');
    expect((await screen.findByRole('alert')).textContent).toBe(tekst);
    expect(document.activeElement).toBe(screen.getByLabelText(etykieta));
    expect(zapisy()).toEqual([]);
  });

  it('nowy punkt wymaga przepisu i wagi, a wybrany przepis wypełnia podstawę', async () => {
    const { zapisy } = await szkic(wersja({ tresc: tresc() }));
    await screen.findByText('Ta wersja nie ma jeszcze punktów. Dodaj pierwszy.');
    kliknij('Zapisz szkic');
    await screen.findByText('Dodaj co najmniej jeden punkt.');
    kliknij('Dodaj punkt');
    wpisz('Nazwa punktu', 'Nowy zapis');
    kliknij('Zapisz szkic');
    await screen.findByText('Wybierz co najmniej jeden przepis.');
    await screen.findByText('Wybierz wagę.');
    wpisz('Dodaj przepis', PRZEPIS);
    expect((screen.getByLabelText('Podstawa prawna') as HTMLInputElement).value).toBe('art. 28, Ustawa przykładowa');
    expect(within(screen.getByRole('list', { name: 'Przepisy punktu' })).getByText(/art\. 28.*od 25\.05\.2018/)).toBeTruthy();
    expect(zapisy()).toEqual([]);
  });

  it('konflikt pokazuje różnicę między zapisaną a własną treścią i pozwala wczytać zapisaną', async () => {
    let w = wersja();
    await szkic(() => w, { [`PUT ${ADRES}`]: () => ({ status: 409, tresc: { kod: 'konflikt_wersji' } }) });
    wpisz('Pytanie kontrolne', 'Czy moje pytanie zostało?');
    wpisz('Powód zmiany', 'Moja zmiana');
    w = wersja({ rewizja: 6, tresc: tresc(punkt('audyt', 'Audyt', { pytanie: 'Czy obce pytanie zostało?' }), punkt('naruszenia', 'Naruszenia')) });
    kliknij('Zapisz szkic');
    const alarm = await screen.findByRole('alert');
    expect(alarm.textContent).toContain('Ktoś inny zapisał ten szkic. Twoja zmiana nie jest zapisana.');
    expect(within(alarm).getAllByRole('definition').map((d) => d.textContent)).toEqual([
      'Zapisane: Czy obce pytanie zostało?', 'Twoje: Czy moje pytanie zostało?',
    ]);
    expect((screen.getByLabelText('Pytanie kontrolne') as HTMLTextAreaElement).value).toBe('Czy moje pytanie zostało?');
    kliknij('Wczytaj zapisaną wersję');
    await waitFor(() =>
      expect((screen.getByLabelText('Pytanie kontrolne') as HTMLTextAreaElement).value).toBe('Czy obce pytanie zostało?'),
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('#40: niezapisane zmiany w szkicu', () => {
  const INNA = '/api/redakcja/listy/regulamin/wersje/1.0';
  const pytanie = () => (screen.getByLabelText('Pytanie kontrolne') as HTMLTextAreaElement).value;
  const lista = (id: string, nazwa: string, numer: string): ListaKontrolna => ({
    id, nazwa, obowiazujaca: null, wersje: [{ numer, stan: 'szkic', obowiazuje_od: null }],
  });
  const LISTY = [lista('umowa_powierzenia', 'Umowa powierzenia', '2.4'), lista('regulamin', 'Regulamin', '1.0')];
  const trasy: Trasy = {
    'GET /api/redakcja/listy': () => ({ status: 200, tresc: LISTY }),
    [`GET ${INNA}`]: () => ({ status: 200, tresc: wersja({ lista: { id: 'regulamin', nazwa: 'Regulamin' }, numer: '1.0' }) }),
  };
  /** Czy przeglądarka zapytałaby przed zamknięciem karty. */
  const ostrzega = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

  it.each<[string, () => void, string]>([
    ['odnośnik w menu', () => fireEvent.click(screen.getByRole('link', { name: 'Przepisy' })), 'Przepisy'],
    ['odnośnik na stronie', () => fireEvent.click(screen.getByRole('link', { name: 'Wszystkie listy' })), 'Listy kontrolne'],
    ['wybór innej listy', () => wpisz('Lista', 'regulamin'), 'Regulamin, szkic wersji 1.0'],
  ])('%s: „Zostań” zachowuje treść, a „Wyjdź bez zapisu” przechodzi dalej', async (_nazwa, wyjdz, cel) => {
    await szkic(wersja(), trasy);
    await screen.findByLabelText('Lista');
    wpisz('Pytanie kontrolne', 'Czy to pytanie zostanie?');
    wyjdz();
    const okno = await screen.findByRole('dialog', { name: 'Wyjść bez zapisu?' });
    expect(okno.textContent).toContain('Zmiany w szkicu nie są zapisane.');
    kliknij('Zostań');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(pytanie()).toBe('Czy to pytanie zostanie?');
    await naglowek('Umowa powierzenia, szkic wersji 2.4');

    wyjdz();
    await screen.findByRole('dialog', { name: 'Wyjść bez zapisu?' });
    kliknij('Wyjdź bez zapisu');
    await naglowek(cel);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(ostrzega()).toBe(false);
  });

  it('bez zmian i po zapisie nie ma okna ani ostrzeżenia przeglądarki, a ze zmianą ostrzeżenie jest', async () => {
    let w = wersja();
    await szkic(() => w, {
      ...trasy,
      [`PUT ${ADRES}`]: (t: SzkicDane) => {
        w = wersja({ rewizja: 6, tresc: t.tresc });
        return { status: 200, tresc: { rewizja: 6 } };
      },
    });
    expect(ostrzega()).toBe(false);
    wpisz('Pytanie kontrolne', 'Czy to pytanie zostanie?');
    expect(ostrzega()).toBe(true);
    kliknij('Zapisz szkic');
    await status('Szkic jest zapisany.');
    // Nasłuch znika w useEffect, czyli chwilę po napisie o zapisie.
    await waitFor(() => expect(ostrzega()).toBe(false));
    fireEvent.click(screen.getByRole('link', { name: 'Przepisy' }));
    await naglowek('Przepisy');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('udany zapis i awaria odczytu: szkic i sukces zostają, a po ponowieniu można pisać dalej', async () => {
    let w = wersja();
    let dziala = true;
    await szkic(w, {
      [`GET ${ADRES}`]: () => (dziala ? { status: 200, tresc: w } : { status: 500, tresc: {} }),
      [`PUT ${ADRES}`]: (t: SzkicDane) => {
        w = wersja({ rewizja: 6, tresc: t.tresc });
        return { status: 200, tresc: { rewizja: 6 } };
      },
    });
    wpisz('Pytanie kontrolne', 'Czy to pytanie zostanie?');
    dziala = false;
    kliknij('Zapisz szkic');
    await status('Szkic jest zapisany.');
    expect(screen.getByRole('alert').textContent).toContain('Nie udało się pobrać danych. Spróbuj ponownie.');
    expect(pytanie()).toBe('Czy to pytanie zostanie?');
    expect(screen.getByLabelText('Pytanie kontrolne').closest('fieldset')!.disabled).toBe(true);
    await waitFor(() => expect(ostrzega()).toBe(false));
    dziala = true;
    kliknij('Spróbuj ponownie');
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(pytanie()).toBe('Czy to pytanie zostanie?');
    expect(screen.getByLabelText('Pytanie kontrolne').closest('fieldset')!.disabled).toBe(false);
  });

  it('konflikt i awaria odczytu: własna treść zostaje do udanego wczytania', async () => {
    let w = wersja();
    let dziala = true;
    await szkic(w, {
      [`GET ${ADRES}`]: () => (dziala ? { status: 200, tresc: w } : { status: 500, tresc: {} }),
      [`PUT ${ADRES}`]: () => ({ status: 409, tresc: { kod: 'konflikt_wersji' } }),
    });
    wpisz('Pytanie kontrolne', 'Czy moje pytanie zostało?');
    w = wersja({ rewizja: 6, tresc: tresc(punkt('audyt', 'Audyt', { pytanie: 'Czy obce pytanie zostało?' })) });
    kliknij('Zapisz szkic');
    await screen.findByRole('button', { name: 'Wczytaj zapisaną wersję' });
    dziala = false;
    kliknij('Wczytaj zapisaną wersję');
    await screen.findByRole('button', { name: 'Spróbuj ponownie' });
    expect(pytanie()).toBe('Czy moje pytanie zostało?');
    expect(ostrzega()).toBe(true);
    dziala = true;
    kliknij('Wczytaj zapisaną wersję');
    await waitFor(() => expect(pytanie()).toBe('Czy obce pytanie zostało?'));
    expect(ostrzega()).toBe(false);
  });
});

describe('testy na dokumentach', () => {
  it('bez dokumentów: treść z karty i link', async () => {
    await szkic(wersja({ dokumenty: [], ocena: { dokumenty: 0, sprawdzone: 0, rozne: 0, zaliczone: false } }));
    await status('Dodaj umowy testowe, aby uruchomić testy.');
    expect(screen.queryByRole('button', { name: 'Uruchom testy' })).toBeNull();
  });

  it('postęp, przerwanie po bieżącym dokumencie i odczyt zapisanych wyników', async () => {
    let odpowiedz!: () => void;
    let w = wersja();
    const { zapisy } = await szkic(() => w, {
      [`POST ${ADRES}/testy`]: () => new Promise((ok) => (odpowiedz = () => ok({ status: 200, tresc: {} }))),
    });
    kliknij('Uruchom testy');
    await status('Testujemy: 0 z 2 dokumentów');
    kliknij('Przerwij');
    w = wersja({ ocena: { dokumenty: 2, sprawdzone: 1, rozne: 0, zaliczone: false } });
    await waitFor(() => expect(odpowiedz).toBeTruthy());
    odpowiedz();
    await status('Sprawdzone dokumenty: 1 z 2.');
    expect(zapisy()).toEqual([{ trasa: `POST ${ADRES}/testy`, tresc: { umowa: 'd1' } }]);
  });

  it('udane testy mają treść z karty, a awaria mówi, że szkic jest zapisany', async () => {
    let w = wersja();
    let status_ = 500;
    await szkic(() => w, { [`POST ${ADRES}/testy`]: () => ({ status: status_, tresc: {} }) });
    kliknij('Uruchom testy');
    expect((await screen.findByRole('alert')).textContent).toBe('Nie udało się uruchomić testów. Szkic jest zapisany.');
    status_ = 200;
    w = wersja({ ocena: zaliczone });
    await waitFor(() => przycisk('Uruchom testy'));
    kliknij('Uruchom testy');
    await status('Testy przeszły. Możesz przekazać wersję do zatwierdzenia.');
  });

  it('różnice: treść z karty i porównanie z oczekiwanym wynikiem i poprzednią wersją', async () => {
    const [d1, d2] = wersja().dokumenty;
    await szkic(wersja({
      ocena: { dokumenty: 2, sprawdzone: 2, rozne: 2, zaliczone: false },
      dokumenty: [
        { ...d1!, wyniki: { audyt: 'brak', naruszenia: 'brak' }, poprzednie: { audyt: 'jest', naruszenia: 'brak' } },
        { ...d2!, wyniki: { audyt: 'jest', naruszenia: 'jest' }, poprzednie: null },
      ],
    }));
    await status('2 wyniki różnią się od oczekiwanych. Popraw szkic albo oczekiwany wynik.');
    const [, ...wiersze] = within(screen.getByRole('region', { name: 'Różnice w wynikach testów' })).getAllByRole('row');
    expect(wiersze.map((r) => [...(r as HTMLTableRowElement).cells].map((k) => k.textContent))).toEqual([
      ['Dokument d1', 'Audyt, krytyczny', 'Zapis jest', 'Brakuje zapisu', 'Zapis jest', 'Inny niż oczekiwany'],
      ['Dokument d2', 'Naruszenia, krytyczny', 'Brakuje zapisu', 'Zapis jest', 'brak punktu', 'Inny niż oczekiwany'],
    ]);
  });

  it('niezapisane zmiany blokują testy i publikację z widocznym powodem', async () => {
    await szkic(wersja({ ocena: zaliczone }), {}, ['ekspert', 'zatwierdzajacy']);
    expect(przycisk('Zatwierdź i opublikuj').disabled).toBe(false);
    wpisz('Nazwa punktu', 'Inna nazwa');
    expect(przycisk('Uruchom testy').disabled).toBe(true);
    expect(opis(przycisk('Uruchom testy'))).toBe('Zapisz szkic, aby uruchomić testy na nowej treści.');
    expect(przycisk('Zatwierdź i opublikuj').disabled).toBe(true);
  });
});

describe('publikacja', () => {
  it.each<[string, Partial<WersjaListy>, RolaIskt[], string]>([
    ['W-06/K1: bez testów', {}, ['zatwierdzajacy'], 'Uruchom testy, aby odblokować zatwierdzenie.'],
    ['ekspert', { ocena: zaliczone }, ['ekspert'], 'Publikować może tylko osoba zatwierdzająca.'],
    ['W-06/K7: własny szkic', { ocena: zaliczone, wlasny: true, wlasne_szkice: false }, ['ekspert', 'zatwierdzajacy'], 'Ten szkic musi zatwierdzić inna osoba niż jego autor.'],
  ])('%s: przycisk nieaktywny z widocznym powodem', async (_nazwa, zmiany, role, powod) => {
    await szkic(wersja(zmiany), {}, role);
    const p = przycisk('Zatwierdź i opublikuj');
    expect(p.disabled).toBe(true);
    expect(opis(p)).toBe(powod);
  });

  it('W-06/K6: własny szkic wymaga uzasadnienia przy polu, a po publikacji jest komunikat z numerem', async () => {
    let w = wersja({ ocena: zaliczone, wlasny: true });
    const { zapisy } = otworz('/listy/umowa_powierzenia/wersje/2.4', {
      [`GET ${ADRES}`]: () => ({ status: 200, tresc: w }),
      [`POST ${ADRES}/publikacja`]: ({ uzasadnienie }: { uzasadnienie: string | null }) => {
        if (!uzasadnienie) return { status: 422, tresc: { kod: 'uzasadnienie' } };
        w = wersja({ stan: 'opublikowana', obowiazujaca: '2.4', obowiazuje_od: '2026-12-27T10:00:00Z' });
        return { status: 200, tresc: { obowiazuje_od: w.obowiazuje_od } };
      },
    }, jako('zatwierdzajacy'));
    await naglowek('Umowa powierzenia, szkic wersji 2.4');
    kliknij('Zatwierdź i opublikuj');
    await screen.findByText('Wpisz uzasadnienie zatwierdzenia własnego szkicu.');
    const pole = screen.getByLabelText('Uzasadnienie zatwierdzenia własnego szkicu');
    expect(document.activeElement).toBe(pole);
    wpisz('Uzasadnienie zatwierdzenia własnego szkicu', 'Druga osoba jest na urlopie');
    kliknij('Zatwierdź i opublikuj');
    await status('Opublikowano wersję 2.4.');
    expect(zapisy()[1]!.tresc).toEqual({ rewizja: 5, od: null, uzasadnienie: 'Druga osoba jest na urlopie' });
    await naglowek('Umowa powierzenia, wersja 2.4');
    expect(screen.queryByRole('button', { name: 'Zapisz szkic' })).toBeNull();
  });

  it.each([
    ['2.3', 'Klienci wrócą do wersji 2.3.'],
    [null, 'To jedyna obowiązująca wersja. Lista zniknie z Worda, dopóki nie opublikujesz następnej.'],
  ])('wycofanie (potem %s) wymaga potwierdzenia i mówi o skutku', async (po_wycofaniu, skutek) => {
    let w = wersja({ stan: 'opublikowana', obowiazujaca: '2.4', obowiazuje_od: '2026-01-01T00:00:00Z', po_wycofaniu });
    const { zapisy } = otworz('/listy/umowa_powierzenia/wersje/2.4', {
      [`GET ${ADRES}`]: () => ({ status: 200, tresc: w }),
      [`POST ${ADRES}/wycofanie`]: () => {
        w = { ...w, stan: 'wycofana', obowiazujaca: po_wycofaniu };
        return { status: 200, tresc: {} };
      },
    }, jako('zatwierdzajacy'));
    await naglowek('Umowa powierzenia, wersja 2.4');
    kliknij('Wycofaj');
    expect(screen.getByRole('dialog').textContent).toContain(skutek);
    expect(zapisy()).toEqual([]);
    kliknij('Wycofaj wersję');
    await status('Wycofano wersję 2.4.');
  });
});

describe('przepisy', () => {
  it('pusta strona, a odmowa z datami ma treść z karty przy polu', async () => {
    let dane: Regulacja[] = [];
    otworz('/przepisy', {
      'GET /api/redakcja/regulacje': () => ({ status: 200, tresc: dane }),
      'POST /api/redakcja/regulacje': () => ({ status: 422, tresc: { kod: 'regulacja' } }),
      'POST /api/redakcja/regulacje/r1/przepisy': () => ({ status: 422, tresc: { kod: 'daty_nachodza' } }),
    }, jako('ekspert'));
    await screen.findByText('Nie ma jeszcze przepisów. Dodaj pierwszą regulację.');
    kliknij('Dodaj regulację');
    dane = regulacje;
    kliknij('Zapisz regulację');
    expect((await screen.findByRole('alert')).textContent).toBe('Podaj nazwę, numer i link do źródła.');
    posprzataj();

    otworz('/przepisy', {
      'GET /api/redakcja/regulacje': () => ({ status: 200, tresc: dane }),
      'POST /api/redakcja/regulacje/r1/przepisy': () => ({ status: 422, tresc: { kod: 'daty_nachodza' } }),
    }, jako('ekspert'));
    fireEvent.click(await screen.findByRole('button', { name: 'Dodaj przepis: Ustawa przykładowa' }));
    kliknij('Zapisz przepis');
    expect((await screen.findByRole('alert')).textContent).toBe('Daty tego przepisu nakładają się na inną wersję.');
    expect(document.activeElement).toBe(screen.getByLabelText('Obowiązuje od'));
  });

  it('ponowienie po utracie odpowiedzi ma tę samą operację, a nowy formularz inną', async () => {
    let status = 500;
    const { zapisy } = otworz('/przepisy', {
      'GET /api/redakcja/regulacje': () => ({ status: 200, tresc: [] }),
      'POST /api/redakcja/regulacje': () => ({ status, tresc: status === 409 ? { kod: 'operacja_uzyta' } : { id: 'r1' } }),
    }, jako('ekspert'));
    await screen.findByText(/Nie ma jeszcze przepisów/);
    kliknij('Dodaj regulację');
    kliknij('Zapisz regulację');
    await screen.findByText('Nie udało się zapisać. Wpisane dane zostały. Spróbuj ponownie.');
    status = 409;
    kliknij('Zapisz regulację');
    await screen.findByText('Ten formularz jest już zapisany, ale z inną treścią. Odśwież i sprawdź zapisane dane.');
    status = 201;
    kliknij('Zapisz regulację');
    await screen.findByText('Zapisano.');
    kliknij('Dodaj regulację');
    kliknij('Zapisz regulację');
    await waitFor(() => expect(zapisy()).toHaveLength(4));
    const operacje = zapisy().map((z) => (z.tresc as { operacja: string }).operacja);
    expect(operacje[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect([operacje[1], operacje[2]]).toEqual([operacje[0], operacje[0]]);
    expect(operacje[3]).not.toBe(operacje[0]);
  });

  it('zatwierdzający widzi przepisy bez przycisków zmiany', async () => {
    otworz('/przepisy', { 'GET /api/redakcja/regulacje': () => ({ status: 200, tresc: regulacje }) }, jako('zatwierdzajacy'));
    await screen.findByRole('rowheader', { name: 'art. 28' });
    expect(screen.queryByRole('button', { name: /Dodaj|Zmień/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'źródło' }).getAttribute('href')).toBe('https://prawo.example');
  });
});

describe('dokumenty testowe', () => {
  it('nowy dokument wymaga wyniku każdego punktu i oświadczenia o fikcyjności', async () => {
    const { zapisy } = otworz('/dokumenty-testowe', {
      'GET /api/redakcja/umowy-testowe': () => ({ status: 200, tresc: [] }),
      'GET /api/redakcja/listy': () => ({
        status: 200,
        tresc: [{ id: 'umowa_powierzenia', nazwa: 'Umowa powierzenia', obowiazujaca: null, wersje: [{ numer: '2.4', stan: 'szkic', obowiazuje_od: null }] }],
      }),
      [`GET ${ADRES}`]: () => ({ status: 200, tresc: wersja() }),
      'POST /api/redakcja/umowy-testowe': ({ fikcyjna }: { fikcyjna: boolean }) =>
        fikcyjna ? { status: 201, tresc: { id: 'd1' } } : { status: 422, tresc: { kod: 'fikcyjna' } },
    }, jako('ekspert'));
    await screen.findByText('Dodaj umowy testowe, aby uruchomić testy.');
    kliknij('Dodaj dokument');
    await screen.findByLabelText('Audyt');
    wpisz('Nazwa dokumentu', 'Umowa przykładowa');
    wpisz('Tekst dokumentu', 'Tekst przykładowy');
    wpisz('Audyt', 'jest');
    kliknij('Zapisz dokument');
    await screen.findAllByText('Wybierz oczekiwany wynik każdego punktu.');
    expect(document.activeElement).toBe(screen.getByLabelText('Naruszenia'));
    expect(zapisy()).toEqual([]);
    wpisz('Naruszenia', 'brak');
    kliknij('Zapisz dokument');
    await screen.findByText('Potwierdź, że dokument jest fikcyjny.');
    fireEvent.click(screen.getByLabelText('Dokument jest fikcyjny i nie ma prawdziwych danych'));
    kliknij('Zapisz dokument');
    await status('Zapisano.');
    expect(zapisy().at(-1)!.tresc).toEqual({
      lista: 'umowa_powierzenia', nazwa: 'Umowa przykładowa', tekst: 'Tekst przykładowy', fikcyjna: true,
      oczekiwane: { audyt: 'jest', naruszenia: 'brak' }, oczekiwany_rodzaj: null, operacja: expect.any(String),
    });
    // Odmowa i ponowienie to to samo dodanie.
    expect(new Set(zapisy().map((z) => (z.tresc as { operacja: string }).operacja)).size).toBe(1);
  });
});
