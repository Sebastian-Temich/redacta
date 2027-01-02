// @vitest-environment happy-dom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import umowaDwaBraki from '../../../../../packages/silnik/dane/umowa-przykladowa-2-dwa-braki.json';
import lista from '../../../../../packages/silnik/dane/lista-przykladowa.json';
import { plikDocx, poleTekstowe, ukryte, wstawione, ZALACZNIK, zdanie } from '../../odczyt/plikTestowy.ts';
import { tekstStron } from '../../raport/tekstPdf.ts';
import {
  alarm, EMAIL, gotowy, idz, kliknij, kliknijGotowy, naglowek, otworz, posprzataj, rozwin, sprawdzUmowe, status, udawaneApi, uprawnienia,
  wrocDoPanelu, zalogowany, type UdawaneApi,
} from '../../testy.tsx';
import { akapityPakietu } from '../../word/pakiet.ts';

const DWA_BRAKI = 'Brakuje 2 zapisów';
const TYTUL = 'Raport ze sprawdzenia';
const POBRANY = 'Raport pobrany. Zwykle trafia do folderu Pobrane.';
const ZDANIE_KONTROLNE = 'Zdanie kontrolne: zażółć gęślą jaźń ŁÓDŹ, kategorie danych osób próbnych.';
const pakiet = (reszta = '', inne = {}) =>
  plikDocx([...umowaDwaBraki.tekst.split('\n'), ZDANIE_KONTROLNE].map(zdanie).join('') + reszta, inne);

let api: UdawaneApi;
let pobrane: { nazwa: string; plik: Blob }[];
let blokada: boolean;
beforeEach(() => {
  api = udawaneApi();
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-27T13:05:00Z') });
  zalogowany(api);
  pobrane = [];
  blokada = false;
  let plik: Blob;
  vi.spyOn(URL, 'createObjectURL').mockImplementation((p) => {
    plik = p as Blob;
    return 'blob:raport';
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    if (blokada) throw new DOMException('zablokowane', 'SecurityError');
    pobrane.push({ nazwa: this.download, plik });
  });
});
afterEach(() => {
  posprzataj();
  vi.restoreAllMocks();
});

async function sprawdz(plik = pakiet()) {
  const panel = otworz({ pakiet: plik });
  await wybierzISprawdz();
  return panel;
}
async function wybierzISprawdz() {
  await sprawdzUmowe();
  await status(DWA_BRAKI);
  rozwin();
}
async function otworzRaport() {
  await idz('#/wyniki');
  await idz(screen.getByRole('link', { name: 'Utwórz raport' }).getAttribute('href')!);
  await naglowek(TYTUL);
}
async function zapiszPdf() {
  kliknij('Zapisz PDF');
  await waitFor(() => expect(screen.getAllByRole('status').map((s) => s.textContent)).toContain(POBRANY), { timeout: 15_000 });
  return tekstStron(new Uint8Array(await pobrane.at(-1)!.plik.arrayBuffer()));
}
async function otworzPunkt(nazwa: string) {
  await idz('#/wyniki');
  await idz(screen.getByRole('link', { name: new RegExp(`^${nazwa}`) }).getAttribute('href')!);
  await naglowek(nazwa);
  await gotowy('Pomiń');
}
const wiersz = (nazwa: string) => screen.getByText(nazwa, { selector: 'dt' }).nextElementSibling!.textContent;
/** Część raportu o jednym punkcie. */
const punktRaportu = (tekst: string, nazwa: string) => {
  const nazwy = lista.punkty.map((p) => p.nazwa).filter((n) => n !== nazwa);
  const od = tekst.indexOf(`${nazwa} Status:`);
  expect(od, nazwa).toBeGreaterThanOrEqual(0);
  const konce = nazwy.map((n) => tekst.indexOf(`${n} Status:`, od)).filter((i) => i > od);
  return tekst.slice(od, Math.min(tekst.length, ...konce));
};

describe('zawartość', { timeout: 30_000 }, () => {
  it('W-12/K1, K2, K3, K6: PDF ma listę, daty, osobę i każdy punkt ze statusem, podstawą, cytatem, decyzją i powodem', async () => {
    await sprawdz();
    await otworzPunkt('Prawo do audytu');
    await gotowy('Dodaj komentarz');
    kliknij('Dodaj komentarz');
    await gotowy('Cofnij');
    await otworzPunkt('Termin zgłaszania naruszeń');
    await gotowy('Wstaw zapis');
    kliknij('Wstaw zapis');
    await gotowy('Cofnij');
    const krytyczne = lista.punkty.filter((p) => p.waga === 'krytyczny' && !['audyt', 'naruszenia'].includes(p.id));
    const [pominiety, oceniony] = krytyczne;
    await otworzPunkt(pominiety!.nazwa);
    kliknij('Pomiń');
    fireEvent.change(screen.getByLabelText('Dlaczego pomijasz krytyczny wynik?'), { target: { value: 'uzgodnienie' } });
    kliknij('Pomiń wynik');
    await gotowy('Cofnij');
    await otworzPunkt(oceniony!.nazwa);
    kliknij('Treść wystarcza');
    await gotowy('Cofnij');

    await otworzRaport();
    expect(wiersz('Data')).toBe('27 grudnia 2026 14:05');
    expect(
      ['Sprawdzone punkty', 'Wstawione zapisy', 'Do przeglądu, z komentarzem', 'Treść oceniona przez człowieka', 'Pominięte', 'Bez decyzji'].map(wiersz),
    ).toEqual(['12', '1', '1', '1', '1', '8']);
    expect(screen.getByText('Wyniki bez decyzji też trafią do raportu.')).toBeTruthy();

    const strony = await zapiszPdf();
    expect(pobrane[0]!.nazwa).toBe('redacta-raport-2026-12-27.pdf');
    expect(strony.length).toBeGreaterThan(1);
    expect(strony[0]).toContain('Redacta sprawdziła obecność zapisów i nie oceniała ich treści.');
    for (const [i, s] of strony.entries()) {
      expect(s).toContain(
        `Lista „Umowa powierzenia”, wersja 1.0. Lista „Przegląd przykładowy”, wersja 3.0. Wynik nie zastępuje porady prawnej. Strona ${i + 1} z ${strony.length}.`,
      );
    }
    const bezStopek = strony.map((s) => s.replace(/Lista „Umowa powierzenia”, wersja 1\.0\. Lista.*?Strona \d+ z \d+\./, ''));
    const tekst = bezStopek.join(' ').replace(/\s+/g, ' ');
    for (const t of [
      'Dokument: umowa-przykładowa.docx', 'Stan prawny: 1 stycznia 2026', 'Sprawdzono: 27 grudnia 2026 14:05, Jan Testowy',
      'Bez decyzji: 8', ZDANIE_KONTROLNE.slice(0, 40),
    ]) expect(tekst).toContain(t);
    expect(tekst).toContain('zażółć gęślą jaźń ŁÓDŹ');

    for (const p of lista.punkty) {
      const czesc = punktRaportu(tekst, p.nazwa);
      expect(czesc).toContain(`Podstawa: ${p.podstawa}`);
      expect(czesc).toMatch(/Status: (Brakuje zapisu|Zapis jest, sprawdź treść) Decyzja: /);
      expect(czesc).toContain('Cytat: ');
    }
    expect(punktRaportu(tekst, 'Prawo do audytu')).toContain('Decyzja: Do przeglądu, dodano komentarz w dokumencie');
    expect(punktRaportu(tekst, 'Prawo do audytu')).toContain('Cytat: Nie znaleźliśmy tego zapisu.');
    expect(punktRaportu(tekst, 'Termin zgłaszania naruszeń')).toContain('Decyzja: Wstawiono zapis jako śledzoną zmianę');
    expect(punktRaportu(tekst, pominiety!.nazwa)).toContain('Decyzja: Pominięto. Powód: Strony uzgodniły inaczej');
    expect(punktRaportu(tekst, oceniony!.nazwa)).toContain('Decyzja: Treść wystarcza, ocenił ją człowiek');
    expect(punktRaportu(tekst, 'Rodzaj danych i osoby')).toContain('Cytat: Treść dokumentu');
    expect(tekst).not.toMatch(/przez Ciebie/);
  });

  it('W-18/K9: z wyniku z dwiema listami powstaje PDF i dokument Worda z dwiema częściami, a decyzja jest w swojej', async () => {
    const klub = ['Prowadzimy księgę zawodników i spis drużyn.', 'Numer koszulki jest na karcie.'].map(zdanie).join('');
    const { word } = await sprawdz(pakiet(klub));
    await otworzPunkt('Numer koszulki');
    kliknij('Treść wystarcza');
    await gotowy('Cofnij');
    await otworzRaport();
    const listy = [...screen.getByText('Sprawdzono według').parentElement!.querySelectorAll('dd')].map((d) => d.textContent);
    expect(listy).toEqual([
      'Umowa powierzenia, wersja 1.0, stan prawny na 1 stycznia 2026',
      'Przegląd RODO i AI Act, wersja 3.0, stan prawny na 1 stycznia 2026',
    ]);
    expect(['Brakuje zapisu', 'Nie znaleźliśmy informacji', 'Zwróć uwagę', 'Treść oceniona przez człowieka', 'Bez decyzji'].map(wiersz))
      .toEqual(['2', '1', '1', '1', '13']);
    expect(screen.getByText('Raport pokaże, czego nie znaleźliśmy i na co zwrócić uwagę.')).toBeTruthy();

    const pdf = (await zapiszPdf()).join(' ');
    await kliknijGotowy('Otwórz jako dokument Worda');
    await status('Raport otwarty jako nowy dokument Worda.');
    const docx = akapityPakietu(word.otwarteKopie[0]!).join(' ');
    for (const tekst of [pdf, docx]) {
      const od = tekst.indexOf('Przegląd RODO i AI Act Lista: „Przegląd przykładowy”, wersja 3.0 Stan prawny: 1 stycznia 2026');
      const [szczegolowa, ogolna] = [tekst.slice(0, od), tekst.slice(od)];
      expect(od).toBeGreaterThan(0);
      expect(szczegolowa).toContain('Lista: „Umowa powierzenia”, wersja 1.0 Stan prawny: 1 stycznia 2026');
      expect(szczegolowa).toContain('Prawo do audytu Status: Brakuje zapisu');
      expect(szczegolowa).not.toMatch(/Zwróć uwagę|ocenił ją człowiek/);
      expect(ogolna).toContain('Punkty, które nie dotyczą dokumentu: 1');
      expect(ogolna).toContain('Numer koszulki Status: Zwróć uwagę Decyzja: Treść wystarcza, ocenił ją człowiek');
      expect(ogolna).toContain('Czas trzymania księgi Status: Nie znaleźliśmy informacji Decyzja: Bez decyzji');
      expect(ogolna).not.toContain('Brakuje zapisu');
    }
  });

  it('W-12/K4: raport wymienia części dokumentu, których nie sprawdzono', async () => {
    await sprawdz(pakiet(wstawione('nowe') + poleTekstowe('pole') + ukryte('sekret'), ZALACZNIK));
    await otworzRaport();
    const tekst = (await zapiszPdf()).join(' ');
    expect(tekst).toContain('Czego nie sprawdzono');
    expect(tekst).toContain('Ten dokument ma śledzone zmiany, pola tekstowe, ukryty tekst i załączniki: Nie sprawdziliśmy ich treści.');
  });

  it('W-27/K4: ekran przypomina o niedokończonych miejscach, a PDF i dokument Worda podają ich liczbę', async () => {
    const { word } = await sprawdz(pakiet(zdanie('Umowa z dnia [data], cena: ____ zł.')));
    await otworzRaport();
    expect(screen.getByText('W dokumencie zostały 2 niedokończone miejsca. Zapiszemy to w raporcie.')).toBeTruthy();
    const pdf = (await zapiszPdf()).join(' ');
    await kliknijGotowy('Otwórz jako dokument Worda');
    await status('Raport otwarty jako nowy dokument Worda.');
    for (const tekst of [pdf, akapityPakietu(word.otwarteKopie[0]!).join(' ')]) {
      expect(tekst).toContain('Niedokończone miejsca: 2');
      expect(tekst).not.toMatch(/\[data\]|____/);
    }
  });

  it('bez ostrzeżeń nie ma tej sekcji, a zmiana dokumentu po sprawdzeniu jest opisana', async () => {
    const { word } = await sprawdz();
    await otworzRaport();
    vi.spyOn(word, 'pobierzPakiet').mockResolvedValue(plikDocx(zdanie('Zupełnie inna umowa.')));
    await wrocDoPanelu();
    await screen.findByText(/^Dokument zmienił się po sprawdzeniu\./);
    const tekst = (await zapiszPdf()).join(' ');
    expect(tekst).not.toContain('Czego nie sprawdzono');
    expect(tekst).toContain('Dokument zmienił się po sprawdzeniu. Raport opisuje go z chwili sprawdzenia.');
    expect(tekst).toContain('zażółć gęślą jaźń ŁÓDŹ');
  });

  it('W-04/K3: po wygaśnięciu licencji raport ma wyniki, a o decyzjach nie udaje, że ktoś ich nie podjął', async () => {
    api.dostep.tresc = uprawnienia('wygasla', { wazna_do: '2026-11-30' });
    otworz({ pakiet: pakiet() });
    await naglowek('Licencja wygasła 30 listopada 2026');
    kliknij('Pokaż same braki');
    await wybierzISprawdz();
    await otworzRaport();
    expect(wiersz('Brakuje zapisu')).toBe('2');
    expect(screen.queryByText('Bez decyzji')).toBeNull();
    const tekst = (await zapiszPdf()).join(' ');
    expect(tekst).toContain('Licencja wygasła, więc raport pokazuje same wyniki, bez decyzji.');
    expect(punktRaportu(tekst, 'Prawo do audytu')).toContain('Status: Brakuje zapisu Podstawa:');
    expect(tekst).not.toMatch(/Decyzja:|Bez decyzji/);
  });
});

describe('ekran', { timeout: 30_000 }, () => {
  it('bez wyniku w tej sesji prosi o sprawdzenie dokumentu', async () => {
    window.location.hash = '#/raport';
    otworz({ pakiet: pakiet() });
    await naglowek(TYTUL);
    expect(screen.getByText('Najpierw sprawdź dokument. Cytatów z poprzedniego sprawdzenia nie przechowujemy.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Zapisz PDF' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Sprawdź dokument' }).getAttribute('href')).toBe('#/wybor');
  });

  it('W-12/K3: zablokowane pobranie prowadzi do tego samego raportu w nowym dokumencie Worda', async () => {
    const konsola = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { word } = await sprawdz();
    await otworzRaport();
    expect(screen.queryByRole('button', { name: 'Otwórz jako dokument Worda' })).toBeNull();
    blokada = true;
    kliknij('Zapisz PDF');
    await waitFor(() => alarm('Nie udało się pobrać pliku. Otwórz raport jako nowy dokument Worda.'), { timeout: 15_000 });
    expect(pobrane).toEqual([]);
    expect(document.querySelector('a[download]')).toBeNull();
    expect(konsola.mock.calls).toEqual([['{"zdarzenie":"raport.blad","kod":"SecurityError"}']]);

    word.bledy.otworzKopie = new Error('x');
    await kliknijGotowy('Otwórz jako dokument Worda');
    await alarm('Nie udało się otworzyć dokumentu. Spróbuj ponownie.');
    delete word.bledy.otworzKopie;
    await kliknijGotowy('Otwórz jako dokument Worda');
    await status('Raport otwarty jako nowy dokument Worda.');
    expect(word.otwarteKopie).toHaveLength(1);
    const akapity = akapityPakietu(word.otwarteKopie[0]!);
    expect(akapity[0]).toBe(TYTUL);
    expect(akapity).toContain('Dokument: umowa-przykładowa.docx');
    expect(akapity.join('\n')).toContain('zażółć gęślą jaźń ŁÓDŹ');
    for (const { nazwa } of lista.punkty) expect(akapity).toContain(nazwa);
  });

  it('bez połączenia raport powstaje z adresem e-mail zamiast nazwiska', async () => {
    await sprawdz();
    await otworzRaport();
    api.polaczenie = false;
    expect((await zapiszPdf()).join(' ')).toContain(`Sprawdzono: 27 grudnia 2026 14:05, ${EMAIL}`);
  });

  it('W-12/K5: tworzenie raportu pyta serwer tylko o nazwisko i niczego nie wysyła', async () => {
    await sprawdz();
    await otworzRaport();
    await waitFor(() => expect(api.historia).toHaveLength(1));
    api.zapytania = [];
    await zapiszPdf();
    await kliknijGotowy('Otwórz jako dokument Worda');
    await status('Raport otwarty jako nowy dokument Worda.');
    expect(api.zapytania).toEqual([{ trasa: 'GET /api/konto', tresc: {} }, { trasa: 'GET /api/konto', tresc: {} }]);
  });
});
