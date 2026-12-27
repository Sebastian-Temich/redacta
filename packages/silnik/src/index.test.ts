import { describe, expect, it } from 'vitest';
import lista from '../dane/lista-przykladowa.json';
import umowa1 from '../dane/umowa-przykladowa-1-kompletna.json';
import umowa2 from '../dane/umowa-przykladowa-2-dwa-braki.json';
import umowa3 from '../dane/umowa-przykladowa-3-same-braki.json';
import { akapityZTekstu, skrotDokumentu, sprawdzDokument, type Punkt } from './index.ts';

const pelnaLista = lista.punkty as Punkt[];
const punkt = (...frazy: string[]): Punkt[] => [{ id: 'p', waga: 'istotny', frazy }];
const stan = (akapity: string[], ...frazy: string[]) => sprawdzDokument(akapity, punkt(...frazy))[0]?.stan;
/** Fragmenty oryginalnego tekstu wskazane przez położenia. */
const cytaty = (akapity: string[], ...frazy: string[]) =>
  sprawdzDokument(akapity, punkt(...frazy))[0]!.polozenia.map((p) =>
    akapity[p.akapit]!.slice(p.start, p.start + p.dlugosc),
  );

describe('W-08/K7: stan punktu', () => {
  it('jedna z dwóch fraz wystarcza: Zapis jest, sprawdź treść', () => {
    expect(stan(['Spółka zgłasza każdy incydent.'], 'naruszenie', 'incydent')).toBe('jest');
  });

  it('bez obu fraz: Brakuje zapisu, bez położeń', () => {
    expect(sprawdzDokument(['Spółka prowadzi rejestr.'], punkt('naruszenie', 'incydent'))).toEqual([
      { id: 'p', waga: 'istotny', stan: 'brak', polozenia: [] },
    ]);
  });
});

describe('W-08/K8: całe słowa i gwiazdka', () => {
  it('fraza audyt nie pasuje do słowa audytor', () => {
    expect(stan(['Audytor wewnętrzny.'], 'audyt')).toBe('brak');
  });

  it.each(['Audytor wewnętrzny.', 'Prawo do audytu', 'audyt'])('fraza audyt* pasuje do: %s', (tekst) => {
    expect(stan([tekst], 'audyt*')).toBe('jest');
  });

  it('początek frazy też musi być początkiem słowa', () => {
    expect(stan(['autoaudyt', 'samoaudytor'], 'audyt', 'audyt*')).toBe('brak');
  });

  it('polskie litery i cyfry należą do słowa', () => {
    expect(stan(['środków', 'żaudyt', 'audyt2', 'audytę'], 'środk', 'audyt', 'rodków')).toBe('brak');
  });

  it('interpunkcja i myślnik kończą słowo', () => {
    for (const tekst of ['(audyt)', '„audyt”', 'audyt, kontrola', 'audyt-kontrola', 'audyt.']) {
      expect(stan([tekst], 'audyt')).toBe('jest');
    }
  });

  it('gwiazdka w środku frazy obejmuje tylko końcówkę swojego słowa', () => {
    expect(stan(['Naruszenia ochrony danych'], 'naruszeni* ochrony')).toBe('jest');
    expect(stan(['Naruszenia zasad ochrony'], 'naruszeni* ochrony')).toBe('brak');
    expect(stan(['Naruszenia ochrony'], 'naruszeni* ochron')).toBe('brak');
  });
});

describe('W-08/K9: kolejność, akapit, wielkość liter i spacje', () => {
  it('nie pasuje przy innej kolejności słów', () => {
    expect(stan(['kontroli prawo'], 'prawo kontroli')).toBe('brak');
  });

  it('nie pasuje, gdy słowa są w różnych akapitach', () => {
    expect(stan(['Gmina ma prawo', 'kontroli Spółki'], 'prawo kontroli')).toBe('brak');
    expect(stan(akapityZTekstu('Gmina ma prawo\r\nkontroli Spółki'), 'prawo kontroli')).toBe('brak');
  });

  it('nie pasuje, gdy między słowami jest inne słowo', () => {
    expect(stan(['prawo stałej kontroli'], 'prawo kontroli')).toBe('brak');
  });

  it('wielkość liter i podwójna spacja nie przeszkadzają', () => {
    expect(stan(['PRAWO  KONTROLI'], 'prawo kontroli')).toBe('jest');
    expect(stan(['ŻĄDANIE OSÓB'], 'żądanie osób')).toBe('jest');
    expect(stan(['prawo kontroli'], ' Prawo   Kontroli ')).toBe('jest');
  });
});

describe('ujednolicenie tekstu (karta W-08, W-07 przypadki brzegowe)', () => {
  it.each([
    ['twarda spacja', 'prawo\u00A0kontroli', 'prawo kontroli'],
    ['łamanie wiersza w akapicie', 'prawo\u000Bkontroli', 'prawo kontroli'],
    ['tabulator', 'prawo\tkontroli', 'prawo kontroli'],
    ['miękki dywiz', 'naru\u00ADszenie', 'naruszenie'],
    ['miękki dywiz Worda', 'naru\u001Fszenie', 'naruszenie'],
    ['spacja zerowej szerokości', 'naru\u200Bszenie', 'naruszenie'],
    ['półpauza', '24\u2013godzinny', '24-godzinny'],
    ['twardy łącznik', 'e\u2011mail', 'e-mail'],
    ['twardy łącznik Worda', 'e\u001Email', 'e-mail'],
    ['cudzysłowy', '\u201EAdministrator\u201D', '"administrator"'],
    ['cudzysłowy ostrokątne', '\u00ABAdministrator\u00BB', '\u201EAdministrator\u201D'],
    ['apostrof', 'Smith\u2019a', "smith'a"],
    ['rozłożone polskie litery', 'z\u0307a\u0328danie', 'żądanie'],
  ])('%s', (_, tekst, fraza) => {
    expect(cytaty([tekst], fraza)).toEqual([tekst]);
  });
});

describe('położenia', () => {
  it('wskazują oryginalny tekst mimo ujednolicenia', () => {
    const akapity = ['Wstęp.', 'Tu\u00AD: İ  „Prawo \u00A0KONTROLI”, dalej audytu.'];
    expect(cytaty(akapity, 'prawo kontroli', 'audyt*')).toEqual(['Prawo \u00A0KONTROLI', 'audytu']);
    expect(sprawdzDokument(akapity, punkt('audyt*'))[0]?.polozenia).toEqual([
      { akapit: 1, start: akapity[1]!.indexOf('audytu'), dlugosc: 6 },
    ]);
  });

  it('obejmują każde wystąpienie w kolejności dokumentu, bez powtórzeń z zachodzących fraz', () => {
    expect(cytaty(['audyt i audyt', 'prawo do audytu'], 'audyt', 'audyt*', 'prawo do audytu')).toEqual([
      'audyt', 'audyt', 'prawo do audytu',
    ]);
  });
});

describe('dane przykładowe', () => {
  it.each([umowa1, umowa2, umowa3])('$nazwa', ({ tekst, oczekiwane }) => {
    const wynik = sprawdzDokument(akapityZTekstu(tekst), pelnaLista);
    expect(Object.fromEntries(wynik.map((w) => [w.id, w.stan]))).toEqual(oczekiwane);
  });
});

describe('W-08/K2: czas', () => {
  const zegar = (praca: () => void) => {
    const start = Date.now();
    praca();
    return Date.now() - start;
  };

  it('180 000 znaków i pełna lista przykładowa: do 2 sekund', () => {
    const wzor = `${umowa1.tekst}\n${umowa3.tekst}\n`;
    const tekst = wzor.repeat(Math.ceil(180_000 / wzor.length)).slice(0, 180_000);
    const akapity = akapityZTekstu(tekst);
    let wynik: ReturnType<typeof sprawdzDokument> = [];
    expect(zegar(() => (wynik = sprawdzDokument(akapity, pelnaLista)))).toBeLessThan(2000);
    expect(tekst).toHaveLength(180_000);
    expect(wynik).toHaveLength(12);
    expect(wynik.every((w) => w.stan === 'jest')).toBe(true);
  });

  it('fraza ze znakami specjalnymi nie zawiesza silnika i jest zwykłym tekstem', () => {
    const zlosliwe = ['(a+)+$', '(a|a)*b', '.*.*.*x', '[a-z]+', '\\', '^(([a-z])+.)+$', 'aaa*', `${'a'.repeat(199)}b`];
    const teksty = ['a'.repeat(180_000), 'a '.repeat(90_000), '(a'.repeat(90_000), '*'.repeat(180_000)];
    for (const tekst of teksty) {
      expect(zegar(() => sprawdzDokument([tekst], punkt(...zlosliwe)))).toBeLessThan(2000);
    }
    expect(stan(['aaaa'], '(a+)+$', '.*', '[a-z]+')).toBe('brak');
    expect(cytaty(['wzór (a+)+$ i [a-z]+'], '(a+)+$', '[a-z]+')).toEqual(['(a+)+$', '[a-z]+']);
  });

  it.each(['', '   ', '\u200B', '*'])('fraza bez słów (%j) nie pasuje do zwykłego tekstu', (fraza) => {
    expect(stan(['Zwykły tekst'], fraza)).toBe('brak');
  });
});

describe('skrót dokumentu (ADR-006)', () => {
  const bajty = (tekst: string) => Uint8Array.from(tekst, (z) => z.charCodeAt(0));
  const klucz = bajty('klucz-organizacji-przykladowej');

  it('to HMAC-SHA-256: wektor 2 z RFC 4231', async () => {
    expect(await skrotDokumentu(['what do ya want for nothing?'], bajty('Jefe'))).toBe(
      '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
    );
  });

  it('jest taki sam po zmianie samych spacji, wielkości liter i pustych akapitów', async () => {
    const wzorzec = await skrotDokumentu(['Prawo kontroli', 'Audyt'], klucz);
    expect(await skrotDokumentu(['PRAWO \u00A0kontroli ', '', 'audyt'], klucz)).toBe(wzorzec);
  });

  it('zmienia się z treścią, podziałem na akapity i kluczem organizacji', async () => {
    const skroty = await Promise.all([
      skrotDokumentu(['prawo kontroli'], klucz),
      skrotDokumentu(['prawo audytu'], klucz),
      skrotDokumentu(['prawo', 'kontroli'], klucz),
      skrotDokumentu(['prawo kontroli'], bajty('inny-klucz')),
    ]);
    expect(new Set(skroty).size).toBe(4);
  });

  it('bez klucza odmawia, bo skrót dałoby się porównać między klientami', async () => {
    await expect(skrotDokumentu(['prawo'], new Uint8Array())).rejects.toThrow('klucz');
  });
});
