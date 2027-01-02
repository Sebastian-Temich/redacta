import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { wordOffice } from './office.ts';

const ATRAPA = readFileSync(path.resolve(import.meta.dirname, '../../../../e2e/atrapy/office.js'), 'utf8');
const ZAPIS = ' [Zapis próbny.]';
const KOTWICA = 'Miejsce próby';

interface Stan {
  akapity: string[];
  tryb: string;
  tryby: string[];
  zakladki: Record<string, unknown>;
  zmiany: { text: string }[];
  komentarze: { content: string }[];
  podkreslenia: string[];
  zaznaczenie?: string;
  kopie: string[];
  zamkniete: number;
  zapisy: string[];
  psuj?: string;
}

function otworz(ustawienia: Record<string, unknown> = {}): Stan {
  vi.stubGlobal('atrapaWorda', {
    akapity: ['Wstęp', `Tu jest ${KOTWICA}, dalej tekst.`],
    pakiet: btoa('przyklad pliku'.repeat(3000)),
    ...ustawienia,
  });
  new Function(ATRAPA)();
  return (globalThis as unknown as { atrapaWorda: Stan }).atrapaWorda;
}

interface Zmiana {
  type: string;
  text: string;
}

/** Błąd czynności po najwyżej 5 s czekania na Worda, bez czekania w teście. */
async function bladPoCzasie(praca: Promise<unknown>): Promise<unknown> {
  if (!vi.isFakeTimers()) throw new Error('Test musi włączyć vi.useFakeTimers() przed czynnością.');
  let wynik: { blad: unknown } | undefined;
  void praca.then(() => (wynik = { blad: undefined }), (blad: unknown) => (wynik = { blad }));
  await vi.advanceTimersByTimeAsync(5_000);
  if (!wynik) throw new Error('Czynność trwa dłużej niż 5 s.');
  return wynik.blad;
}
afterEach(() => void vi.useRealTimers());

let stan: Stan;
beforeEach(() => {
  vi.unstubAllGlobals();
  stan = otworz();
});

describe('wstawienie i cofnięcie śledzonej zmiany', () => {
  beforeEach(() => void vi.useFakeTimers());

  it('wstawia śledzony zapis i przywraca poprzedni tryb śledzenia', async () => {
    await wordOffice.wstawZapis(ZAPIS, KOTWICA);
    expect(stan.akapity[1]).toBe(`Tu jest ${KOTWICA}${ZAPIS}, dalej tekst.`);
    expect(stan.zmiany).toHaveLength(1);
    expect(stan.tryby).toEqual(['TrackAll', 'Off']);
  });

  it('po błędzie wstawiania przywraca tryb i zwraca kod błędu Worda', async () => {
    stan = otworz({ tryb: 'TrackMineOnly', psuj: 'insertText' });
    await expect(wordOffice.wstawZapis(ZAPIS, KOTWICA)).rejects.toMatchObject({ code: 'GeneralException' });
    expect(stan.tryb).toBe('TrackMineOnly');
    expect(stan.akapity[1]).not.toContain(ZAPIS);
  });

  it('nieśledzony zapis znika z dokumentu, więc próbę można powtórzyć', async () => {
    const przed = [...stan.akapity];
    stan = otworz({ niesledz: true });
    for (let i = 0; i < 2; i++) {
      expect(await bladPoCzasie(wordOffice.wstawZapis(ZAPIS, KOTWICA))).toMatchObject({ kod: 'zmiana_niesledzona' });
      expect(stan.akapity).toEqual(przed);
      expect(stan.zakladki).toEqual({});
      expect(stan.tryb).toBe('Off');
    }
  });

  it('gdy nieśledzonego zapisu nie da się usunąć, komunikat mówi, jak zrobić to ręcznie', async () => {
    stan = otworz({ niesledz: true, tryb: 'TrackMineOnly', psuj: 'delete' });
    expect(await bladPoCzasie(wordOffice.wstawZapis(ZAPIS, KOTWICA))).toMatchObject({
      kod: 'zapis_pozostal',
      message: expect.stringContaining('otwórz umowę od nowa'),
    });
    expect(stan.tryb).toBe('TrackMineOnly');
  });

  it('#86: gdy Word oddaje listę zmian z opóźnieniem, panel czyta ją ponownie, a zapis jest w dokumencie raz', async () => {
    stan = otworz({ spoznioneZmiany: 3, tryb: 'TrackMineOnly' });
    expect(await bladPoCzasie(wordOffice.wstawZapis(ZAPIS, KOTWICA))).toBeUndefined();
    expect(stan.akapity[1]).toBe(`Tu jest ${KOTWICA}${ZAPIS}, dalej tekst.`);
    expect(stan.zmiany).toHaveLength(1);
    expect(stan.zapisy.filter((z) => z === 'insertText')).toHaveLength(1);
    expect(stan.tryb).toBe('TrackMineOnly');
  });

  it('#86: bez zapisu na liście zmian czeka najwyżej 5 s, sprząta i opisuje listę bez jej treści', async () => {
    const przed = `Tu jest ${KOTWICA}`;
    const cudze = [
      { type: 'Added', akapit: 1, start: przed.length - 3, dlugosc: 3, text: 'Jan Przykładowy' },
      { type: 'Deleted', akapit: 1, start: przed.length - 3, dlugosc: 3, text: 'jan@example.com' },
    ];
    stan = otworz({ niesledz: true, tryb: 'TrackMineOnly', zmiany: [...cudze] });
    const akapity = [...stan.akapity];
    const blad = await bladPoCzasie(wordOffice.wstawZapis(ZAPIS, KOTWICA));
    expect(blad).toMatchObject({
      kod: 'zmiana_niesledzona',
      szczegoly:
        'Tryb po włączeniu: TrackAll. Odczyty listy zmian: 7. Zmiany w ostatnim odczycie: 2 (Added: 1, Deleted: 1). ' +
        'Treść zgodna: nie. Treść wewnątrz większej zmiany: nie.',
    });
    expect(stan).toMatchObject({ akapity, zmiany: cudze, zakladki: {}, tryb: 'TrackMineOnly' });
  });

  it.each([
    ['z innym typem', (z: Zmiana) => (z.type = 'Formatted'), '1 (Formatted: 1). Treść zgodna: tak. Treść wewnątrz większej zmiany: nie.'],
    ['połączony z sąsiednią zmianą', (z: Zmiana) => (z.text += 'obok'), '1 (Added: 1). Treść zgodna: nie. Treść wewnątrz większej zmiany: tak.'],
  ])('#86: szczegóły odróżniają zapis %s', async (_opis, zmien, koniec) => {
    const { push } = Array.prototype;
    const zmiany: Zmiana[] = [];
    zmiany.push = (z) => {
      zmien(z);
      return push.call(zmiany, z);
    };
    stan = otworz({ zmiany });
    expect(await bladPoCzasie(wordOffice.wstawZapis(ZAPIS, KOTWICA))).toMatchObject({
      kod: 'zmiana_niesledzona',
      szczegoly: expect.stringContaining(`Zmiany w ostatnim odczycie: ${koniec}`),
    });
    expect(stan.akapity[1]).toBe(`Tu jest ${KOTWICA}, dalej tekst.`);
  });

  it('#86: gdy odczyt listy zmian nie wraca, panel też kończy po 5 s i sprząta', async () => {
    const word = (globalThis as unknown as { Word: { run(p: (k: unknown) => unknown): unknown } }).Word;
    const { run } = word;
    let wywolanie = 0;
    word.run = (praca) =>
      run((k) => {
        if (++wywolanie !== 2) return praca(k);
        const kontekst = k as { sync(): Promise<void> };
        const sync = kontekst.sync.bind(kontekst);
        kontekst.sync = () => (stan.zmiany.length > 0 ? new Promise<void>(() => {}) : sync());
        return praca(k);
      });
    const przed = [...stan.akapity];
    expect(await bladPoCzasie(wordOffice.wstawZapis(ZAPIS, KOTWICA))).toMatchObject({
      kod: 'zmiana_niesledzona',
      szczegoly: expect.stringContaining('Odczyty listy zmian: 0.'),
    });
    expect(stan).toMatchObject({ akapity: przed, zmiany: [], zakladki: {}, tryb: 'Off' });
  });

  it('W-11: błąd już po wstawieniu tekstu też zostawia dokument bez zmian', async () => {
    const przed = [...stan.akapity];
    stan = otworz({ tryb: 'TrackMineOnly' });
    // Pierwszy odczyt zmian po wstawieniu zapisu kończy się błędem.
    const word = (globalThis as unknown as { Word: { run(p: (k: unknown) => unknown): unknown } }).Word;
    const { run } = word;
    let wywolanie = 0;
    word.run = (praca) =>
      run((k) => {
        wywolanie += 1;
        if (wywolanie !== 2) return praca(k);
        const kontekst = k as { sync(): Promise<void> };
        const sync = kontekst.sync.bind(kontekst);
        kontekst.sync = async () => {
          if (stan.zmiany.length > 0) throw Object.assign(new Error('Atrapa'), { code: 'GeneralException' });
          return sync();
        };
        return praca(k);
      });
    await expect(wordOffice.wstawZapis(ZAPIS, KOTWICA)).rejects.toMatchObject({ code: 'GeneralException' });
    expect(stan).toMatchObject({ akapity: przed, zmiany: [], zakladki: {}, tryb: 'TrackMineOnly' });
  });

  it('W-11/R6: bez wskazanego tekstu wstawia w miejscu kursora', async () => {
    stan = otworz({ kursor: { akapit: 0, start: 5, dlugosc: 0 } });
    await wordOffice.wstawZapis(ZAPIS);
    expect(stan.akapity[0]).toBe(`Wstęp${ZAPIS}`);
    expect(stan.zmiany).toHaveLength(1);
    expect(stan.tryb).toBe('Off');
  });

  it('W-11/R4: dwa zapisy z własnymi zakładkami cofa się osobno, także przy takiej samej treści', async () => {
    const przed = [...stan.akapity];
    await wordOffice.wstawZapis(ZAPIS, KOTWICA, '_RedactaA');
    await wordOffice.wstawZapis(' Drugi zapis.', KOTWICA, '_RedactaB');
    await wordOffice.wstawZapis(ZAPIS, 'Wstęp', '_RedactaC');
    await wordOffice.cofnijZapis(ZAPIS, '_RedactaA');
    expect(stan.akapity).toEqual([`Wstęp${ZAPIS}`, `Tu jest ${KOTWICA} Drugi zapis., dalej tekst.`]);
    await wordOffice.cofnijZapis(' Drugi zapis.', '_RedactaB');
    await wordOffice.cofnijZapis(ZAPIS, '_RedactaC');
    expect(stan).toMatchObject({ akapity: przed, zmiany: [], zakladki: {} });
  });

  it('zapis podzielony przez Worda na kilka zmian cofa się w całości', async () => {
    const przed = [...stan.akapity];
    await wordOffice.wstawZapis('Pierwszy. Drugi.', KOTWICA);
    const [cala] = stan.zmiany as { text: string; start: number; dlugosc: number }[];
    const czesci = [
      { ...cala!, text: 'Pierwszy.', dlugosc: 9 }, { ...cala!, text: ' Drugi.', start: cala!.start + 9, dlugosc: 7 },
    ];
    stan.zmiany = czesci;
    await wordOffice.cofnijZapis('Pierwszy. Drugi.');
    expect(stan.akapity).toEqual(przed);
  });

  it('W-11/K3: zapisu zmienionego ręcznie nie rusza', async () => {
    await wordOffice.wstawZapis(ZAPIS, KOTWICA);
    stan.zmiany[0]!.text = ' [Zapis zmieniony.]';
    const przed = [...stan.akapity];
    await expect(wordOffice.cofnijZapis(ZAPIS)).rejects.toMatchObject({ kod: 'zmiana_nieodnaleziona' });
    expect(stan.akapity).toEqual(przed);
  });

  it('dwa równoczesne wstawienia dają jeden zapis, a trzecie po nich odmowę', async () => {
    const wyniki = await Promise.allSettled([
      wordOffice.wstawZapis(ZAPIS, KOTWICA),
      wordOffice.wstawZapis(ZAPIS, KOTWICA),
    ]);
    expect(wyniki.map((w) => w.status)).toEqual(['fulfilled', 'rejected']);
    await expect(wordOffice.wstawZapis(ZAPIS, KOTWICA)).rejects.toMatchObject({ kod: 'zapis_juz_wstawiony' });
    expect(stan.akapity.join().split(ZAPIS)).toHaveLength(2);
  });

  it('cofnięcie odrzuca tylko zapis Redacty, a cudza zmiana obok zostaje', async () => {
    const przed = `Tu jest ${KOTWICA}`;
    const cudza = { type: 'Added', akapit: 1, start: przed.length - 3, dlugosc: 3, text: 'óby' };
    stan = otworz({ zmiany: [cudza] });
    await wordOffice.wstawZapis(ZAPIS, KOTWICA);
    await wordOffice.cofnijZapis(ZAPIS);
    expect(stan.akapity[1]).toBe(`${przed}, dalej tekst.`);
    expect(stan.zmiany).toEqual([cudza]);
    await expect(wordOffice.cofnijZapis(ZAPIS)).rejects.toMatchObject({ kod: 'brak_zapisu' });
  });
});

it('przejście zaznacza tekst, a podkreślenie obejmuje dokładnie szukane słowa', async () => {
  await wordOffice.przejdzDo(KOTWICA);
  await wordOffice.podkresl(KOTWICA);
  expect(stan.zaznaczenie).toBe(KOTWICA);
  expect(stan.podkreslenia).toEqual([KOTWICA]);
  await expect(wordOffice.przejdzDo('nie ma takiego')).rejects.toMatchObject({ kod: 'nie_znaleziono_tekstu' });
});

it('W-27: przechodzi do wskazanego wystąpienia, a gdy jest ich mniej niż przy sprawdzeniu, zgłasza zmianę tekstu', async () => {
  const akapity = ['Od [data] do [data].', 'Od [data] do [data].'];
  stan = otworz({ akapity: [...akapity] });
  const cel = { tekst: 'Od [data] do [data].', numer: 1, ile: 2, zaznacz: { tekst: '[data]', numer: 1 } };
  await wordOffice.przejdzDoMiejsca(cel);
  expect(stan).toMatchObject({ zaznaczenie: '[data]', kursor: { akapit: 1, start: 13, dlugosc: 6 }, akapity, zapisy: [] });
  stan.akapity[0] = 'Od 1 maja do [data].';
  await expect(wordOffice.przejdzDoMiejsca(cel)).rejects.toMatchObject({ kod: 'nie_znaleziono_tekstu' });
  await expect(wordOffice.przejdzDoMiejsca({ ...cel, numer: 0, ile: 1, zaznacz: { tekst: '[data]', numer: 2 } })).rejects
    .toMatchObject({ kod: 'nie_znaleziono_tekstu' });
});

it('W-07/K6: odczyt pliku i zaznaczenia nie wykonuje żadnego polecenia zapisu, a wstawienie jest rejestrowane', async () => {
  stan = otworz({ zaznaczenie: 'Zaznaczony\rfragment' });
  expect(await wordOffice.czytajZaznaczenie()).toBe('Zaznaczony\rfragment');
  await wordOffice.pobierzPakiet();
  await wordOffice.czytajAkapity();
  expect(stan.zapisy).toEqual([]);
  await wordOffice.wstawZapis(ZAPIS, KOTWICA);
  expect(stan.zapisy).toEqual(['changeTrackingMode', 'insertText', 'insertBookmark', 'changeTrackingMode']);
});

it('bez zaznaczenia oddaje pusty tekst', async () => {
  expect(await wordOffice.czytajZaznaczenie()).toBe('');
});

it('usuwa tylko komentarz Redacty', async () => {
  stan = otworz({ komentarze: [{ content: 'cudzy' }] });
  await wordOffice.dodajKomentarz('nasz', KOTWICA);
  expect(stan.komentarze).toHaveLength(2);
  await wordOffice.usunKomentarz('nasz');
  expect(stan.komentarze).toEqual([{ content: 'cudzy' }]);
});

it('W-11/R4: z identyfikatorem usuwa jeden z takich samych komentarzy, a zmienionego i z odpowiedzią nie rusza', async () => {
  const pierwszy = await wordOffice.dodajKomentarz('nasz', KOTWICA);
  await wordOffice.dodajKomentarz('nasz');
  expect(stan.komentarze).toHaveLength(2);
  await wordOffice.usunKomentarz('nasz', pierwszy);
  expect(stan.komentarze).toMatchObject([{ content: 'nasz', id: 'k2' }]);
  await expect(wordOffice.usunKomentarz('nasz', pierwszy)).rejects.toMatchObject({ kod: 'brak_komentarza' });
  Object.assign(stan.komentarze[0]!, { odpowiedzi: [{}] });
  await expect(wordOffice.usunKomentarz('nasz', 'k2')).rejects.toMatchObject({ kod: 'komentarz_zmieniony' });
  Object.assign(stan.komentarze[0]!, { odpowiedzi: [], content: 'zmieniony' });
  await expect(wordOffice.usunKomentarz('nasz', 'k2')).rejects.toMatchObject({ kod: 'komentarz_zmieniony' });
  expect(stan.komentarze).toHaveLength(1);
});

describe('#38: komentarz z niepustą listą odpowiedzi', () => {
  const zOdpowiedziami = (...odpowiedzi: { id?: string; content?: string }[]) => {
    // Lista dokładnie taka, jak w teście: bez pozycji, którą atrapa dodaje jak Word online.
    stan = otworz({ komentarzWOdpowiedziach: false, komentarze: [{ id: 'k-tajne', content: 'nasz', odpowiedzi }] });
    return structuredClone(stan.komentarze);
  };

  it('odpowiedź innej osoby: komentarz i odpowiedź zostają, a błąd nie zdradza jej treści ani identyfikatorów', async () => {
    const przed = zOdpowiedziami({ id: 'o-tajne', content: 'Jan Przykładowy, jan@example.com' });
    const blad = await wordOffice.usunKomentarz('nasz').catch((b: unknown) => b);
    expect(blad).toMatchObject({
      kod: 'komentarz_zmieniony',
      message: 'Ktoś zmienił ten komentarz albo na niego odpowiedział.',
      szczegoly:
        'Komentarze o tej treści: 1. Komentarz 1, liczba odpowiedzi: 1; ' +
        'odpowiedź 1: ten sam identyfikator: nie, pusta treść: nie, treść komentarza: nie.',
    });
    expect((blad as { szczegoly: string }).szczegoly).not.toMatch(/tajne|Jan|Przykładowy|@/);
    expect(stan.komentarze).toEqual(przed);
    expect(stan.zapisy).toEqual([]);
  });

  it('opisuje osobno każdy komentarz i każdą odpowiedź', async () => {
    zOdpowiedziami({ id: 'k-tajne', content: 'nasz' }, { id: 'o-tajne', content: ' ' }, {});
    stan.komentarze.push({ content: 'cudzy' }, { content: 'nasz' });
    await expect(wordOffice.usunKomentarz('nasz')).rejects.toMatchObject({
      szczegoly:
        'Komentarze o tej treści: 2. Komentarz 1, liczba odpowiedzi: 3; ' +
        'odpowiedź 1: ten sam identyfikator: tak, pusta treść: nie, treść komentarza: tak; ' +
        'odpowiedź 2: ten sam identyfikator: nie, pusta treść: tak, treść komentarza: nie; ' +
        'odpowiedź 3: ten sam identyfikator: nie, pusta treść: tak, treść komentarza: nie. ' +
        'Komentarz 2, liczba odpowiedzi: 0.',
    });
    expect(stan.komentarze).toHaveLength(3);
  });

  it('gdy Word nie oddaje danych odpowiedzi, kod błędu i liczby zostają', async () => {
    zOdpowiedziami({ id: 'o-tajne', content: 'x' });
    const word = (globalThis as unknown as { Word: { run(p: (k: unknown) => unknown): unknown } }).Word;
    const { run } = word;
    word.run = (praca) =>
      run((k) => {
        const kontekst = k as { sync(): Promise<void> };
        const sync = kontekst.sync.bind(kontekst);
        let numer = 0;
        kontekst.sync = async () => {
          // Trzeci sync() czyta właściwości odpowiedzi.
          if (++numer === 3) throw Object.assign(new Error('Atrapa'), { code: 'ItemNotFound' });
          return sync();
        };
        return praca(k);
      });
    await expect(wordOffice.usunKomentarz('nasz')).rejects.toMatchObject({
      kod: 'komentarz_zmieniony',
      szczegoly:
        'Komentarze o tej treści: 1. Komentarz 1, liczba odpowiedzi: 1. Word nie oddał danych odpowiedzi: ItemNotFound.',
    });
  });
});

describe.each([
  ['z identyfikatorem', 'k-nasz'],
  ['bez identyfikatora', undefined],
])('#44: Word podaje komentarz na liście jego odpowiedzi, cofnięcie %s', (_opis, id) => {
  const CUDZY = { id: 'k-cudzy', content: 'cudzy' };
  const zKomentarzem = (nasz: Record<string, unknown> = {}) => {
    stan = otworz({ komentarze: [{ ...CUDZY }, { id: 'k-nasz', content: 'nasz', ...nasz }] });
    return structuredClone(stan.komentarze);
  };

  it('W-11/K3: komentarz znika, a inne zostają', async () => {
    zKomentarzem();
    await wordOffice.usunKomentarz('nasz', id);
    expect(stan.komentarze).toEqual([CUDZY]);
  });

  it.each(['Nie zgadzam się.', 'nasz'])('odpowiedź innej osoby „%s” zostaje razem z komentarzem', async (content) => {
    const przed = zKomentarzem({ odpowiedzi: [{ id: 'o-cudza', content }] });
    await expect(wordOffice.usunKomentarz('nasz', id)).rejects.toMatchObject({ kod: 'komentarz_zmieniony' });
    expect(stan.komentarze).toEqual(przed);
    expect(stan.zapisy).toEqual([]);
  });
});

it('#44: komentarz ze zmienioną treścią zostaje, także gdy na liście odpowiedzi jest tylko on sam', async () => {
  stan = otworz({ komentarze: [{ id: 'k-nasz', content: 'nasz, poprawiony' }] });
  await expect(wordOffice.usunKomentarz('nasz', 'k-nasz')).rejects.toMatchObject({ kod: 'komentarz_zmieniony' });
  expect(stan.komentarze).toEqual([{ id: 'k-nasz', content: 'nasz, poprawiony' }]);
  expect(stan.zapisy).toEqual([]);
});

it('#44: gdy Word milczy przy odczycie szczegółów, po krótkim limicie zostaje komentarz_zmieniony z liczbą odpowiedzi', async () => {
  stan = otworz({
    komentarzWOdpowiedziach: false,
    komentarze: [{ id: 'k-nasz', content: 'nasz', odpowiedzi: [{ id: 'o-cudza', content: 'x' }] }],
  });
  const word = (globalThis as unknown as { Word: { run(p: (k: unknown) => unknown): unknown } }).Word;
  const { run } = word;
  word.run = (praca) =>
    run((k) => {
      const kontekst = k as { sync(): Promise<void> };
      const sync = kontekst.sync.bind(kontekst);
      let numer = 0;
      // Trzeci sync() czyta szczegóły odpowiedzi i nigdy się nie kończy.
      kontekst.sync = () => (++numer === 3 ? new Promise<void>(() => {}) : sync());
      return praca(k);
    });
  vi.useFakeTimers();
  try {
    let blad: unknown;
    void wordOffice.usunKomentarz('nasz').catch((b: unknown) => (blad = b));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(blad).toMatchObject({
      kod: 'komentarz_zmieniony',
      szczegoly:
        'Komentarze o tej treści: 1. Komentarz 1, liczba odpowiedzi: 1. Word nie oddał danych odpowiedzi: limit_czasu.',
    });
  } finally {
    vi.useRealTimers();
  }
  expect(stan.komentarze).toHaveLength(1);
});

it('W-11/K5: rozpoznaje dokument tylko do odczytu i chroniony, bez zmiany dokumentu', async () => {
  for (const [ustawienia, wynik] of [
    [{}, false], [{ tylkoOdczyt: true }, true], [{ pulpit: 4 }, false], [{ pulpit: 4, ochrona: 'AllowOnlyReading' }, true],
    [{ pulpit: 4, ochrona: 'AllowOnlyRevisions' }, false], [{ pulpit: 3, ochrona: 'AllowOnlyReading' }, false],
  ] as const) {
    stan = otworz(ustawienia);
    expect(await wordOffice.tylkoDoOdczytu(), JSON.stringify(ustawienia)).toBe(wynik);
    expect(stan.zapisy).toEqual([]);
  }
});

describe('pobranie pliku .docx', () => {
  it('składa plik z fragmentów i go zamyka', async () => {
    const pakiet = await wordOffice.pobierzPakiet();
    expect(new TextDecoder().decode(pakiet)).toBe('przyklad pliku'.repeat(3000));
    expect(stan.zamkniete).toBe(1);
  });

  it('zamyka plik także po błędzie i zwraca kod Worda', async () => {
    stan = otworz({ psuj: 'getSliceAsync' });
    await expect(wordOffice.pobierzPakiet()).rejects.toMatchObject({ code: 5001 });
    expect(stan.zamkniete).toBe(1);
  });
});

it('otwiera kopię z tych samych bajtów i zamienia etykiety w dokumencie', async () => {
  const bajty = Uint8Array.from({ length: 70_000 }, (_, i) => i % 256);
  await wordOffice.otworzKopie(bajty);
  expect(Uint8Array.from(atob(stan.kopie[0]!), (z) => z.charCodeAt(0))).toEqual(bajty);
  expect(await wordOffice.zamien([['Wstęp', '[ETYKIETA]'], ['brak', 'x']])).toEqual({ znalezione: [1, 0], tryb: 'Off' });
  expect(await wordOffice.czytajAkapity()).toEqual(['[ETYKIETA]', `Tu jest ${KOTWICA}, dalej tekst.`]);
});

it.each([
  ['', ''],
  ['/Users/osoba/Umowy/umowa 100%.docx', 'umowa 100%.docx'],
  ['C:\\Umowy\\umowa #2.docx', 'umowa #2.docx'],
  ['https://firma.example/Dokumenty/Umowa%20%C5%BB.docx?web=1', 'Umowa Ż.docx'],
  ['https://firma.example/umowa%.docx', 'umowa%.docx'],
])('W-12: nazwa dokumentu z adresu „%s” to „%s”', async (adres, nazwa) => {
  stan = otworz({ adres });
  expect(await wordOffice.nazwaDokumentu()).toBe(nazwa);
  expect(stan.zapisy).toEqual([]);
});

it('podaje środowisko i najwyższy zestaw WordApi', async () => {
  stan = otworz({ platforma: 'Mac', wersja: '16.93', wordApi: 7 });
  expect(await wordOffice.srodowisko()).toEqual({
    wWordzie: true,
    platforma: 'Mac',
    wersja: '16.93',
    wordApi: '1.7',
    partycja: 'partycja-',
  });
  expect(wordOffice.obsluguje('1.8')).toBe(false);
});

it('poza Wordem nie woła jego funkcji', async () => {
  vi.stubGlobal('Office', undefined);
  expect((await wordOffice.srodowisko()).wWordzie).toBe(false);
  await expect(wordOffice.czytajAkapity()).rejects.toMatchObject({ kod: 'poza_wordem' });
});
