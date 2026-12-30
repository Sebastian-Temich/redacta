/** Ten sam raport jako plik .docx, gdy Word zablokuje pobranie PDF (W-12). Bez pdfmake, więc działa też bez niego. */
import { strToU8, zipSync } from 'fflate';
import type { Blok, Raport } from './raport.ts';

const WML = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const PAKIET = 'http://schemas.openxmlformats.org/package/2006';
const RELACJE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const TYP = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

type Styl = [id: string, nazwa: string, akapit: string, znaki: string];
type Style = Record<Blok['styl'], Styl>;

/** Raport z częściami ma o jeden poziom nagłówków więcej, żeby nawigacja w Wordzie pokazywała punkty pod ich częścią. */
function utworzStyle(zCzesciami: boolean): Style {
  const naglowek = (poziom: number, odstepy: string, znaki: string): Styl => [
    `Heading${poziom}`, `heading ${poziom}`, `<w:keepNext/><w:spacing ${odstepy}/><w:outlineLvl w:val="${poziom - 1}"/>`, znaki,
  ];
  const sekcja = zCzesciami ? 2 : 1;
  return {
    tytul: ['Title', 'Title', '<w:spacing w:after="160"/>', '<w:b/><w:color w:val="163B1D"/><w:sz w:val="40"/>'],
    // Bez części ten styl nie jest używany, więc dostaje wolny poziom.
    czesc: naglowek(zCzesciami ? 1 : 3, 'w:before="440" w:after="120"', '<w:b/><w:color w:val="163B1D"/><w:sz w:val="34"/>'),
    sekcja: naglowek(sekcja, 'w:before="280" w:after="80"', '<w:b/><w:color w:val="163B1D"/><w:sz w:val="28"/>'),
    punkt: naglowek(sekcja + 1, 'w:before="200" w:after="40"', '<w:b/><w:sz w:val="22"/>'),
    tekst: ['Normal', 'Normal', '<w:spacing w:after="60"/>', ''],
    cytat: ['Quote', 'Quote', '<w:spacing w:after="100"/><w:ind w:left="240"/>', '<w:color w:val="3C4A49"/>'],
  };
}

const ZNAKI: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const bieg = (tekst: string, format = '') =>
  `<w:r>${format && `<w:rPr>${format}</w:rPr>`}<w:t xml:space="preserve">${tekst.replace(/[&<>]/g, (z) => ZNAKI[z]!)}</w:t></w:r>`;
const poleStrony = (nazwa: string) => `<w:fldSimple w:instr="${nazwa}">${bieg('1')}</w:fldSimple>`;

const akapit = ({ styl, czesci, zNastepnym }: Blok, style: Style) => {
  const biegi = czesci.map(({ tekst, gruby, zapis }) =>
    bieg(tekst, (gruby || zapis ? '<w:b/>' : '') + (zapis ? '<w:shd w:val="clear" w:color="auto" w:fill="F9F2EB"/>' : '')),
  );
  return `<w:p><w:pPr><w:pStyle w:val="${style[styl][0]}"/>${zNastepnym ? '<w:keepNext/>' : ''}</w:pPr>${biegi.join('')}</w:p>`;
};

const definicja = ([id, nazwa, a, z]: Styl) =>
  `<w:style w:type="paragraph"${id === 'Normal' ? ' w:default="1"' : ''} w:styleId="${id}"><w:name w:val="${nazwa}"/>` +
  `<w:pPr>${a}</w:pPr><w:rPr>${z}</w:rPr></w:style>`;

export function utworzDocx({ bloki, stopka }: Raport): Uint8Array {
  const style = utworzStyle(bloki.some((b) => b.styl === 'czesc'));
  const pliki = {
    '[Content_Types].xml':
      `<Types xmlns="${PAKIET}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      ['document.main', 'styles', 'footer']
        .map((c) => `<Override PartName="/word/${c.split('.')[0]}.xml" ContentType="${TYP}.${c}+xml"/>`)
        .join('') +
      '</Types>',
    '_rels/.rels': `<Relationships xmlns="${PAKIET}/relationships"><Relationship Id="rId1" Type="${RELACJE}/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels':
      `<Relationships xmlns="${PAKIET}/relationships">` +
      ['styles', 'footer']
        .map((c, i) => `<Relationship Id="rId${i + 1}" Type="${RELACJE}/${c}" Target="${c}.xml"/>`)
        .join('') +
      '</Relationships>',
    'word/styles.xml':
      `<w:styles xmlns:w="${WML}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>` +
      `<w:sz w:val="20"/><w:lang w:val="pl-PL"/></w:rPr></w:rPrDefault></w:docDefaults>${Object.values(style).map(definicja).join('')}</w:styles>`,
    'word/footer.xml': `<w:ftr xmlns:w="${WML}"><w:p>${bieg(`${stopka} Strona `)}${poleStrony('PAGE')}${bieg(' z ')}${poleStrony('NUMPAGES')}${bieg('.')}</w:p></w:ftr>`,
    'word/document.xml':
      `<w:document xmlns:w="${WML}" xmlns:r="${RELACJE}"><w:body>${bloki.map((b) => akapit(b, style)).join('')}` +
      '<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/>' +
      '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>',
  };
  return zipSync(Object.fromEntries(Object.entries(pliki).map(([n, t]) => [n, strToU8(XML + t)])));
}
