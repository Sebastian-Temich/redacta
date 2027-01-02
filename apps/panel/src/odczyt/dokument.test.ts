import { LIMIT_ZNAKOW_DOKUMENTU, type RegulaPunktu } from '@redacta/kontrakt';
import { sprawdzDokument } from '@redacta/silnik';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { LIMITY } from '../word/pakiet.ts';
import { czytajPakiet, czytajZaznaczenie, ocen } from './dokument.ts';
import {
  akapit, bieg, komentarze, naglowek, plikDocx, poleTekstowe, przypisy, relacje, stopka, tabela, ukryte, usuniete,
  wstawione, ZALACZNIK, zdanie,
} from './plikTestowy.ts';

const FRAZA = 'fraza kontrolna Redacty';
const punkt = (fraza = FRAZA): RegulaPunktu => ({
  id: 'kontrolny', nazwa: 'Kontrolny', pytanie: 'Czy jest fraza?', podstawa: 'przykład', waga: 'istotny', frazy: [fraza],
});
/** Części dokumentu, w których silnik znalazł frazę. */
function gdzie(pakiet: Uint8Array, fraza = FRAZA) {
  const { fragmenty } = czytajPakiet(pakiet);
  const [wynik] = sprawdzDokument(fragmenty.map((f) => f.tekst), [punkt(fraza)]);
  return wynik!.polozenia.map((p) => fragmenty[p.akapit]!.czesc);
}
const teksty = (pakiet: Uint8Array) => czytajPakiet(pakiet).fragmenty.map((f) => f.tekst);

describe('W-07/K1: części, które sprawdzamy', () => {
  it('silnik znajduje frazę osobno w tabeli, nagłówku, stopce, przypisie i komentarzu', () => {
    const pakiet = plikDocx(zdanie('Treść umowy.') + tabela(FRAZA), {
      'word/header1.xml': naglowek(FRAZA),
      'word/footer1.xml': stopka(FRAZA),
      'word/footnotes.xml': przypisy(FRAZA),
      'word/endnotes.xml': `<w:endnotes><w:endnote w:id="1">${zdanie(FRAZA)}</w:endnote></w:endnotes>`,
      'word/comments.xml': komentarze(FRAZA),
    });
    expect(gdzie(pakiet)).toEqual(['tabela', 'naglowek', 'stopka', 'przypis', 'przypis_koncowy', 'komentarz']);
  });

  it.each([
    ['tabela', plikDocx(tabela(FRAZA))],
    ['stopka', plikDocx(zdanie('a'), { 'word/footer1.xml': stopka(FRAZA) })],
    ['przypis', plikDocx(zdanie('a'), { 'word/footnotes.xml': przypisy(FRAZA) })],
    ['komentarz', plikDocx(zdanie('a'), { 'word/comments.xml': komentarze(FRAZA) })],
  ])('fraza tylko w części: %s', (czesc, pakiet) => {
    expect(gdzie(pakiet)).toEqual([czesc]);
  });

  it('R1: czyta linki i właściwości pliku', () => {
    const { fragmenty } = czytajPakiet(
      plikDocx(
        akapit(`<w:r><w:instrText>HYPERLINK "https://pole.example/</w:instrText></w:r><w:r><w:instrText>a"</w:instrText></w:r>${bieg('odnośnik')}`),
        {
          'word/_rels/document.xml.rels': relacje(['hyperlink', 'https://link.example/?a=1&amp;b=2', 'External'], ['styles', 'styles.xml']),
          'docProps/core.xml': '<cp:coreProperties><dc:title>Tytuł &amp; opis</dc:title><dc:creator></dc:creator></cp:coreProperties>',
          'docProps/app.xml': '<Properties><Company>Gmina Przykładowa</Company><Pages>3</Pages></Properties>',
        },
      ),
    );
    expect(fragmenty.map((f) => [f.czesc, f.tekst])).toEqual([
      ['tresc', 'odnośnik'],
      ['link', 'https://pole.example/a'],
      ['link', 'https://link.example/?a=1&b=2'],
      ['wlasciwosci', 'Tytuł & opis'],
      ['wlasciwosci', 'Gmina Przykładowa'],
    ]);
  });

  it('położenie to plik i numer akapitu, liczony razem z pustymi i z tabelą', () => {
    const { fragmenty } = czytajPakiet(plikDocx(zdanie('a') + '<w:p/>' + tabela('b') + akapit('') + zdanie('c')));
    expect(fragmenty).toEqual([
      { tekst: 'a', czesc: 'tresc', plik: 'word/document.xml', akapit: 0 },
      { tekst: 'b', czesc: 'tabela', plik: 'word/document.xml', akapit: 2 },
      { tekst: 'c', czesc: 'tresc', plik: 'word/document.xml', akapit: 4 },
    ]);
  });
});

describe('zapis Worda', () => {
  it('łączy różnie sformatowane kawałki zdania i zachowuje twardą spację, łączniki, tabulator i nowy wiersz', () => {
    const tresc =
      '<w:p><w:pPr><w:tabs><w:tab w:val="left"/></w:tabs></w:pPr>' +
      bieg('fraza') + bieg('\u00A0kontrol', '<w:b/>') +
      '<w:r><w:softHyphen/><w:t>na Red</w:t></w:r>' + bieg('acty', '<w:i/>') +
      '<w:r><w:tab/><w:t>e</w:t><w:noBreakHyphen/><w:t>mail</w:t><w:br/><w:t>&#8222;x&#8221;</w:t></w:r></w:p>';
    expect(teksty(plikDocx(tresc))).toEqual(['fraza\u00A0kontrol\u00ADna Redacty\te\u2011mail\n\u201Ex\u201D']);
    expect(gdzie(plikDocx(tresc))).toEqual(['tresc']);
  });

  it.each(['document.main', 'macroEnabled', 'template'])('czyta główną treść rodzaju %s', (rodzaj) => {
    expect(teksty(plikDocx(zdanie('a'), {}, rodzaj.replace('.main', '')))).toEqual(['a']);
  });
});

describe('W-07/K2: części, których nie sprawdzamy', () => {
  const wszystkie = zdanie('Widoczny') + wstawione(FRAZA) + usuniete(FRAZA) + poleTekstowe(FRAZA) + ukryte(FRAZA);

  it('ostrzeżenie wymienia śledzone zmiany, pole tekstowe, ukryty tekst i załącznik, a ich treść nie jest sprawdzana', () => {
    const pakiet = plikDocx(wszystkie, ZALACZNIK);
    expect(czytajPakiet(pakiet).pominiete).toEqual({ zmiany: 2, pola: 1, ukryty: 1, zalaczniki: 1, nieodczytane: [] });
    expect(teksty(pakiet)).toEqual(['Widoczny']);
  });

  it.each([
    ['zmiany', wstawione('x'), {}],
    ['zmiany', usuniete('x'), {}],
    ['zmiany', akapit('<w:moveFrom w:id="1"></w:moveFrom>'), {}],
    ['pola', poleTekstowe('x'), {}],
    ['pola', akapit('<w:r><w:drawing><dgm:relIds r:dm="rId1"/></w:drawing></w:r>'), {}],
    ['ukryty', ukryte('x'), {}],
    ['zalaczniki', '', ZALACZNIK],
    ['zalaczniki', '', { 'word/_rels/document.xml.rels': relacje(['package', 'embeddings/arkusz.xlsx']) }],
  ])('wykrywa osobno: %s %#', (rodzaj, tresc, inne) => {
    const { pominiete } = czytajPakiet(plikDocx(zdanie('a') + tresc, inne));
    expect(pominiete).toEqual({ zmiany: 0, pola: 0, ukryty: 0, zalaczniki: 0, nieodczytane: [], [rodzaj]: 1 });
  });

  it('wykrywa je także poza główną treścią', () => {
    const { pominiete, fragmenty } = czytajPakiet(
      plikDocx(zdanie('a'), { 'word/footer1.xml': `<w:ftr>${ukryte('b')}${wstawione('c')}</w:ftr>` }),
    );
    expect(pominiete).toMatchObject({ zmiany: 1, ukryty: 1 });
    expect(fragmenty.map((f) => f.tekst)).toEqual(['a']);
  });

  it('ukrycie ze stylu działa tak samo, a wyłączone ukrycie i sam znak akapitu nie ostrzegają', () => {
    const style =
      '<w:styles><w:style w:type="character" w:styleId="Uk"><w:rPr><w:vanish/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Dalszy"><w:basedOn w:val="Uk"/></w:style></w:styles>';
    const pakiet = plikDocx(
      akapit(bieg('A', '<w:rStyle w:val="Uk"/>') + bieg('B', '<w:rStyle w:val="Uk"/><w:vanish w:val="0"/>')) +
        akapit(`<w:pPr><w:pStyle w:val="Dalszy"/></w:pPr>${bieg('C')}`) +
        akapit(`<w:pPr><w:rPr><w:vanish/></w:rPr></w:pPr>${bieg('D')}`) +
        akapit(bieg('E', '<w:rPrChange w:id="1"><w:rPr><w:vanish/></w:rPr></w:rPrChange>')),
      { 'word/styles.xml': style },
    );
    expect(teksty(pakiet)).toEqual(['B', 'D', 'E']);
    expect(czytajPakiet(pakiet).pominiete.ukryty).toBe(2);
  });

  it('W-27/K2: tekst wstawiony w śledzonej zmianie jest osobno, bez usuniętego, przeniesionego i ukrytego, a ostrzeżenie się nie zmienia', () => {
    const wZmianie = (znacznik: string, srodek: string) => `<w:${znacznik} w:id="1">${srodek}</w:${znacznik}>`;
    const { fragmenty, zeWstawionymi, pominiete } = czytajPakiet(
      plikDocx(
        akapit(
          bieg('Umowa z dnia ') + wZmianie('ins', bieg('[data]') + bieg('ukryte', '<w:vanish/>')) +
            wZmianie('del', '<w:r><w:tab/><w:delText>jutra</w:delText></w:r>') + wZmianie('moveFrom', bieg('stąd')) + bieg('.'),
        ) + wstawione('Nowy akapit') + usuniete('Dawny akapit'),
        { 'word/comments.xml': komentarze('uwaga') },
      ),
    );
    expect(fragmenty.map((f) => f.tekst)).toEqual(['Umowa z dnia .', 'uwaga']);
    expect(zeWstawionymi!.map((f) => [f.tekst, f.czesc, f.akapit])).toEqual([
      ['Umowa z dnia [data].', 'tresc', 0], ['Nowy akapit', 'tresc', 1], ['uwaga', 'komentarz', 0],
    ]);
    expect(pominiete).toMatchObject({ zmiany: 5, ukryty: 0 });
    expect(czytajPakiet(plikDocx(zdanie('a') + usuniete('b')))).not.toHaveProperty('zeWstawionymi');
  });

  it('zwykły dokument nie ma ostrzeżeń', () => {
    expect(czytajPakiet(plikDocx(zdanie('a'))).pominiete).toEqual({ zmiany: 0, pola: 0, ukryty: 0, zalaczniki: 0, nieodczytane: [] });
  });
});

describe('W-07/K4: zły i za długi plik', () => {
  it('uszkodzona część nie przerywa odczytu reszty i trafia do ostrzeżenia', () => {
    const pakiet = plikDocx(zdanie('Treść'), {
      'word/header1.xml': '<w:hdr><w:p>',
      'word/footer1.xml': '<w:ftr><w:p></w:ftr></w:p>',
      'word/comments.xml': komentarze('uwaga'),
    });
    const { fragmenty, pominiete } = czytajPakiet(pakiet);
    expect(fragmenty.map((f) => f.tekst)).toEqual(['Treść', 'uwaga']);
    expect(pominiete.nieodczytane).toEqual(['naglowek', 'stopka']);
  });

  it('część z uszkodzonymi skompresowanymi danymi też nie przerywa odczytu', () => {
    const pakiet = plikDocx(zdanie('Treść'), { 'word/header1.xml': naglowek('Nagłówek '.repeat(50)) });
    // Nagłówek lokalny ZIP: 30 bajtów, nazwa, potem dane; pierwszy bajt 0x07 to nieistniejący rodzaj bloku.
    const nazwa = Buffer.from(pakiet).indexOf('word/header1.xml');
    pakiet[nazwa + 'word/header1.xml'.length] = 0x07;
    const { fragmenty, pominiete } = czytajPakiet(pakiet);
    expect(fragmenty.map((f) => f.tekst)).toEqual(['Treść']);
    expect(pominiete.nieodczytane).toEqual(['naglowek']);
  });

  it.each([
    ['pusty', new Uint8Array(0)],
    ['nie .docx', strToU8('to nie jest docx')],
    ['ucięty', plikDocx(zdanie('a')).slice(0, 200)],
    ['bez głównej treści', zipSync({ 'a.xml': strToU8('<a/>') })],
    ['z niedomkniętą treścią', plikDocx('<w:p><w:r>')],
    ['z samymi otwarciami znaczników', plikDocx('<'.repeat(2_000_000))],
  ])('uszkodzony plik (%s) kończy się kodem, a nie zawieszeniem', (_, zly) => {
    const start = performance.now();
    expect(() => czytajPakiet(zly)).toThrow(expect.objectContaining({ kod: 'pakiet_uszkodzony' }));
    expect(performance.now() - start).toBeLessThan(2000);
  });

  it('za duży plik, treść po rozpakowaniu albo liczba części daje kod pakiet_za_duzy przed rozpakowaniem', () => {
    const zaDuzy = expect.objectContaining({ kod: 'pakiet_za_duzy' });
    const bomba = plikDocx(zdanie('0'.repeat(1_000_000)));
    expect(bomba.length).toBeLessThan(10_000);
    expect(() => czytajPakiet(bomba, { ...LIMITY, rozpakowane: 500_000 })).toThrow(zaDuzy);
    expect(() => czytajPakiet(bomba, { ...LIMITY, pakiet: 100 })).toThrow(zaDuzy);
    expect(() => czytajPakiet(bomba, { ...LIMITY, czesci: 1 })).toThrow(zaDuzy);
  });

  it('ocena: pusty, gotowy na granicy 180 000 znaków i za długi o jeden znak dalej', () => {
    const zDlugoscia = (n: number) => ocen(czytajPakiet(plikDocx(zdanie('a'.repeat(n)))));
    expect(zDlugoscia(LIMIT_ZNAKOW_DOKUMENTU)).toBe('gotowy');
    expect(zDlugoscia(LIMIT_ZNAKOW_DOKUMENTU + 1)).toBe('za_dlugi');
    const wlasciwosci = { 'docProps/core.xml': '<cp:coreProperties><dc:title>Tytuł</dc:title></cp:coreProperties>' };
    expect(ocen(czytajPakiet(plikDocx(zdanie(' \u00A0'), wlasciwosci)))).toBe('pusty');
  });
});

it('zaznaczenie dzieli się na akapity, tak jak oddaje je Word', () => {
  expect(czytajZaznaczenie('Pierwszy\rDrugi\r\n\u0007Trzeci').fragmenty).toEqual([
    { tekst: 'Pierwszy', czesc: 'zaznaczenie', plik: '', akapit: 0 },
    { tekst: 'Drugi', czesc: 'zaznaczenie', plik: '', akapit: 1 },
    { tekst: 'Trzeci', czesc: 'zaznaczenie', plik: '', akapit: 2 },
  ]);
});

it('odczyt nie zmienia bajtów pliku (R5)', () => {
  const pakiet = plikDocx(zdanie('a'), ZALACZNIK);
  const przed = Uint8Array.from(pakiet);
  czytajPakiet(pakiet);
  expect(pakiet).toEqual(przed);
  expect(Object.keys(unzipSync(pakiet))).toContain('word/document.xml');
});
