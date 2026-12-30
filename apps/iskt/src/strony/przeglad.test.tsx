// @vitest-environment happy-dom
/** Przegląd ogólny i rozpoznawanie dokumentu w panelu ISKT (W-19). */
import type {
  DokumentTestu, ListaKontrolna, OcenaTestow, PunktListy, RolaIskt, SygnalyListy, SzkicDane, TrescListy, WersjaListy,
} from '@redacta/kontrakt';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ADMINISTRATOR, kliknij, otworz, posprzataj, wpisz, type Trasy } from '../testy.tsx';

afterEach(posprzataj);

const PRZEPIS = '00000000-0000-4000-8000-0000000000c1';
const regulacje = [{
  id: 'r1', nazwa: 'Ustawa przykładowa', numer: '1', zrodlo: 'https://prawo.example', wersja: 1,
  przepisy: [{ id: PRZEPIS, oznaczenie: 'art. 28', tresc: 'Treść', od: '2018-05-25', do: null, wersja: 1 }],
}];
const punkt = (id: string, nazwa: string, zmiany: Partial<PunktListy> = {}): PunktListy => ({
  id, nazwa, pytanie: `Czy dokument ma punkt ${nazwa}?`, podstawa: 'art. 28', waga: 'istotny', frazy: ['fraza'],
  warunek: 'Warunek przykładowy.', przepisy: [PRZEPIS], ...zmiany,
});
const SYGNALY: SygnalyListy = {
  dane: { minimum: 1, frazy: ['kart* zawodnik*'] },
  przetwarzanie: { minimum: 2, frazy: ['spis drużyny', 'archiwum klubu'] },
  ai: { minimum: 1, frazy: ['robot sędziujący'] },
};
const ogolna = (zmiany: Partial<TrescListy> = {}): TrescListy => ({
  nazwa: 'Przegląd przykładowy', stan_prawny: '2026-01-01', sygnaly: SYGNALY,
  punkty: [
    punkt('opiekun', 'Opiekun księgi', { rodzaj: 'informacja', sygnal: 'przetwarzanie' }),
    punkt('koszulka', 'Numer koszulki', { rodzaj: 'sygnal', sygnal: 'dane' }),
  ],
  ...zmiany,
});
const szczegolowa = (zmiany: Partial<TrescListy> = {}): TrescListy => ({
  nazwa: 'Umowa klubowa', stan_prawny: '2026-01-01', punkty: [punkt('audyt', 'Audyt', { waga: 'krytyczny' })], ...zmiany,
});
const OCENA: OcenaTestow = { dokumenty: 0, sprawdzone: 0, rozne: 0, zaliczone: false };
const wersja = (rodzaj: 'ogolna' | 'szczegolowa', tresc: TrescListy, zmiany: Partial<WersjaListy> = {}): WersjaListy => ({
  lista: { id: rodzaj, nazwa: tresc.nazwa, rodzaj }, numer: '1.0', stan: 'szkic', rewizja: 1, powod: null, obowiazuje_od: null,
  tresc, poprzednia: null, obowiazujaca: null, po_wycofaniu: null, wlasny: false, wlasne_szkice: true, ocena: OCENA,
  dokumenty: [], ...zmiany,
});
const LISTY: ListaKontrolna[] = [
  { id: 'ogolna', nazwa: 'Przegląd przykładowy', rodzaj: 'ogolna', obowiazujaca: null, wersje: [{ numer: '1.0', stan: 'szkic', obowiazuje_od: null }] },
  { id: 'szczegolowa', nazwa: 'Umowa klubowa', rodzaj: 'szczegolowa', obowiazujaca: '1.0', wersje: [{ numer: '1.0', stan: 'opublikowana', obowiazuje_od: '2026-01-01T00:00:00Z' }] },
];
const adres = (rodzaj: string) => `/api/redakcja/listy/${rodzaj}/wersje/1.0`;
const jako = (...role: RolaIskt[]) => ({ stan: { ...ADMINISTRATOR, role } });
const grupa = (name: string) => within(screen.getByRole('group', { name }));
const zmien = (pole: HTMLElement, value: string) => fireEvent.change(pole, { target: { value } });
const opcje = (etykieta: string) => [...(screen.getByLabelText(etykieta) as HTMLSelectElement).options].map((o) => o.textContent);
const alarmy = () => screen.getAllByRole('alert').map((a) => a.textContent);

/** Otwiera wersję; `PUT` zapamiętuje treść, więc następny odczyt ją oddaje. */
async function strona(w: WersjaListy, trasy: Trasy = {}, role: RolaIskt[] = ['ekspert', 'zatwierdzajacy']) {
  let teraz = w;
  const wynik = otworz(`/listy/${w.lista.id}/wersje/1.0`, {
    'GET /api/redakcja/regulacje': () => ({ status: 200, tresc: regulacje }),
    'GET /api/redakcja/listy': () => ({ status: 200, tresc: LISTY }),
    [`GET ${adres('ogolna')}`]: () => ({ status: 200, tresc: wersja('ogolna', ogolna()) }),
    [`GET ${adres(w.lista.id)}`]: () => ({ status: 200, tresc: teraz }),
    [`PUT ${adres(w.lista.id)}`]: (t: SzkicDane) => {
      teraz = { ...teraz, rewizja: teraz.rewizja + 1, tresc: t.tresc };
      return { status: 200, tresc: { rewizja: teraz.rewizja } };
    },
    ...trasy,
  }, jako(...role));
  await screen.findByRole('heading', { level: 1, name: /wersj/ });
  return { ...wynik, zapisana: () => (wynik.zapisy().at(-1)!.tresc as SzkicDane).tresc };
}

describe('strona Listy', () => {
  const otworzListy = (trasy: Trasy = {}) =>
    otworz('/listy', { 'GET /api/redakcja/listy': () => ({ status: 200, tresc: LISTY }), ...trasy }, jako('ekspert'));

  it('przegląd ogólny jest pierwszy z podpisem „w każdym dokumencie”, a lista szczegółowa go nie ma', async () => {
    otworzListy();
    await screen.findByRole('table');
    expect(screen.getAllByRole('rowheader').map((k) => k.textContent)).toEqual([
      'Przegląd przykładowy w każdym dokumencie', 'Umowa klubowa',
    ]);
    expect(screen.getByRole('link', { name: 'Otwórz szkic: Przegląd przykładowy' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Utwórz szkic: Umowa klubowa' })).toBeTruthy();
    expect(screen.getByText(/^Przegląd przykładowy działa w każdym dokumencie\./)).toBeTruthy();
  });

  it('formularz wysyła rodzaj, domyślnie szczegółowy, a drugi przegląd ma komunikat z karty przy polu', async () => {
    const { zapisy } = otworzListy({ 'POST /api/redakcja/listy': () => ({ status: 409, tresc: { kod: 'przeglad_istnieje' } }) });
    fireEvent.click(await screen.findByRole('button', { name: 'Dodaj listę' }));
    const rodzaj = screen.getByLabelText('Rodzaj listy') as HTMLSelectElement;
    expect(rodzaj.value).toBe('szczegolowa');
    wpisz('Nazwa listy', 'Drugi przegląd');
    wpisz('Rodzaj listy', 'ogolna');
    kliknij('Dodaj listę');
    await screen.findByText('Przegląd ogólny już istnieje. Utwórz jego nową wersję.');
    expect(document.activeElement).toBe(rodzaj);
    expect(zapisy()[0]!.tresc).toEqual({ nazwa: 'Drugi przegląd', rodzaj: 'ogolna' });
  });
});

describe('W-19/K1: szkic przeglądu ogólnego', () => {
  it('punkt ma rodzaj i kiedy go pokazywać, a nie ma wagi krytycznej; oba pola są wymagane', async () => {
    const { zapisy, zapisana } = await strona(wersja('ogolna', ogolna()));
    expect(opcje('Waga')).toEqual(['Wybierz', 'Istotny', 'Zalecany']);
    expect(opcje('Rodzaj punktu')).toEqual(['Wybierz', 'Informacja', 'Zwróć uwagę']);
    expect(opcje('Kiedy pokazywać')).toEqual([
      'Wybierz', 'Zawsze', 'Przy danych osobowych', 'Przy przetwarzaniu danych', 'Przy AI',
    ]);
    const opis = document.getElementById(screen.getByLabelText('Rodzaj punktu').getAttribute('aria-describedby')!)!;
    expect(opis.textContent).toBe(
      '„Informację” pokazujemy, gdy jej nie znaleźliśmy. „Zwróć uwagę” pokazujemy, gdy znaleźliśmy frazę.',
    );
    expect(screen.queryByText('Jak rozpoznać dokument')).toBeNull();

    kliknij('Dodaj punkt');
    wpisz('Nazwa punktu', 'Nowy punkt klubu');
    wpisz('Pytanie kontrolne', 'Czy dokument ma nowy punkt?');
    wpisz('Dodaj przepis', PRZEPIS);
    wpisz('Czego szukać w Wordzie', 'nowa fraza');
    wpisz('Kiedy punkt jest spełniony', 'Warunek przykładowy.');
    wpisz('Powód zmiany', 'Nowy punkt');
    kliknij('Zapisz szkic');
    await screen.findByText('Wybierz rodzaj punktu.');
    expect(alarmy()).toEqual(['Wybierz rodzaj punktu.', 'Wybierz, kiedy pokazywać punkt.', 'Wybierz wagę.']);
    expect(document.activeElement).toBe(screen.getByLabelText('Rodzaj punktu'));
    expect(zapisy()).toEqual([]);

    wpisz('Rodzaj punktu', 'sygnal');
    wpisz('Kiedy pokazywać', 'zawsze');
    wpisz('Waga', 'zalecany');
    kliknij('Zapisz szkic');
    await screen.findByText('Szkic jest zapisany.');
    expect(zapisana().punkty[2]).toMatchObject({ rodzaj: 'sygnal', sygnal: 'zawsze', waga: 'zalecany' });
    expect(zapisana().sygnaly).toEqual(SYGNALY);
  });

  it('zapisana już waga krytyczna ma komunikat z karty', async () => {
    const tresc = ogolna();
    tresc.punkty[0]!.waga = 'krytyczny';
    await strona(wersja('ogolna', tresc));
    kliknij('Zapisz szkic');
    await screen.findByText('Przegląd ogólny nie ma punktów krytycznych.');
  });

  it.each([
    ['Frazy sygnału', '', 'Dodaj co najmniej jedną frazę.'],
    ['Frazy sygnału', 'ab*', 'Popraw frazę „ab*”: od 2 do 200 znaków, gwiazdka tylko na końcu słowa po co najmniej 3 literach.'],
    ['Frazy sygnału', 'spis drużyny\nSpis  drużyny', 'Fraza „Spis  drużyny” się powtarza. Zostaw ją raz.'],
    ['Frazy sygnału', Array.from({ length: 51 }, (_, i) => `fraza ${i}`).join('\n'), 'Zostaw najwyżej 50 fraz.'],
    ['Ile fraz włącza sygnał', '', 'Podaj liczbę od 1 do liczby fraz.'],
    ['Ile fraz włącza sygnał', '0', 'Podaj liczbę od 1 do liczby fraz.'],
    ['Ile fraz włącza sygnał', '3', 'Podaj liczbę od 1 do liczby fraz.'],
  ])('sygnał, pole „%s”: %j daje komunikat przy polu, fokus i nic nie wysyła', async (etykieta, wartosc, tekst) => {
    const { zapisy } = await strona(wersja('ogolna', ogolna()));
    const pole = () => grupa('Przy przetwarzaniu danych').getByLabelText(etykieta);
    zmien(pole(), wartosc);
    kliknij('Zapisz szkic');
    await waitFor(() => expect(screen.queryAllByRole('alert').map((a) => a.textContent)).toContain(tekst));
    expect(pole().getAttribute('aria-invalid')).toBe('true');
    expect(zapisy()).toEqual([]);
  });

  it('nowy szkic bez sygnałów wymaga fraz każdego z nich i zapisuje frazy bez pustych wierszy', async () => {
    const bez = ogolna();
    delete bez.sygnaly;
    const { zapisana } = await strona(wersja('ogolna', bez));
    kliknij('Zapisz szkic');
    await waitFor(() => expect(alarmy()).toEqual(Array(3).fill('Dodaj co najmniej jedną frazę.')));
    expect(document.activeElement).toBe(grupa('Przy danych osobowych').getByLabelText('Frazy sygnału'));
    for (const nazwa of ['Przy danych osobowych', 'Przy przetwarzaniu danych', 'Przy AI']) {
      zmien(grupa(nazwa).getByLabelText('Frazy sygnału'), 'pierwsza\n\n druga ');
    }
    zmien(grupa('Przy AI').getByLabelText('Ile fraz włącza sygnał'), '2');
    wpisz('Powód zmiany', 'Pierwsze frazy');
    kliknij('Zapisz szkic');
    await screen.findByText('Szkic jest zapisany.');
    const frazy = ['pierwsza', 'druga'];
    expect(zapisana().sygnaly).toEqual({
      dane: { minimum: 1, frazy }, przetwarzanie: { minimum: 1, frazy }, ai: { minimum: 2, frazy },
    });
  });
});

describe('W-19/K3: jak rozpoznać dokument', () => {
  const sekcja = () => within(screen.getByRole('region', { name: 'Jak rozpoznać dokument' }));

  it('bez fraz ma stan pusty z karty i zapis bez nowych pól, a wpisane trafiają do treści', async () => {
    const { zapisana } = await strona(wersja('szczegolowa', szczegolowa()));
    expect(screen.queryByLabelText('Rodzaj punktu')).toBeNull();
    expect(opcje('Waga')).toContain('Krytyczny');
    sekcja().getByText('Bez tych fraz użytkownik musi wybrać listę ręcznie.');
    sekcja().getByText('Po tych frazach Redacta poznaje dokument i sama dołącza tę listę. Bez nich użytkownik wybiera listę ręcznie.');
    wpisz('Powód zmiany', 'Bez nowych pól');
    kliknij('Zapisz szkic');
    await screen.findByText('Szkic jest zapisany.');
    expect(Object.keys(zapisana()).sort()).toEqual(['nazwa', 'punkty', 'stan_prawny']);

    wpisz('Frazy z tytułu', 'umowa klubowa\n');
    wpisz('Frazy z treści', 'składka\nboisko\n szatni*');
    await waitFor(() => expect(opcje('Zastąpione punkty przeglądu')).toEqual(['Wybierz', 'Opiekun księgi', 'Numer koszulki']));
    wpisz('Zastąpione punkty przeglądu', 'opiekun');
    wpisz('Zastąpione punkty przeglądu', 'koszulka');
    kliknij('Usuń punkt przeglądu: Numer koszulki');
    expect(sekcja().queryByText('Bez tych fraz użytkownik musi wybrać listę ręcznie.')).toBeNull();
    wpisz('Powód zmiany', 'Frazy rozpoznania');
    kliknij('Zapisz szkic');
    await waitFor(() => expect(zapisana()).toMatchObject({
      rozpoznanie: { tytul: ['umowa klubowa'], tresc: ['składka', 'boisko', 'szatni*'] }, zastepuje: ['opiekun'],
    }));
  });

  it.each([
    ['', 'a1\nb2\nc3', 'Frazy z tytułu', 'Dodaj frazę z tytułu albo usuń frazy z treści.'],
    ['umowa*', '', 'Frazy z tytułu', 'Usuń gwiazdkę z frazy „umowa*”. Frazy z tytułu jej nie mają.'],
    ['umowa', 'składka\nboisko', 'Frazy z treści', 'Dodaj co najmniej 3 frazy z treści albo usuń wszystkie.'],
  ])('tytuł %j i treść %j: komunikat przy polu „%s” i fokus', async (tytul, tresc, etykieta, tekst) => {
    const { zapisy } = await strona(wersja('szczegolowa', szczegolowa()));
    wpisz('Frazy z tytułu', tytul);
    wpisz('Frazy z treści', tresc);
    kliknij('Zapisz szkic');
    await screen.findByText(tekst);
    expect(alarmy()).toEqual([tekst]);
    expect(document.activeElement).toBe(screen.getByLabelText(etykieta));
    expect(zapisy()).toEqual([]);
  });

  it('zastąpiony punkt, którego już nie ma w przeglądzie, ma komunikat od otwarcia i po odmowie API', async () => {
    let punkty = ogolna().punkty;
    await strona(wersja('szczegolowa', szczegolowa({ zastepuje: ['opiekun', 'dawny'] })), {
      [`GET ${adres('ogolna')}`]: () => ({ status: 200, tresc: wersja('ogolna', ogolna({ punkty })) }),
      [`PUT ${adres('szczegolowa')}`]: () => ({ status: 422, tresc: { kod: 'zastapiony_punkt' } }),
    });
    const BLAD = 'W przeglądzie ogólnym nie ma już tego punktu. Wybierz inny.';
    await screen.findByText(BLAD);
    kliknij('Usuń punkt przeglądu: Punkt usunięty z przeglądu');
    expect(screen.queryByText(BLAD)).toBeNull();
    // Punkt znika w trakcie pisania: dowiadujemy się o tym z odmowy.
    punkty = punkty.slice(1);
    wpisz('Powód zmiany', 'Zastąpione punkty');
    kliknij('Zapisz szkic');
    await screen.findByText(BLAD);
    expect(document.activeElement).toBe(screen.getByLabelText('Zastąpione punkty przeglądu'));
    await screen.findByRole('button', { name: 'Usuń punkt przeglądu: Punkt usunięty z przeglądu' });
  });

  it('awaria odczytu przeglądu nie udaje, że punktu nie ma', async () => {
    await strona(wersja('szczegolowa', szczegolowa({ zastepuje: ['opiekun'] })), {
      [`GET ${adres('ogolna')}`]: () => ({ status: 500, tresc: {} }),
    });
    await waitFor(() => expect(sekcja().getByRole('alert').textContent).toContain('Nie udało się pobrać danych.'));
    expect(screen.queryByText(/nie ma już tego punktu/)).toBeNull();
  });
});

describe('testy listy', () => {
  const dokument = (id: string, zmiany: Partial<DokumentTestu> = {}): DokumentTestu => ({
    id, nazwa: `Dokument ${id}`, oczekiwane: { audyt: 'jest' }, wyniki: { audyt: 'jest' }, poprzednie: null,
    oczekiwany_rodzaj: 'pewna', rozpoznany_rodzaj: 'pewna', ...zmiany,
  });
  const zFrazami = szczegolowa({ rozpoznanie: { tytul: ['umowa klubowa'], tresc: [] } });
  const wiersze = (nazwa: string) =>
    within(screen.getByRole('region', { name: nazwa })).getAllByRole('row').slice(1)
      .map((r) => [...(r as HTMLTableRowElement).cells].map((k) => k.textContent));
  const statusy = () => screen.getAllByRole('status').map((s) => s.textContent);
  const publikuj = () => screen.getByRole('button', { name: 'Zatwierdź i opublikuj' }) as HTMLButtonElement;

  it('W-19/K4: zły rodzaj ma komunikat z karty, a tabela mówi słowem, co rozpoznano i czego oczekiwano', async () => {
    await strona(wersja('szczegolowa', zFrazami, {
      ocena: { dokumenty: 3, sprawdzone: 3, rozne: 0, bez_rodzaju: 0, inny_rodzaj: 1, zaliczone: false },
      dokumenty: [
        dokument('d1', { oczekiwany_rodzaj: 'brak' }),
        dokument('d2'),
        // R6: dokument tylko do rozpoznania nie ma oczekiwanych wyników punktów.
        dokument('d3', { oczekiwane: {}, oczekiwany_rodzaj: 'mozliwa', rozpoznany_rodzaj: 'mozliwa', wyniki: { audyt: 'brak' } }),
      ],
    }));
    expect(statusy()).toContain('1 dokument ma inny rodzaj niż oczekiwany. Popraw frazy z tytułu albo z treści.');
    expect(wiersze('Dokumenty testowe tej listy')).toEqual([
      ['Dokument d1', 'Rozpoznany na pewno', 'Nierozpoznany', 'Inny rodzaj niż oczekiwany'],
      ['Dokument d2', 'Rozpoznany na pewno', 'Rozpoznany na pewno', 'Zgodny'],
      ['Dokument d3', 'Możliwy', 'Możliwy', 'Zgodny'],
    ]);
    expect(screen.queryByRole('region', { name: 'Różnice w wynikach testów' })).toBeNull();
    expect(publikuj().disabled).toBe(true);
  });

  it.each([
    [1, 'Uzupełnij oczekiwany rodzaj w 1 dokumencie testowym.'],
    [3, 'Uzupełnij oczekiwany rodzaj w 3 dokumentach testowych.'],
  ])('W-19/K10: brak rodzaju w %i: liczba dokumentów i zablokowana publikacja', async (bez_rodzaju, tekst) => {
    await strona(wersja('szczegolowa', zFrazami, {
      ocena: { dokumenty: 3, sprawdzone: 3, rozne: 0, bez_rodzaju, inny_rodzaj: 0, zaliczone: false },
      dokumenty: [dokument('d1', { oczekiwany_rodzaj: null }), dokument('d2', { wyniki: null, rozpoznany_rodzaj: null })],
    }));
    expect(statusy()).toContain(tekst);
    expect(wiersze('Dokumenty testowe tej listy')).toEqual([
      ['Dokument d1', 'Rozpoznany na pewno', 'Jeszcze niewpisany', 'Brakuje oczekiwanego rodzaju'],
      ['Dokument d2', 'Jeszcze nie wiadomo', 'Rozpoznany na pewno', 'Jeszcze nieuruchomiony'],
    ]);
    expect(publikuj().disabled).toBe(true);
    expect(document.getElementById(publikuj().getAttribute('aria-describedby')!)!.textContent).toBe(tekst);
  });

  it('W-19/K11: przegląd ogólny pokazuje różnicę słowami „Pokazany” i „Ukryty”', async () => {
    await strona(wersja('ogolna', ogolna(), {
      ocena: { dokumenty: 1, sprawdzone: 1, rozne: 1, zaliczone: false },
      dokumenty: [{
        id: 'd1', nazwa: 'Dokument d1', poprzednie: null, oczekiwany_rodzaj: null, rozpoznany_rodzaj: null,
        oczekiwane: { opiekun: 'pokazany', koszulka: 'ukryty' } as never, wyniki: { opiekun: 'ukryty', koszulka: 'ukryty' } as never,
      }],
    }));
    expect(statusy()).toContain('1 wynik różni się od oczekiwanych. Popraw szkic albo oczekiwany wynik.');
    expect(wiersze('Różnice w wynikach testów')).toEqual([
      ['Dokument d1', 'Opiekun księgi, istotny', 'Pokazany', 'Ukryty', 'brak punktu', 'Inny niż oczekiwany'],
    ]);
    expect(screen.queryByRole('region', { name: 'Dokumenty testowe tej listy' })).toBeNull();
    expect(publikuj().disabled).toBe(true);
  });

  it('same dokumenty do rozpoznania nie wystarczą i strona mówi, czego brakuje', async () => {
    await strona(wersja('szczegolowa', zFrazami, {
      ocena: { dokumenty: 1, sprawdzone: 1, rozne: 0, bez_rodzaju: 0, inny_rodzaj: 0, zaliczone: false },
      dokumenty: [dokument('d1', { oczekiwane: {} })],
    }));
    expect(statusy()).toContain('Dodaj dokument testowy z oczekiwanymi wynikami punktów.');
  });
});

describe('porównanie wersji i podgląd', () => {
  const pola = (nazwa: string) =>
    [...screen.getByText(nazwa).closest('details')!.querySelectorAll('dl > div')].map((d) => [...d.children].map((x) => x.textContent));

  it('przegląd ogólny: zmiany sygnałów i pól punktu', async () => {
    const poprzednia = ogolna();
    const tresc = ogolna({ sygnaly: { ...SYGNALY, ai: { minimum: 2, frazy: ['robot sędziujący', 'automat'] } } });
    tresc.punkty[0] = { ...tresc.punkty[0]!, rodzaj: 'sygnal', sygnal: 'ai' };
    await strona(wersja('ogolna', tresc, { poprzednia: { numer: '0.9', tresc: poprzednia } }), {}, ['zatwierdzajacy']);
    expect(pola('Zmiany od wersji 0.9')).toEqual([
      ['Przy AI, frazy', 'Było: robot sędziujący', 'Jest: robot sędziujący, automat'],
      ['Przy AI, ile fraz włącza sygnał', 'Było: 1', 'Jest: 2'],
      ['Rodzaj punktu', 'Było: Informacja', 'Jest: Zwróć uwagę'],
      ['Kiedy pokazywać', 'Było: Przy przetwarzaniu danych', 'Jest: Przy AI'],
    ]);
    const punktOgolny = screen.getByText('Opiekun księgi, zmieniony').closest('details')!;
    expect(punktOgolny.textContent).toContain('Rodzaj punktuZwróć uwagęKiedy pokazywaćPrzy AI');
    expect(screen.getByRole('region', { name: 'Kiedy pokazywać punkty' }).textContent).toContain('archiwum klubu');
  });

  it('lista szczegółowa: zmiany fraz i zastąpionych punktów, z nazwą punktu; bez zmian nie ma porównania', async () => {
    const tresc = szczegolowa({ rozpoznanie: { tytul: ['umowa klubowa'], tresc: [] }, zastepuje: ['opiekun'] });
    await strona(wersja('szczegolowa', tresc, { poprzednia: { numer: '0.9', tresc: szczegolowa() } }), {}, ['zatwierdzajacy']);
    await waitFor(() => expect(pola('Zmiany od wersji 0.9')).toEqual([
      ['Frazy z tytułu', 'Było: brak', 'Jest: umowa klubowa'],
      ['Zastąpione punkty przeglądu', 'Było: brak', 'Jest: Opiekun księgi'],
    ]));
    expect(screen.getByRole('region', { name: 'Jak rozpoznać dokument' }).textContent).toContain('umowa klubowa');
    posprzataj();
    await strona(wersja('szczegolowa', tresc, { poprzednia: { numer: '0.9', tresc } }), {}, ['zatwierdzajacy']);
    expect(screen.queryByText('Zmiany od wersji 0.9')).toBeNull();
  });
});

describe('dokument testowy', () => {
  const OBIE = LISTY.map((l) => ({ ...l, wersje: [{ numer: '1.0', stan: 'szkic' as const, obowiazuje_od: null }] }));
  async function nowy(lista: string) {
    const wynik = otworz('/dokumenty-testowe', {
      'GET /api/redakcja/umowy-testowe': () => ({ status: 200, tresc: [] }),
      'GET /api/redakcja/listy': () => ({ status: 200, tresc: OBIE }),
      [`GET ${adres('ogolna')}`]: () => ({ status: 200, tresc: wersja('ogolna', ogolna()) }),
      [`GET ${adres('szczegolowa')}`]: () => ({
        status: 200, tresc: wersja('szczegolowa', szczegolowa({ punkty: [punkt('audyt', 'Audyt'), punkt('kara', 'Kara')] })),
      }),
      'POST /api/redakcja/umowy-testowe': () => ({ status: 201, tresc: { id: 'd1' } }),
    }, jako('ekspert'));
    fireEvent.click(await screen.findByRole('button', { name: 'Dodaj dokument' }));
    wpisz('Lista', lista);
    wpisz('Nazwa dokumentu', 'Dokument klubu');
    wpisz('Tekst dokumentu', 'Tekst przykładowy');
    fireEvent.click(screen.getByLabelText('Dokument jest fikcyjny i nie ma prawdziwych danych'));
    await screen.findByLabelText(lista === 'ogolna' ? 'Opiekun księgi' : 'Audyt');
    return wynik;
  }

  it('W-19/K11: w przeglądzie ogólnym wynik to „Pokazany” albo „Ukryty”, bez oczekiwanego rodzaju', async () => {
    const { zapisy } = await nowy('ogolna');
    expect(opcje('Opiekun księgi')).toEqual(['Wybierz', 'Pokazany', 'Ukryty']);
    expect(screen.queryByLabelText('Oczekiwany rodzaj dokumentu')).toBeNull();
    kliknij('Zapisz dokument');
    // Nad formularzem i przy obu polach.
    await waitFor(() => expect(screen.getAllByText('Wybierz oczekiwany wynik każdego punktu.')).toHaveLength(3));
    wpisz('Opiekun księgi', 'pokazany');
    wpisz('Numer koszulki', 'ukryty');
    kliknij('Zapisz dokument');
    await screen.findByText('Zapisano.');
    expect(zapisy()[0]!.tresc).toMatchObject({ lista: 'ogolna', oczekiwane: { opiekun: 'pokazany', koszulka: 'ukryty' } });
    expect(zapisy()[0]!.tresc).not.toHaveProperty('oczekiwany_rodzaj');
  });

  it('W-19/R6: wystarczy sam rodzaj, ale nic albo część punktów to za mało', async () => {
    const { zapisy } = await nowy('szczegolowa');
    expect(opcje('Oczekiwany rodzaj dokumentu')).toEqual(['Jeszcze niewpisany', 'Rozpoznany na pewno', 'Możliwy', 'Nierozpoznany']);
    kliknij('Zapisz dokument');
    await screen.findByText('Wpisz oczekiwany wynik albo oczekiwany rodzaj.');
    expect(document.activeElement).toBe(screen.getByLabelText('Oczekiwany rodzaj dokumentu'));
    wpisz('Oczekiwany rodzaj dokumentu', 'brak');
    wpisz('Audyt', 'jest');
    kliknij('Zapisz dokument');
    await screen.findAllByText('Wybierz oczekiwany wynik każdego punktu.');
    expect(document.activeElement).toBe(screen.getByLabelText('Kara'));
    expect(zapisy()).toEqual([]);
    wpisz('Audyt', '');
    kliknij('Zapisz dokument');
    await screen.findByText('Zapisano.');
    expect(zapisy()[0]!.tresc).toMatchObject({ oczekiwane: {}, oczekiwany_rodzaj: 'brak' });
  });

  it('bez odczytanych punktów nic nie wysyła, żeby nie skasować oczekiwanych wyników', async () => {
    const dokument = {
      id: 'd1', lista: 'szczegolowa', nazwa: 'Dokument klubu', tekst: 'Tekst', fikcyjna: true, oczekiwane: { audyt: 'jest' },
      oczekiwany_rodzaj: 'pewna', rewizja: 1,
    };
    const { zapisy } = otworz('/dokumenty-testowe', {
      'GET /api/redakcja/umowy-testowe': () => ({ status: 200, tresc: [{ id: 'd1', lista: 'szczegolowa', nazwa: dokument.nazwa, punkty: 1 }] }),
      'GET /api/redakcja/umowy-testowe/d1': () => ({ status: 200, tresc: dokument }),
      'GET /api/redakcja/listy': () => ({ status: 200, tresc: OBIE }),
    }, jako('ekspert'));
    fireEvent.click(await screen.findByRole('button', { name: 'Zmień: Dokument klubu' }));
    await screen.findByText('Nie udało się pobrać danych. Spróbuj ponownie.');
    expect((screen.getByLabelText('Oczekiwany rodzaj dokumentu') as HTMLSelectElement).value).toBe('pewna');
    kliknij('Zapisz dokument');
    await screen.findByText('Nie udało się zapisać. Wpisane dane zostały. Spróbuj ponownie.');
    expect(zapisy()).toEqual([]);
  });
});
