/**
 * Przykładowa umowa do prób: 60 stron, wyłącznie dane fikcyjne. Gotowy plik leży w
 * docs/07-realizacja/przyklad-umowa-60-stron.docx; po zmianie tutaj odtwarza go `pnpm proba:umowa`.
 */
import { strToU8, zipSync, type Zippable } from 'fflate';

export const STRONY = 60;
/** Miejsce, którego szukają próby. Występuje w dokumencie raz. */
export const KOTWICA = 'Miejsce próby Redacty';

/** Fikcyjne dane z umowy i etykiety, które zastępują je w kopii. */
export const ETYKIETY: [dana: string, etykieta: string][] = [
  ['Anna Przykładowa', '[OSOBA_1]'],
  ['Łukasz Żółć-Fikcyjny', '[OSOBA_2]'],
  ['Gmina Przykładowo', '[ORGANIZACJA_1]'],
  ['anna.przykladowa@example.com', '[EMAIL_1]'],
];

const NS = [
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"',
  'xmlns:v="urn:schemas-microsoft-com:vml"',
  'xmlns:o="urn:schemas-microsoft-com:office:office"',
].join(' ');
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const WML = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const DATA = '2026-12-01T10:00:00Z';

const tekst = (t: string, format = '') =>
  `<w:r>${format && `<w:rPr>${format}</w:rPr>`}<w:t xml:space="preserve">${t}</w:t></w:r>`;
const akapit = (srodek: string, format = '') => `<w:p>${format && `<w:pPr>${format}</w:pPr>`}${srodek}</w:p>`;

const TEMATY = [
  'Przedmiot powierzenia',
  'Czas trwania przetwarzania',
  'Charakter i cel przetwarzania',
  'Rodzaj danych osobowych',
  'Obowiązki podmiotu przetwarzającego',
  'Poufność i upoważnienia',
  'Środki bezpieczeństwa',
  'Dalsze powierzenie',
  'Zgłaszanie naruszeń',
  'Prawo kontroli',
];
const ZDANIA = [
  'Podmiot przetwarzający wykonuje czynności wyłącznie na udokumentowane polecenie administratora.',
  'Strony uzgadniają zakres czynności na piśmie i przechowują uzgodnienia przez cały okres umowy.',
  'Osoby dopuszczone do danych otrzymują imienne upoważnienie i zobowiązują się do zachowania tajemnicy.',
  'Każda ze stron wyznacza osobę do kontaktu i niezwłocznie informuje o jej zmianie.',
  'Treść tego rozdziału jest fikcyjna i służy tylko do sprawdzenia, jak długo Word czyta długi dokument.',
];

function tabela(strona: number): string {
  const komorka = (t: string) => `<w:tc><w:tcPr><w:tcW w:w="4500" w:type="dxa"/></w:tcPr>${akapit(tekst(t))}</w:tc>`;
  const wiersz = (a: string, b: string) => `<w:tr>${komorka(a)}${komorka(b)}</w:tr>`;
  const krawedzie = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map((k) => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="808080"/>`)
    .join('');
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders>${krawedzie}</w:tblBorders></w:tblPr>` +
    '<w:tblGrid><w:gridCol w:w="4500"/><w:gridCol w:w="4500"/></w:tblGrid>' +
    wiersz('Kategoria danych', 'Okres przechowywania') +
    wiersz(`Dane kontaktowe, zestaw ${strona}`, '12 miesięcy') +
    wiersz('Dane o świadczeniach', '5 lat') +
    `</w:tbl>${akapit('')}`
  );
}

function pierwszaStrona(): string {
  const [osoba1, osoba2, organizacja, email] = ETYKIETY.map(([dana]) => dana);
  return [
    akapit(tekst('Umowa powierzenia przetwarzania danych (dokument przykładowy)', '<w:b/><w:sz w:val="32"/>')),
    akapit(tekst(`Administrator: ${organizacja}, reprezentowana przez: ${osoba1}, ${email}.`)),
    // Word często dzieli tekst na fragmenty; nazwisko w dwóch fragmentach sprawdza zamianę na etykiety.
    akapit(
      tekst('Podmiot przetwarzający: Fikcyjna Spółka Testowa, reprezentowana przez: ') +
        tekst(osoba2!.slice(0, 8)) +
        tekst(osoba2!.slice(8), '<w:b/>') +
        tekst('.'),
    ),
    akapit(tekst(`${KOTWICA}. Zażółć gęślą jaźń, ZAŻÓŁĆ GĘŚLĄ JAŹŃ.`)),
    akapit(
      tekst('Zapis zmieniony wcześniej przez inną osobę: ') +
        `<w:ins w:id="901" w:author="Osoba przykładowa" w:date="${DATA}">${tekst('termin wynosi 30 dni')}</w:ins>` +
        tekst('.'),
    ),
    akapit(tekst('Widoczny początek akapitu.') + tekst(' Ukryty tekst przykładowy.', '<w:vanish/>')),
    akapit(
      '<w:r><w:pict><v:shape id="Pole1" style="width:300pt;height:40pt" stroked="t"><v:textbox>' +
        `<w:txbxContent>${akapit(tekst('Pole tekstowe z przykładową uwagą.'))}</w:txbxContent>` +
        '</v:textbox></v:shape></w:pict></w:r>',
    ),
  ].join('');
}

function strona(nr: number): string {
  const temat = TEMATY[(nr - 1) % TEMATY.length];
  const odNowejStrony = nr > 1 ? '<w:pageBreakBefore/>' : '';
  const przypis =
    nr % 4 === 0
      ? `<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteReference w:id="${nr / 4}"/></w:r>`
      : '';
  const id = nr / 10;
  const komentarz = nr % 10 === 0;
  const [przed, po] = komentarz
    ? [
        `<w:commentRangeStart w:id="${id}"/>`,
        `<w:commentRangeEnd w:id="${id}"/><w:r><w:commentReference w:id="${id}"/></w:r>`,
      ]
    : ['', ''];
  const akapity = [0, 1, 2, 3].map((a) => {
    const zdania = ZDANIA.map((_, z) => ZDANIA[(a + z + nr) % ZDANIA.length]).slice(0, 4);
    return akapit(tekst(`${nr}.${a + 1}. ${zdania.join(' ')}`) + (a === 0 ? przypis : ''));
  });
  return [
    nr === 1 ? pierwszaStrona() : '',
    akapit(przed + tekst(`§ ${nr}. ${temat}`, '<w:b/><w:sz w:val="26"/>') + po, odNowejStrony),
    ...(nr === 1 ? akapity.slice(0, 1) : akapity),
    nr % 5 === 0 ? tabela(nr) : '',
  ].join('');
}

/** Bajty pliku .docx; przy tym samym kodzie zawsze takie same. */
export function umowaPrzykladowa(): Uint8Array {
  const strony = Array.from({ length: STRONY }, (_, i) => strona(i + 1)).join('');
  const sekcja =
    '<w:sectPr><w:headerReference w:type="default" r:id="rId1"/><w:footerReference w:type="default" r:id="rId2"/>' +
    '<w:pgSz w:w="11906" w:h="16838"/>' +
    '<w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>';
  const separator = (typ: string, id: number, znak: string) =>
    `<w:footnote w:type="${typ}" w:id="${id}"><w:p><w:r><w:${znak}/></w:r></w:p></w:footnote>`;
  const przypisy = Array.from(
    { length: STRONY / 4 },
    (_, i) =>
      `<w:footnote w:id="${i + 1}"><w:p><w:r><w:footnoteRef/></w:r>${tekst(` Przykładowy przypis nr ${i + 1}.`)}</w:p></w:footnote>`,
  ).join('');
  const komentarze = Array.from(
    { length: STRONY / 10 },
    (_, i) =>
      `<w:comment w:id="${i + 1}" w:author="Osoba przykładowa" w:date="${DATA}" w:initials="OP">` +
      `${akapit(tekst(`Przykładowy komentarz nr ${i + 1}.`))}</w:comment>`,
  ).join('');

  const czesci: [plik: string, typ: string, tresc: string][] = [
    ['word/document.xml', `${WML}.document.main+xml`, `<w:document ${NS}><w:body>${strony}${sekcja}</w:body></w:document>`],
    [
      'word/header1.xml',
      `${WML}.header+xml`,
      `<w:hdr ${NS}>${akapit(tekst('DOKUMENT PRZYKŁADOWY: wszystkie dane są fikcyjne'))}</w:hdr>`,
    ],
    [
      'word/footer1.xml',
      `${WML}.footer+xml`,
      `<w:ftr ${NS}>${akapit(`${tekst('Umowa przykładowa, strona ')}<w:fldSimple w:instr=" PAGE ">${tekst('1')}</w:fldSimple>`)}</w:ftr>`,
    ],
    [
      'word/footnotes.xml',
      `${WML}.footnotes+xml`,
      `<w:footnotes ${NS}>${separator('separator', -1, 'separator')}${separator('continuationSeparator', 0, 'continuationSeparator')}${przypisy}</w:footnotes>`,
    ],
    ['word/comments.xml', `${WML}.comments+xml`, `<w:comments ${NS}>${komentarze}</w:comments>`],
    [
      'docProps/core.xml',
      'application/vnd.openxmlformats-package.core-properties+xml',
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">' +
        '<dc:title>Umowa przykładowa</dc:title><dc:creator>Osoba przykładowa</dc:creator></cp:coreProperties>',
    ],
  ];
  const relacje = (lista: [id: string, typ: string, cel: string][]) =>
    `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${lista
      .map(([id, typ, cel]) => `<Relationship Id="${id}" Type="${typ}" Target="${cel}"/>`)
      .join('')}</Relationships>`;

  const pliki: Record<string, string> = {
    '[Content_Types].xml':
      `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      `${czesci.map(([plik, typ]) => `<Override PartName="/${plik}" ContentType="${typ}"/>`).join('')}</Types>`,
    '_rels/.rels': relacje([
      ['rId1', `${REL}/officeDocument`, 'word/document.xml'],
      ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'],
    ]),
    'word/_rels/document.xml.rels': relacje([
      ['rId1', `${REL}/header`, 'header1.xml'],
      ['rId2', `${REL}/footer`, 'footer1.xml'],
      ['rId3', `${REL}/footnotes`, 'footnotes.xml'],
      ['rId4', `${REL}/comments`, 'comments.xml'],
    ]),
    ...Object.fromEntries(czesci.map(([plik, , tresc]) => [plik, XML + tresc])),
  };
  const zip: Zippable = Object.fromEntries(Object.entries(pliki).map(([n, t]) => [n, strToU8(t)]));
  // Stała data: plik w repo nie zmienia się przy każdym odtworzeniu. Czas lokalny, bo tak zapisuje go ZIP.
  return zipSync(zip, { mtime: new Date(2026, 11, 1, 10, 0, 0) });
}
