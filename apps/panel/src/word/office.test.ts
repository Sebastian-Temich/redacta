import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

let stan: Stan;
beforeEach(() => {
  vi.unstubAllGlobals();
  stan = otworz();
});

describe('wstawienie i cofnięcie śledzonej zmiany', () => {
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
      await expect(wordOffice.wstawZapis(ZAPIS, KOTWICA)).rejects.toMatchObject({ kod: 'zmiana_niesledzona' });
      expect(stan.akapity).toEqual(przed);
      expect(stan.zakladki).toEqual({});
      expect(stan.tryb).toBe('Off');
    }
  });

  it('gdy nieśledzonego zapisu nie da się usunąć, komunikat mówi, jak zrobić to ręcznie', async () => {
    stan = otworz({ niesledz: true, tryb: 'TrackMineOnly', psuj: 'delete' });
    await expect(wordOffice.wstawZapis(ZAPIS, KOTWICA)).rejects.toMatchObject({
      kod: 'zmiana_niesledzona',
      message: expect.stringContaining('otwórz umowę od nowa'),
    });
    expect(stan.tryb).toBe('TrackMineOnly');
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
  expect(await wordOffice.zamien([['Wstęp', '[ETYKIETA]'], ['brak', 'x']])).toBe(1);
  expect(await wordOffice.czytajAkapity()).toEqual(['[ETYKIETA]', `Tu jest ${KOTWICA}, dalej tekst.`]);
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
