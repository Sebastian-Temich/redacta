import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AtrapaWorda } from '../../word/atrapa.ts';
import { wordOffice } from '../../word/office.ts';
import { akapityPakietu } from '../../word/pakiet.ts';
import { utworzPamiec } from './pamiec.ts';
import { POLSKIE_ZNAKI, utworzPdf } from './pdf.ts';
import {
  BRAK_ZAMIENNIKA,
  KOMENTARZ,
  potwierdz,
  proby,
  wykonaj,
  ZAPIS,
  zapiszPorazke,
  type Otoczenie,
  type Wynik,
} from './proby.ts';
import { opisSystemu, SRODOWISKA, tabelaWynikow } from './tabela.ts';
import { ETYKIETY, KOTWICA, umowaPrzykladowa } from './umowa.ts';

const umowa = umowaPrzykladowa();

function magazyn() {
  const dane = new Map<string, string>();
  return { getItem: (k: string) => dane.get(k) ?? null, setItem: (k: string, w: string) => void dane.set(k, w) };
}

function otoczenie(zmiany: Partial<Otoczenie> = {}) {
  const pobrane: { nazwa: string; plik: Blob }[] = [];
  const pamiecWorda = magazyn();
  let czas = 0;
  const o = {
    word: new AtrapaWorda(umowa),
    pamiec: utworzPamiec('', () => pamiecWorda),
    pobierzPlik: (plik: Blob, nazwa: string) => void pobrane.push({ nazwa, plik }),
    utworzPdf,
    sprawdzSerwer: () => Promise.resolve({ kod: 200, adres: 'https://localhost:3443' }),
    zegar: () => (czas += 250),
    teraz: () => new Date('2026-12-27T10:00:00Z'),
    uruchomienie: 'pierwsze',
    ...zmiany,
  };
  return { o, pobrane, pamiecWorda };
}

const uruchom = (id: string, o: Otoczenie, limit?: number) => wykonaj(proby.find((p) => p.id === id)!, o, limit);

const ATRAPA = readFileSync(path.resolve(import.meta.dirname, '../../../../../e2e/atrapy/office.js'), 'utf8');
const stanAtrapy = () =>
  (globalThis as unknown as { atrapaWorda: { akapity: string[]; tryb: string; zakladki: object; zapisy: string[] } }).atrapaWorda;

function atrapaOffice(ustawienia: Record<string, unknown>) {
  vi.stubGlobal('atrapaWorda', ustawienia);
  new Function(ATRAPA)();
  vi.useFakeTimers();
}

/** Wynik próby, która czeka na Worda, bez czekania w teście. */
async function poCzasie<T>(praca: Promise<T>): Promise<T> {
  await vi.advanceTimersByTimeAsync(10_000);
  return praca;
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('W-01/K1: tabela wyników', () => {
  it('ma wersję Worda, system, środowisko i wynik każdej próby, a pozostałe środowiska „niesprawdzone”', async () => {
    const { o } = otoczenie();
    const wyniki: Record<string, Wynik> = {};
    for (const p of proby.filter((p) => p.id !== 'przywrocenie' && p.id !== 'sesja')) {
      wyniki[p.id] = potwierdz(await wykonaj(p, o), true);
    }
    const tabela = tabelaWynikow({ srodowisko: await o.word.srodowisko(), system: 'macOS 15.2', wyniki });
    const wiersze = tabela.split('\n').slice(2);
    expect(wiersze).toHaveLength(proby.length + SRODOWISKA.length - 1);
    for (const [i, p] of proby.entries()) {
      const wynik = p.id in wyniki ? 'działa' : 'niesprawdzone';
      expect(wiersze[i]).toContain(`| Word na Macu | 16.93.1 (WordApi 1.9) | macOS 15.2 | ${p.nazwa} | ${wynik} |`);
    }
    for (const s of SRODOWISKA.slice(1)) {
      expect(wiersze).toContain(`| ${s} | - | - | wszystkie próby | niesprawdzone | - | - |`);
    }
  });

  it('każdy wiersz ma siedem kolumn, także gdy szczegóły mają kreskę i nowy wiersz', async () => {
    const wyniki: Record<string, Wynik> = { odczyt: { stan: 'blad', kod: 'X', szczegoly: 'a | b\nc' } };
    const tabela = tabelaWynikow({ srodowisko: await otoczenie().o.word.srodowisko(), system: 'macOS', wyniki });
    for (const w of tabela.split('\n')) expect(w.split(/(?<!\\)\|/)).toHaveLength(9);
  });

  it('rozpoznaje system i przeglądarkę Worda online', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
    expect(opisSystemu(`${mac} Version/18.2 Safari/605.1.15`, 'OfficeOnline')).toBe('macOS, Safari 18.2');
    expect(opisSystemu(`${mac} Chrome/143.0.0.0 Safari/537.36`, 'OfficeOnline')).toBe('macOS, Chrome 143.0.0.0');
    expect(opisSystemu(mac, 'Mac')).toBe('macOS');
  });
});

it('połączenie z iMakiem: adres przy powodzeniu, kod HTTP albo błąd sieci przy niepowodzeniu', async () => {
  expect(await uruchom('polaczenie', otoczenie().o)).toEqual({ stan: 'dziala', szczegoly: 'https://localhost:3443' });
  const zly = otoczenie({ sprawdzSerwer: () => Promise.resolve({ kod: 502, adres: '' }) });
  expect(await uruchom('polaczenie', zly.o)).toMatchObject({ stan: 'blad', kod: 'HTTP_502' });
  const brak = otoczenie({ sprawdzSerwer: () => Promise.reject(new TypeError('Load failed')) });
  expect(await uruchom('polaczenie', brak.o)).toMatchObject({ stan: 'blad', kod: 'TypeError' });
});

it('W-01/K2: odczyt 60 stron podaje czas i listę pominiętych części', async () => {
  const wynik = await uruchom('odczyt', otoczenie().o);
  expect(wynik).toMatchObject({ stan: 'dziala' });
  const { szczegoly } = wynik as { szczegoly: string };
  expect(szczegoly).toContain('czas: 0,50 s (tekst 0,25 s, plik 0,25 s)');
  expect(szczegoly).toContain('tabele: 12');
  for (const czesc of ['nagłówki (1)', 'stopki (1)', 'przypisy dolne (15)', 'komentarze (6)', 'pola tekstowe (1)']) {
    expect(szczegoly).toContain(czesc);
  }
});

describe('W-01/K3: czynności w dokumencie', () => {
  const czynnosci = [
    ['przejscie', 'przejdzDo', BRAK_ZAMIENNIKA],
    ['podkreslenie', 'podkresl', 'przejście do miejsca w tekście'],
    ['wstawienie', 'wstawZapis', BRAK_ZAMIENNIKA],
    ['cofniecie', 'cofnijZapis', BRAK_ZAMIENNIKA],
    ['komentarz', 'dodajKomentarz', BRAK_ZAMIENNIKA],
    ['usuniecie-komentarza', 'usunKomentarz', BRAK_ZAMIENNIKA],
  ] as const;

  it('wykonane po kolei działają i zostawiają dokument bez zmian', async () => {
    const { o } = otoczenie();
    const word = o.word as AtrapaWorda;
    for (const [id] of czynnosci) {
      const wynik = await uruchom(id, o);
      expect(wynik, id).toMatchObject({ stan: 'potwierdz' });
      expect(potwierdz(wynik, true), id).toMatchObject({ stan: 'dziala' });
      if (id === 'wstawienie') expect(word.akapity.join()).toContain(ZAPIS);
    }
    expect(word.akapity).toEqual(akapityPakietu(umowa));
    expect(word.komentarze).toEqual([]);
  });

  it.each(czynnosci)('%s: błąd Worda daje w tabeli kod i zamiennik', async (id, metoda, zamiennik) => {
    const { o } = otoczenie();
    (o.word as AtrapaWorda).bledy[metoda] = Object.assign(new Error('Nie teraz'), { code: 'GeneralException' });
    const wynik = await uruchom(id, o);
    const tabela = tabelaWynikow({
      srodowisko: await o.word.srodowisko(),
      system: 'macOS',
      wyniki: { [id]: wynik },
    });
    const nazwa = proby.find((p) => p.id === id)!.nazwa;
    expect(tabela).toContain(`| ${nazwa} | błąd | GeneralException: Nie teraz | ${zamiennik} |`);
  });

  it('#38: odmowa cofnięcia komentarza podaje w tabeli dane o odpowiedziach, bez ich treści i identyfikatorów', async () => {
    // Pierwszą pozycję listy, sam komentarz, dodaje atrapa, jak Word online.
    const odpowiedzi = [{ id: 'o-tajne', content: 'Jan Przykładowy, jan@example.com' }];
    vi.stubGlobal('atrapaWorda', { komentarze: [{ id: 'k-tajne', content: KOMENTARZ, odpowiedzi }] });
    new Function(readFileSync(path.resolve(import.meta.dirname, '../../../../../e2e/atrapy/office.js'), 'utf8'))();
    const wynik = await uruchom('usuniecie-komentarza', otoczenie({ word: wordOffice }).o);
    const srodowisko = await wordOffice.srodowisko();
    vi.unstubAllGlobals();

    const tabela = tabelaWynikow({ srodowisko, system: 'macOS', wyniki: { 'usuniecie-komentarza': wynik } });
    expect(tabela).toContain(
      '| Cofnięcie komentarza | błąd | komentarz_zmieniony: Ktoś zmienił ten komentarz albo na niego odpowiedział. ' +
        'Komentarze o tej treści: 1. Komentarz 1, liczba odpowiedzi: 2; ' +
        'odpowiedź 1: ten sam identyfikator: tak, pusta treść: nie, treść komentarza: tak; ' +
        'odpowiedź 2: ten sam identyfikator: nie, pusta treść: nie, treść komentarza: nie. |',
    );
    expect(tabela).not.toMatch(/tajne|Jan|Przykładowy|@/);
  });

  it('#86: próba 5 bez śledzonej zmiany podaje w tabeli stan listy zmian, bez treści dokumentu', async () => {
    const akapity = [`${KOTWICA}. Jan Przykładowy, jan@example.com`];
    atrapaOffice({ niesledz: true, akapity: [...akapity] });
    const wynik = await poCzasie(uruchom('wstawienie', otoczenie({ word: wordOffice }).o));
    const tabela = tabelaWynikow({ srodowisko: await wordOffice.srodowisko(), system: 'macOS', wyniki: { wstawienie: wynik } });
    expect(tabela).toContain(
      '| błąd | zmiana_niesledzona: Word wstawił tekst, ale nie jako śledzoną zmianę. Panel usunął ten tekst, próbę można ' +
        'powtórzyć. Tryb po włączeniu: TrackAll. Odczyty listy zmian: 7. Zmiany w ostatnim odczycie: 0. ' +
        'Treść zgodna: nie. Treść wewnątrz większej zmiany: nie. |',
    );
    expect(tabela).not.toMatch(/Jan|@/);
    expect(stanAtrapy()).toMatchObject({ akapity, tryb: 'Off', zakladki: {} });
  });

  it('brak widocznego skutku to błąd, choć Word go nie zgłosił', async () => {
    expect(potwierdz(await uruchom('podkreslenie', otoczenie().o), false)).toMatchObject({
      stan: 'blad',
      kod: 'brak_skutku',
    });
  });

  it('starszy Word: kod brakującego zestawu i żadnego wywołania nowszej funkcji', async () => {
    const word = new AtrapaWorda(umowa, { wordApi: '1.6' });
    expect(await uruchom('podkreslenie', otoczenie({ word }).o)).toMatchObject({ kod: 'brak_WordApi_1.7' });
    expect(word.wywolania).toEqual([]);
  });

  it('Word, który nie odpowiada, kończy próbę kodem limit_czasu', async () => {
    const { o } = otoczenie();
    o.word.przejdzDo = () => new Promise(() => {});
    expect(await uruchom('przejscie', o, 10)).toMatchObject({ stan: 'blad', kod: 'limit_czasu' });
  });
});

describe('W-01/K4: PDF, kopia, przywrócenie i sesja', () => {
  it('pobiera PDF, w którym są wszystkie polskie znaki', async () => {
    const { o, pobrane } = otoczenie({ utworzPdf: () => utworzPdf(false) });
    expect(await uruchom('pdf', o)).toMatchObject({ stan: 'potwierdz' });
    expect(pobrane.map((p) => p.nazwa)).toEqual(['redacta-proba.pdf']);
    const pdf = Buffer.from(await pobrane[0]!.plik.arrayBuffer()).toString('latin1');
    expect(pdf.startsWith('%PDF-')).toBe(true);
    // Tablica ToUnicode mówi, jakie znaki ma tekst w PDF.
    for (const znak of POLSKIE_ZNAKI.replace(' ', '')) {
      expect(pdf, znak).toContain(`<${znak.charCodeAt(0).toString(16).padStart(4, '0')}>`);
    }
  });

  it('kopia ma etykiety, oryginał się nie zmienia, a panel w kopii przywraca dane', async () => {
    const { o } = otoczenie();
    const oryginal = o.word as AtrapaWorda;
    expect(await uruchom('kopia', o)).toMatchObject({ stan: 'potwierdz' });
    expect(oryginal.akapity).toEqual(akapityPakietu(umowa));

    const kopia = new AtrapaWorda(oryginal.otwarteKopie[0]!);
    for (const [dana, etykieta] of ETYKIETY) {
      expect(kopia.akapity.join()).toContain(etykieta);
      expect(kopia.akapity.join()).not.toContain(dana);
    }
    expect(await uruchom('przywrocenie', { ...o, word: kopia })).toMatchObject({ stan: 'potwierdz' });
    expect(kopia.akapity).toEqual(akapityPakietu(umowa));
  });

  describe('#86: przywrócenie, gdy Word pomija zamiany albo spóźnia się z tekstem', () => {
    const [osoba, , organizacja, email] = ETYKIETY.map(([dana]) => dana);
    const AKAPIT = 'Administrator: [ORGANIZACJA_1], reprezentowana przez: [OSOBA_1], [EMAIL_1].';
    const PRZYWROCONY = `Administrator: ${organizacja}, reprezentowana przez: ${osoba}, ${email}.`;

    async function przywroc(ustawienia: Record<string, unknown>) {
      atrapaOffice({ akapity: [AKAPIT, 'Strona: [OSOBA_2].'], ...ustawienia });
      const { o } = otoczenie({ word: wordOffice });
      o.pamiec.zapisz('etykiety', ETYKIETY);
      return poCzasie(uruchom('przywrocenie', o));
    }

    it.each([
      ['pierwsza paczka pominęła jedną zamianę', { pominZamiany: { '[OSOBA_1]': 1 } }],
      ['tekst odczytano za wcześnie', { spoznionyTekst: 1 }],
      ['jedno i drugie', { pominZamiany: { '[EMAIL_1]': 1 }, spoznionyTekst: 2 }],
    ])('trzy etykiety w jednym akapicie wracają: %s', async (_opis, ustawienia) => {
      expect(await przywroc(ustawienia)).toEqual({ stan: 'potwierdz', szczegoly: 'przywrócone miejsca: 4' });
      expect(stanAtrapy().akapity).toEqual([PRZYWROCONY, `Strona: ${ETYKIETY[1]![0]}.`]);
    });

    it('sam spóźniony tekst nie powoduje drugiej zamiany', async () => {
      await przywroc({ spoznionyTekst: 1 });
      expect(stanAtrapy().zapisy.filter((z) => z === 'insertText')).toHaveLength(4);
    });

    it('etykieta, która zostaje, daje etykiety_pozostaly z liczbami i trybem, bez danych', async () => {
      const wynik = await przywroc({ pominZamiany: { '[EMAIL_1]': 99 } });
      expect(wynik).toEqual({
        stan: 'blad',
        kod: 'etykiety_pozostaly',
        szczegoly:
          'Liczba nieprzywróconych etykiet: 1. [EMAIL_1]: miejsca znalezione: 1, zamienione: 0. ' +
          'Przebiegi zamiany: 3. Tryb śledzenia: Off.',
      });
      for (const [dana] of ETYKIETY) expect(JSON.stringify(wynik)).not.toContain(dana);
    });

    it('przy włączonym śledzeniu nie zamienia drugi raz, bo usunięta etykieta może być nadal w tekście', async () => {
      expect(await przywroc({ tryb: 'TrackAll', pominZamiany: { '[EMAIL_1]': 1 } })).toMatchObject({
        kod: 'etykiety_pozostaly',
        szczegoly: expect.stringContaining('Przebiegi zamiany: 1. Tryb śledzenia: TrackAll.'),
      });
    });
  });

  it('przywrócenie bez klucza albo w oryginale daje błąd z kodem', async () => {
    const { o } = otoczenie();
    expect(await uruchom('przywrocenie', o)).toMatchObject({ kod: 'brak_klucza' });
    await uruchom('kopia', o);
    expect(await uruchom('przywrocenie', o)).toMatchObject({ kod: 'brak_etykiet' });
  });

  it('sesja: wynik dopiero w następnym uruchomieniu panelu', async () => {
    const { o } = otoczenie();
    expect(await uruchom('sesja', o)).toMatchObject({ stan: 'niesprawdzone', czekaj: expect.any(String) });
    expect(await uruchom('sesja', o)).toMatchObject({ stan: 'niesprawdzone' });
    expect(await uruchom('sesja', { ...o, uruchomienie: 'drugie' })).toEqual({
      stan: 'potwierdz',
      szczegoly: 'panel pamięta zapis z 2026-12-27T10:00:00.000Z',
    });
  });

  it('sesja: pusta pamięć w drugim uruchomieniu daje w tabeli błąd sesja_utracona', async () => {
    const { o } = otoczenie();
    await uruchom('sesja', o);
    // Word po ponownym uruchomieniu zgubił pamięć panelu.
    const drugie = otoczenie({ uruchomienie: 'drugie' }).o;
    const { porazka, ...wynik } = await uruchom('sesja', drugie);
    expect(wynik).toMatchObject({ stan: 'niesprawdzone' });
    expect(porazka?.pytanie).toContain('po zamknięciu');

    const sesja = zapiszPorazke(porazka!);
    expect(sesja).toMatchObject({ stan: 'blad', kod: 'sesja_utracona' });
    const srodowisko = await drugie.word.srodowisko();
    expect(tabelaWynikow({ srodowisko, system: 'macOS', wyniki: { sesja } })).toContain(
      '| Sesja po ponownym uruchomieniu | błąd | sesja_utracona: ',
    );
    // Znacznik z tego samego otwarcia panelu nie świadczy o utracie pamięci.
    expect((await uruchom('sesja', drugie)).porazka).toBeUndefined();
  });

  it('sesja: „Nie” (Word nie był zamknięty) wraca do „niesprawdzone” z prośbą o powtórzenie', async () => {
    const { o } = otoczenie();
    const sesja = proby.find((p) => p.id === 'sesja')!;
    await uruchom('sesja', o);
    const wynik = await uruchom('sesja', { ...o, uruchomienie: 'drugie' });
    expect(potwierdz(wynik, false, sesja.gdyNie)).toEqual({
      stan: 'niesprawdzone',
      czekaj: expect.stringContaining('jeszcze raz'),
    });
  });

  it('zablokowana pamięć przeglądarki daje błąd z kodem', async () => {
    const pamiec = utworzPamiec('', () => {
      throw new Error('SecurityError');
    });
    expect(await uruchom('sesja', otoczenie({ pamiec }).o)).toMatchObject({ kod: 'pamiec_niedostepna' });
  });
});
