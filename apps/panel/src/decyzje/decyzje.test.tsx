// @vitest-environment happy-dom
import { czyZapisDecyzji, type ZapisDecyzji } from '@redacta/kontrakt';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import umowaDwaBraki from '../../../../packages/silnik/dane/umowa-przykladowa-2-dwa-braki.json';
import lista from '../../../../packages/silnik/dane/lista-przykladowa.json';
import { plikDocx, zdanie } from '../odczyt/plikTestowy.ts';
import {
  alarm, gotowy, idz, kliknij, kliknijGotowy, naglowek, otworz, paczkaList, posprzataj, przejdzDoTresci, udawaneApi,
  uprawnienia, wrocDoPanelu, zalogowany, type UdawaneApi,
} from '../testy.tsx';
import type { AtrapaWorda } from '../word/atrapa.ts';
import { BladWorda } from '../word/interfejs.ts';

let api: UdawaneApi;
beforeEach(() => {
  api = udawaneApi();
  vi.useFakeTimers({ toFake: ['Date'] });
  zalogowany(api);
});
afterEach(posprzataj);

const START = 'Co sprawdzić w tym dokumencie?';
const WYNIK = 'Brakuje 2 zapisów';
const AUDYT = 'Prawo do audytu';
const NARUSZENIA = 'Termin zgłaszania naruszeń';
const KRYTYCZNY = 'Rodzaj danych i osoby';
const ZMIENIAJACE = ['wstawZapis', 'cofnijZapis', 'dodajKomentarz', 'usunKomentarz', 'podkresl', 'zamien', 'otworzKopie'];
const wzor = (id: string) => lista.punkty.find((p) => p.id === id)!.wzor!;
const pakiet = plikDocx(umowaDwaBraki.tekst.split('\n').map(zdanie).join(''));

async function sprawdz() {
  await naglowek(START);
  await waitFor(() => expect(screen.getByRole<HTMLInputElement>('radio', { name: /^Umowa powierzenia/ }).checked).toBe(true));
  kliknij('Sprawdź dokument');
  await naglowek(WYNIK);
}
async function otworzWynik() {
  const panel = otworz({ pakiet });
  await sprawdz();
  return panel;
}
async function otworzPunkt(nazwa: string) {
  await idz('#/wyniki');
  await idz(screen.getByRole('link', { name: new RegExp(`^${nazwa}`) }).getAttribute('href')!);
  await naglowek(nazwa);
  await screen.findByRole('heading', { name: 'Decyzja' });
  await screen.findByRole('button', { name: 'Wstaw zapis' });
}
const przycisk = (name: string) => screen.queryByRole('button', { name });
const wiersz = (nazwa: string) => screen.getByRole('link', { name: new RegExp(`^${nazwa}`) }).textContent;
const decyzje = () => api.zapytania.filter((z) => z.trasa.startsWith('PUT ')).map((z) => z.tresc as ZapisDecyzji);
const ileRazy = (word: AtrapaWorda, tresc: string) => word.akapity.join('\n').split(tresc).length - 1;
/** Komunikat po decyzji. Widać go od razu po zmianie w dokumencie, a zapis kończy się chwilę później. */
async function komunikat(tresc: string) {
  const p = await screen.findByText(tresc);
  await gotowy('Cofnij');
  return p;
}

describe('dostępne decyzje', () => {
  it('W-11/K8: „Treść wystarcza” jest tylko przy znalezionym zapisie, a decyzja się zapisuje', async () => {
    await otworzWynik();
    await otworzPunkt(AUDYT);
    expect(przycisk('Pomiń')).toBeTruthy();
    expect(przycisk('Treść wystarcza')).toBeNull();
    await otworzPunkt(KRYTYCZNY);
    kliknij('Treść wystarcza');
    const p = await komunikat('Oznaczono jako sprawdzone przez Ciebie.');
    await waitFor(() => expect(document.activeElement).toBe(p));
    expect(decyzje()).toEqual([{ numer: 1, decyzja: 'sprawdzone' }]);
    expect(api.historia[0]!.decyzje).toEqual({ 'rodzaj-danych': { decyzja: 'sprawdzone', powod: null } });
    await idz('#/wyniki');
    expect(wiersz(KRYTYCZNY)).toContain('Sprawdzone przez Ciebie');
    expect(screen.getByText('Podjęte decyzje: 1 z 12.')).toBeTruthy();
  });

  it('W-11/K6: otwarcie, filtrowanie i przeglądanie bez decyzji nie zmienia dokumentu', async () => {
    const { word } = await otworzWynik();
    const przed = [...word.akapity];
    kliknij('Brakuje 2');
    kliknij('Wszystkie 12');
    for (const { nazwa } of paczkaList('1.0').listy[0]!.reguly!.punkty) {
      await idz('#/wyniki');
      await idz(screen.getByRole('link', { name: new RegExp(`^${nazwa}`) }).getAttribute('href')!);
      await naglowek(nazwa);
    }
    await wrocDoPanelu();
    expect(word.wywolania.filter((w) => ZMIENIAJACE.includes(w))).toEqual([]);
    expect(word.akapity).toEqual(przed);
    expect(decyzje()).toEqual([]);
  });

  it('W-11/K5: chroniony dokument blokuje wstawianie z wyjaśnieniem, a pominąć można', async () => {
    const { word } = await otworzWynik();
    word.chroniony = true;
    await otworzPunkt(AUDYT);
    const opis = await screen.findByText(/^Dokument jest chroniony, więc nie możemy w nim nic wstawić\./);
    const wstaw = przycisk('Wstaw zapis')!;
    expect(wstaw.getAttribute('aria-disabled')).toBe('true');
    expect(wstaw.getAttribute('aria-describedby')).toBe(opis.id);
    fireEvent.click(wstaw);
    kliknij('Pomiń');
    await komunikat('Wynik pominięty. Zapiszemy to w raporcie.');
    expect(word.wywolania).not.toContain('wstawZapis');
  });

  it('ochrona wykryta dopiero przy wstawianiu też blokuje przyciski', async () => {
    const { word } = await otworzWynik();
    word.bledy.wstawZapis = Object.assign(new Error('odmowa'), { code: 'AccessDenied' });
    await otworzPunkt(AUDYT);
    kliknij('Wstaw zapis');
    await screen.findByText(/^Dokument jest chroniony/);
    expect(przycisk('Wstaw zapis')!.getAttribute('aria-disabled')).toBe('true');
  });

  it('E-003:przy każdym punkcie jest „Dodaj komentarz”', async () => {
    await otworzWynik();
    for (const nazwa of [AUDYT, KRYTYCZNY]) {
      await otworzPunkt(nazwa);
      expect(przycisk('Dodaj komentarz')).toBeTruthy();
    }
  });

  it('po wygaśnięciu licencji nie ma decyzji', async () => {
    api.dostep.tresc = uprawnienia('wygasla', { wazna_do: '2026-11-30' });
    otworz({ pakiet });
    await naglowek('Licencja wygasła 30 listopada 2026');
    kliknij('Pokaż same braki');
    await sprawdz();
    await idz('#/szczegol?punkt=audyt');
    await naglowek(AUDYT);
    expect(screen.queryByRole('heading', { name: 'Decyzja' })).toBeNull();
  });
});

describe('wstawianie zapisu', () => {
  it('W-11/K1: podwójne kliknięcie wstawia zapis raz, w miejscu kursora, i raz zapisuje decyzję', async () => {
    const { word } = await otworzWynik();
    word.kursor = { akapit: 1, znak: 0 };
    await otworzPunkt(AUDYT);
    expect(screen.getByText('Najpierw kliknij w dokumencie miejsce, do którego ma trafić zapis albo komentarz.')).toBeTruthy();
    const wstaw = przycisk('Wstaw zapis')!;
    act(() => {
      wstaw.click();
      wstaw.click();
    });
    expect(wstaw.textContent).toBe('Wstawiamy…');
    await komunikat('Zapis wstawiony jako śledzona zmiana.');
    expect(ileRazy(word, wzor('audyt'))).toBe(1);
    expect(word.akapity[1]!.startsWith(wzor('audyt'))).toBe(true);
    expect(decyzje()).toEqual([{ numer: 1, decyzja: 'wstawiono' }]);
    expect(decyzje().every(czyZapisDecyzji)).toBe(true);
    expect(JSON.stringify(api.zapytania)).not.toContain(wzor('audyt'));
    await idz('#/wyniki');
    expect(wiersz(AUDYT)).toContain('Wstawiono zapis');
  });

  it('drugie kliknięcie z dwukliku nie cofa decyzji i nie zabiera fokusu, gdy widok już się zmienił', async () => {
    const { word } = await otworzWynik();
    await otworzPunkt(AUDYT);
    fireEvent.mouseDown(przycisk('Wstaw zapis')!, { detail: 1 });
    fireEvent.click(przycisk('Wstaw zapis')!, { detail: 1 });
    const p = await komunikat('Zapis wstawiony jako śledzona zmiana.');
    await waitFor(() => expect(document.activeElement).toBe(p));
    // `false`: domyślne działanie, czyli przeniesienie fokusu, jest zatrzymane, także w tle pod krótszą sekcją.
    for (const cel of [p, document.body]) expect(fireEvent.mouseDown(cel, { detail: 2 })).toBe(false);
    fireEvent.click(przycisk('Cofnij')!, { detail: 2 });
    await act(async () => {});
    expect(word.wywolania).not.toContain('cofnijZapis');

    // Dwuklik zaczęty poza przyciskami dalej zaznacza słowo.
    const tytul = screen.getByRole('heading', { level: 1 });
    for (const detail of [1, 2]) expect(fireEvent.mouseDown(tytul, { detail })).toBe(true);

    fireEvent.mouseDown(przycisk('Cofnij')!, { detail: 1 });
    fireEvent.click(przycisk('Cofnij')!, { detail: 1 });
    await gotowy('Wstaw zapis');
  });

  it('wzór z pustym miejscem prosi o uzupełnienie', async () => {
    await otworzWynik();
    await otworzPunkt(NARUSZENIA);
    kliknij('Wstaw zapis');
    await komunikat('Zapis wstawiony. Uzupełnij w dokumencie miejsce w nawiasie.');
  });

  it('W-11/R6: przy znalezionym zapisie dopisuje po zdaniu, a gdy zdania już nie ma, nie wstawia', async () => {
    const { word } = await otworzWynik();
    const nr = word.akapity.findIndex((a) => a.includes('kategorie danych'));
    const przed = word.akapity[nr]!;
    await otworzPunkt(KRYTYCZNY);
    expect(screen.queryByText(/^Najpierw kliknij/)).toBeNull();
    kliknij('Wstaw zapis');
    await screen.findByText(/^Zapis wstawiony/);
    expect(word.akapity[nr]).toContain(`. ${wzor('rodzaj-danych')}`);
    await kliknijGotowy('Cofnij');
    await gotowy('Wstaw zapis');
    expect(word.akapity[nr]).toBe(przed);

    word.akapity[nr] = 'Inny tekst.';
    kliknij('Wstaw zapis');
    await alarm('Tego miejsca nie ma już w dokumencie. Niczego nie wstawiliśmy. Sprawdź dokument ponownie.');
    expect(ileRazy(word, wzor('rodzaj-danych'))).toBe(0);
    await idz('#/wyniki');
    expect(wiersz(KRYTYCZNY)).toContain('tekst zmieniony');
  });

  it('błąd Worda: dokument bez zmian, decyzji nie ma, a treść można skopiować', async () => {
    const { word } = await otworzWynik();
    word.bledy.wstawZapis = new BladWorda('GeneralException', 'x');
    await otworzPunkt(AUDYT);
    kliknij('Wstaw zapis');
    await alarm('Nie udało się wstawić zapisu. Dokument się nie zmienił. Skopiuj zapis i wklej go ręcznie.');
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValueOnce(undefined);
    kliknij('Kopiuj zapis');
    await screen.findByText('Skopiowano.');
    expect(writeText).toHaveBeenCalledWith(wzor('audyt'));
    writeText.mockRejectedValueOnce(new Error('brak zgody'));
    kliknij('Kopiuj zapis');
    await screen.findByText('Treść jest zaznaczona. Naciśnij Cmd+C albo Ctrl+C.');
    expect(decyzje()).toEqual([]);
  });

  it('zapis pozostawiony po błędzie nie jest decyzją, a inny tryb śledzenia nie ukrywa wstawionego zapisu', async () => {
    const { word } = await otworzWynik();
    word.bledy.wstawZapis = new BladWorda('zapis_pozostal', 'x');
    await otworzPunkt(AUDYT);
    kliknij('Wstaw zapis');
    await alarm('Word wstawił zapis bez śledzenia zmian. Cofnij to w Wordzie skrótem Cmd+Z albo Ctrl+Z.');
    expect(decyzje()).toEqual([]);
    word.bledy.wstawZapis = new BladWorda('tryb_nieprzywrocony', 'x');
    kliknij('Wstaw zapis');
    await komunikat('Zapis wstawiony jako śledzona zmiana.');
    await alarm('Word nie przywrócił ustawienia śledzenia zmian. Sprawdź je na karcie Recenzja.');
    expect(decyzje()).toHaveLength(1);
  });
});

describe('cofanie', () => {
  it('W-11/K3: „Cofnij” przywraca treść dokumentu, a punkt nie ma decyzji', async () => {
    const { word } = await otworzWynik();
    const przed = [...word.akapity];
    await otworzPunkt(AUDYT);
    kliknij('Wstaw zapis');
    await komunikat('Zapis wstawiony jako śledzona zmiana.');
    await kliknijGotowy('Cofnij');
    await gotowy('Wstaw zapis');
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Decyzja'));
    expect(word.akapity).toEqual(przed);
    expect(decyzje().map((d) => d.decyzja)).toEqual(['wstawiono', null]);
    expect(api.historia[0]!.decyzje).toEqual({});
  });

  it('W-11/K3: tekst zmieniony ręcznie zostaje, panel to wyjaśnia, a decyzja znika', async () => {
    const { word } = await otworzWynik();
    await otworzPunkt(AUDYT);
    kliknij('Wstaw zapis');
    await komunikat('Zapis wstawiony jako śledzona zmiana.');
    word.akapity[0] = word.akapity[0]!.replace('Przykładowy zapis', 'Poprawiony zapis');
    await kliknijGotowy('Cofnij');
    await alarm('Tekst zapisu zmienił się w dokumencie, więc go nie usunęliśmy. Usuń go ręcznie.');
    await gotowy('Wstaw zapis');
    expect(word.akapity[0]).toContain('Poprawiony zapis');
    expect(api.historia[0]!.decyzje).toEqual({});
  });

  it('gdy Word nie cofnie zmiany, decyzja zostaje', async () => {
    const { word } = await otworzWynik();
    await otworzPunkt(AUDYT);
    kliknij('Wstaw zapis');
    await komunikat('Zapis wstawiony jako śledzona zmiana.');
    word.bledy.cofnijZapis = new BladWorda('GeneralException', 'x');
    await kliknijGotowy('Cofnij');
    await alarm('Nie udało się cofnąć zmiany w dokumencie. Spróbuj ponownie.');
    expect(przycisk('Cofnij')).toBeTruthy();
    expect(decyzje()).toHaveLength(1);
  });
});

describe('pominięcie i zapis', () => {
  const powod = () => screen.getByLabelText<HTMLSelectElement>('Dlaczego pomijasz krytyczny wynik?');

  it('W-11/K4: krytyczny bez powodu się nie zapisuje, a wybrany powód nie ginie po błędzie serwera', async () => {
    await otworzWynik();
    await otworzPunkt(KRYTYCZNY);
    kliknij('Pomiń');
    await waitFor(() => expect(document.activeElement).toBe(powod()));
    kliknij('Pomiń wynik');
    await alarm('Wybierz powód. Zapiszemy go w raporcie.');
    expect(decyzje()).toEqual([]);

    fireEvent.change(powod(), { target: { value: 'uzgodnienie' } });
    await waitFor(() => expect(api.historia).toHaveLength(1));
    const trasa = `PUT /api/sprawdzenia/${api.historia[0]!.id}/decyzje/rodzaj-danych`;
    let pusc: (o: { status: number; tresc?: unknown }) => void = () => {};
    api.zamiast[trasa] = new Promise((ok) => (pusc = ok));
    kliknij('Pomiń wynik');
    await waitFor(() => expect(powod().disabled).toBe(true));
    await act(async () => pusc({ status: 422, tresc: { kod: 'niepoprawne_dane' } }));
    await alarm('Nie udało się zapisać decyzji.');
    expect([powod().value, powod().disabled]).toEqual(['uzgodnienie', false]);

    delete api.zamiast[trasa];
    kliknij('Pomiń wynik');
    await komunikat('Wynik pominięty. Zapiszemy to w raporcie.');
    expect(decyzje().at(-1)).toEqual({ numer: 2, decyzja: 'pominieto', powod: 'uzgodnienie' });
    await idz('#/wyniki');
    expect(wiersz(KRYTYCZNY)).toContain('Pominięto: Strony uzgodniły inaczej');
  });

  it('W-20: powód pominięcia ma własny widok z nazwą punktu, a „Anuluj” wraca do punktu i przycisków', async () => {
    await otworzWynik();
    await otworzPunkt(KRYTYCZNY);
    kliknij('Pomiń');
    await naglowek('Dlaczego pomijasz krytyczny wynik?');
    expect(screen.getByText(new RegExp(`^„${KRYTYCZNY}” to punkt krytyczny\\.`))).toBeTruthy();
    expect(screen.queryByText('Podstawa')).toBeNull();
    kliknij('Anuluj');
    await naglowek(KRYTYCZNY);
    expect(screen.getByText('Podstawa')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(przycisk('Pomiń')));
  });

  it('W-11/K7: bez połączenia decyzje czekają, a po powrocie każda zapisuje się raz', async () => {
    const { word } = await otworzWynik();
    await waitFor(() => expect(api.historia).toHaveLength(1));
    await otworzPunkt(AUDYT);
    api.polaczenie = false;
    kliknij('Wstaw zapis');
    await komunikat('Zapis jest w dokumencie. Decyzję zapiszemy, gdy wróci połączenie.');
    await idz('#/wyniki');
    await alarm('Nie udało się zapisać decyzji.');
    expect(api.historia[0]!.decyzje).toEqual({});

    api.polaczenie = true;
    api.odpowiedzi = [];
    await act(async () => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(api.historia[0]!.decyzje).toEqual({ audyt: { decyzja: 'wstawiono', powod: null } }));
    act(() => void window.dispatchEvent(new Event('online')));
    expect(api.odpowiedzi.filter((o) => o.startsWith('PUT'))).toHaveLength(1);
    // Ponowienie ma ten sam numer, więc serwer rozpozna powtórkę także po zgubionej odpowiedzi.
    expect(new Set(decyzje().map((d) => d.numer))).toEqual(new Set([1]));
    await idz('#/szczegol?punkt=audyt');
    await komunikat('Zapis wstawiony jako śledzona zmiana.');
    expect(ileRazy(word, wzor('audyt'))).toBe(1);
  });

  it('„Przejdź do treści” nie gubi wybranego powodu ani decyzji, która czeka na zapis', async () => {
    await otworzWynik();
    await waitFor(() => expect(api.historia).toHaveLength(1));
    await otworzPunkt(KRYTYCZNY);
    kliknij('Pomiń');
    await naglowek('Dlaczego pomijasz krytyczny wynik?');
    fireEvent.change(powod(), { target: { value: 'uzgodnienie' } });
    await przejdzDoTresci();
    expect(powod().value).toBe('uzgodnienie');
    expect(decyzje()).toEqual([]);

    api.polaczenie = false;
    kliknij('Pomiń wynik');
    const czeka = 'Wynik pominięty. Zapiszemy to w raporcie. Decyzję zapiszemy, gdy wróci połączenie.';
    await komunikat(czeka);
    await przejdzDoTresci();
    await naglowek(KRYTYCZNY);
    expect(screen.getByText(czeka)).toBeTruthy();
    api.polaczenie = true;
    await kliknijGotowy('Spróbuj ponownie');
    await waitFor(() => expect(api.historia[0]!.decyzje).toEqual({ 'rodzaj-danych': { decyzja: 'pominieto', powod: 'uzgodnienie' } }));
  });

  it('decyzja podjęta przed zapisaniem sprawdzenia trafia na serwer po nim', async () => {
    api.zamiast['POST /api/sprawdzenia'] = { status: 503, tresc: { kod: 'auth_niedostepne' } };
    await otworzWynik();
    await otworzPunkt(AUDYT);
    kliknij('Pomiń');
    await screen.findByText(/Decyzję zapiszemy, gdy wróci połączenie\.$/);
    expect(decyzje()).toEqual([]);
    delete api.zamiast['POST /api/sprawdzenia'];
    kliknij('Spróbuj ponownie');
    await komunikat('Wynik pominięty. Zapiszemy to w raporcie.');
    expect(api.historia[0]!.decyzje).toEqual({ audyt: { decyzja: 'pominieto', powod: null } });
  });

  it('„Następny wynik” prowadzi przez wszystkie punkty, a na końcu wszystkie mają decyzję', async () => {
    await otworzWynik();
    const punkty = screen.getAllByRole('link', { name: /Brakuje zapisu|Zapis jest/ }).map((l) => l.getAttribute('href')!);
    await idz(punkty[0]!);
    for (const adres of punkty) {
      expect(window.location.hash).toBe(adres);
      if (przycisk('Treść wystarcza')) kliknij('Treść wystarcza');
      else kliknij('Pomiń');
      const dalej = await screen.findByRole('link', { name: adres === punkty.at(-1) ? 'Wróć do listy' : 'Następny wynik' });
      await idz(dalej.getAttribute('href')!);
    }
    await naglowek(WYNIK);
    expect(screen.getByText('Wszystkie wyniki mają decyzję.')).toBeTruthy();
    expect(Object.keys(api.historia[0]!.decyzje)).toHaveLength(12);
  });

  it('z punktu można wyjść prosto na Start', async () => {
    await otworzWynik();
    await otworzPunkt(AUDYT);
    await idz('#/');
    await naglowek(START);
    expect(window.location.hash).toBe('#/');
  });
});

describe('W-08/K4: ponowne otwarcie', () => {
  const TYTUL = 'Poprzednie sprawdzenie tego dokumentu';

  it('ten sam dokument pokazuje datę, statusy i decyzje bez cytatów, a inny nic', async () => {
    const panel = await otworzWynik();
    await otworzPunkt(KRYTYCZNY);
    kliknij('Pomiń');
    fireEvent.change(screen.getByLabelText('Dlaczego pomijasz krytyczny wynik?'), { target: { value: 'inny_dokument' } });
    kliknij('Pomiń wynik');
    await komunikat('Wynik pominięty. Zapiszemy to w raporcie.');
    panel.zamknij();
    window.location.hash = '';

    api.historia[0]!.wyniki['usuniety-punkt'] = 'brak';
    const drugi = otworz({ pakiet });
    const sekcja = (await screen.findByRole('heading', { name: TYTUL })).closest('section')!;
    expect(sekcja.textContent).toContain('27 grudnia 2026');
    expect(sekcja.textContent).toContain('wersja 1.0');
    const wiersze = [...sekcja.querySelectorAll('li')].map((l) => l.textContent);
    expect(wiersze).toHaveLength(13);
    expect(wiersze).toContain(`${KRYTYCZNY} Zapis jest, sprawdź treść. Pominięto: Zapis jest w innym dokumencie.`);
    expect(wiersze).toContain(`${AUDYT} Brakuje zapisu. Bez decyzji.`);
    expect(wiersze).toContain('Punkt spoza obecnej wersji listy Brakuje zapisu. Bez decyzji.');
    expect(sekcja.textContent).not.toContain('kategorie danych');
    drugi.zamknij();

    otworz({ pakiet: plikDocx(zdanie('Inna umowa powierzenia przetwarzania danych')) });
    await naglowek(START);
    const historia = () => api.odpowiedzi.filter((o) => o === 'GET /api/sprawdzenia 200').length;
    await waitFor(() => expect(historia()).toBeGreaterThanOrEqual(2));
    await act(async () => {});
    expect(screen.queryByRole('heading', { name: TYTUL })).toBeNull();
  });

  it('nieudane pobranie historii nie blokuje sprawdzenia', async () => {
    api.zamiast['GET /api/sprawdzenia'] = { status: 500, tresc: { kod: 'blad_serwera' } };
    await otworzWynik();
    expect(screen.queryByRole('heading', { name: TYTUL })).toBeNull();
  });
});
