import { readFileSync } from 'node:fs';
import path from 'node:path';
import { XMLValidator } from 'fast-xml-parser';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ETYKIETY, KOTWICA, STRONY, umowaPrzykladowa } from '../ekrany/proba/umowa.ts';
import { akapityPakietu, LIMITY, opiszPakiet, zamienWPakiecie } from './pakiet.ts';

const plik = new Uint8Array(
  readFileSync(path.resolve(import.meta.dirname, '../../../../docs/07-realizacja/przyklad-umowa-60-stron.docx')),
);
const xml = (pakiet: Uint8Array, nazwa: string) => strFromU8(unzipSync(pakiet)[nazwa]!);
const liczby = (pakiet: Uint8Array) =>
  Object.fromEntries(opiszPakiet(pakiet).pominiete.map((p) => [p.nazwa, p.liczba]));

/** Dokument z jedną częścią główną o nazwie innej niż document.xml, jak w Wordzie w przeglądarce. */
function dokument(tresc: string, inne: Record<string, string> = {}): Uint8Array {
  const typy = Object.keys(inne)
    .map((n) => {
      const rodzaj = path.basename(n, '.xml').replace(/\d+$/, '');
      return `<Override PartName="/${n}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${rodzaj}+xml"/>`;
    })
    .join('');
  const pliki = {
    '[Content_Types].xml': `<Types><Override PartName="/word/document2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>${typy}</Types>`,
    'word/document2.xml': `<w:document><w:body>${tresc}</w:body></w:document>`,
    ...inne,
  };
  return zipSync(Object.fromEntries(Object.entries(pliki).map(([n, t]) => [n, strToU8(t)])));
}

describe('umowa przykładowa', () => {
  it('plik w docs/ jest aktualny (pnpm proba:umowa)', () => {
    expect(Buffer.from(plik).equals(Buffer.from(umowaPrzykladowa()))).toBe(true);
  });

  it('ma 60 stron, tabele, przypisy, stopkę i komentarze, a każda strona jest oznaczona jako przykładowa', () => {
    expect(xml(plik, 'word/document.xml').match(/<w:pageBreakBefore\/>/g)).toHaveLength(STRONY - 1);
    expect(opiszPakiet(plik).tabele).toBe(12);
    expect(liczby(plik)).toEqual({
      nagłówki: 1,
      stopki: 1,
      'przypisy dolne': 15,
      komentarze: 6,
      'pola tekstowe': 1,
      'śledzone zmiany': 1,
      'ukryty tekst': 1,
      'metadane (autor, tytuł)': 2,
    });
    expect(xml(plik, 'word/header1.xml')).toContain('DOKUMENT PRZYKŁADOWY');
  });

  it('każda część jest poprawnym XML, także w kopii z etykietami', () => {
    for (const pakiet of [plik, zamienWPakiecie(plik, ETYKIETY)]) {
      for (const n of Object.keys(unzipSync(pakiet))) expect(XMLValidator.validate(xml(pakiet, n)), n).toBe(true);
    }
  });

  it('ma miejsce próby dokładnie raz', () => {
    expect(akapityPakietu(plik).filter((a) => a.includes(KOTWICA))).toHaveLength(1);
  });
});

describe('pominięte części', () => {
  it.each([
    ['nagłówki', '', { 'word/header1.xml': '<w:hdr><w:t>a</w:t></w:hdr>', 'word/header2.xml': '<w:hdr></w:hdr>' }],
    ['stopki', '', { 'word/footer1.xml': '<w:ftr><w:t>a</w:t></w:ftr>' }],
    [
      'przypisy dolne',
      '',
      { 'word/footnotes.xml': '<w:footnote w:type="separator" w:id="-1"/><w:footnote w:id="1"><w:t>a</w:t></w:footnote>' },
    ],
    ['przypisy końcowe', '', { 'word/endnotes.xml': '<w:endnote w:id="1"><w:t>a</w:t></w:endnote>' }],
    ['komentarze', '', { 'word/comments.xml': '<w:comments><w:comment w:id="1"/></w:comments>' }],
    [
      'pola tekstowe',
      '<mc:Choice><w:txbxContent></w:txbxContent></mc:Choice><mc:Fallback><w:txbxContent></w:txbxContent></mc:Fallback>',
      {},
    ],
    ['śledzone zmiany', '<w:del w:id="1"></w:del>', {}],
    ['ukryty tekst', '<w:vanish/><w:vanish w:val="0"/>', {}],
    ['obrazy', '<pic:pic></pic:pic>', {}],
    ['osadzone pliki', '<o:OLEObject Type="Embed"/>', {}],
    ['metadane (autor, tytuł)', '', { 'docProps/core.xml': '<dc:creator>A</dc:creator><dc:title></dc:title>' }],
  ])('wykrywa: %s', (nazwa, tresc, inne) => {
    expect(liczby(dokument(`<w:p></w:p>${tresc}`, inne))).toEqual({ [nazwa]: 1 });
  });

  it('dokument bez takich części ma pustą listę', () => {
    expect(opiszPakiet(dokument('<w:p></w:p>'))).toEqual({ tabele: 0, pominiete: [] });
  });
});

describe('zły pakiet', () => {
  it('uszkodzony plik daje kod pakiet_uszkodzony', () => {
    for (const zly of [new Uint8Array(0), strToU8('to nie jest docx'), plik.slice(0, plik.length / 2)]) {
      expect(() => opiszPakiet(zly)).toThrow(expect.objectContaining({ kod: 'pakiet_uszkodzony' }));
    }
    expect(() => opiszPakiet(zipSync({ 'a.xml': strToU8('<a/>') }))).toThrow(
      expect.objectContaining({ kod: 'pakiet_uszkodzony' }),
    );
  });

  it('za duży plik, treść po rozpakowaniu albo liczba części daje kod pakiet_za_duzy', () => {
    const zaDuzy = expect.objectContaining({ kod: 'pakiet_za_duzy' });
    expect(() => opiszPakiet(plik, { ...LIMITY, pakiet: 1000 })).toThrow(zaDuzy);
    expect(() => opiszPakiet(plik, { ...LIMITY, czesci: 3 })).toThrow(zaDuzy);
    const bomba = dokument('0'.repeat(1_000_000));
    expect(bomba.length).toBeLessThan(10_000);
    expect(() => opiszPakiet(bomba, { ...LIMITY, rozpakowane: 500_000 })).toThrow(zaDuzy);
  });
});

describe('kopia z etykietami', () => {
  it('nie ma danych w żadnej części, także gdy Word podzielił nazwisko na fragmenty', () => {
    const kopia = zamienWPakiecie(plik, ETYKIETY);
    const tekst = akapityPakietu(kopia).join('\n');
    for (const [dana, etykieta] of ETYKIETY) {
      expect(tekst).toContain(etykieta);
      for (const n of Object.keys(unzipSync(kopia))) expect(xml(kopia, n).includes(dana), n).toBe(false);
    }
    expect(tekst).not.toContain('Żółć-Fikcyjny');
    expect(akapityPakietu(zamienWPakiecie(kopia, ETYKIETY.map(([d, e]) => [e, d])))).toEqual(akapityPakietu(plik));
  });

  it('zachowuje znaki specjalne XML', () => {
    const d = dokument('<w:p><w:r><w:t>A &amp; B: Jan &lt;x&gt;</w:t></w:r></w:p>');
    expect(akapityPakietu(zamienWPakiecie(d, [['Jan', '[OSOBA_1]']]))).toEqual(['A & B: [OSOBA_1] <x>']);
  });
});
