import pdfMake, { type TrescPdf } from 'pdfmake/build/pdfmake.js';
import czcionki from 'pdfmake/build/vfs_fonts.js';
import logo from './logo.svg?raw';
import type { Blok, Raport } from './raport.ts';
import { TEKSTY_RAPORTU } from './teksty.ts';

const ZIELEN = '#163B1D';
const STYLE = {
  tytul: { fontSize: 20, bold: true, color: ZIELEN, margin: [0, 0, 0, 8] },
  czesc: { fontSize: 17, bold: true, color: ZIELEN, margin: [0, 22, 0, 6] },
  sekcja: { fontSize: 14, bold: true, color: ZIELEN, margin: [0, 14, 0, 4] },
  punkt: { fontSize: 11, bold: true, margin: [0, 10, 0, 2] },
  tekst: { margin: [0, 0, 0, 3] },
  cytat: { margin: [12, 0, 0, 5], color: '#3C4A49' },
};

const akapit = ({ styl, czesci }: Blok): TrescPdf => ({
  style: styl,
  text: czesci.map(({ tekst, gruby, zapis }) => ({
    text: tekst,
    ...(gruby || zapis ? { bold: true } : {}),
    ...(zapis ? { background: '#F9F2EB' } : {}),
  })),
});

/** Bloki, które mają zostać razem na stronie, idą w jednej niepodzielnej grupie. */
function strony(bloki: readonly Blok[]): TrescPdf[] {
  const tresc: TrescPdf[] = [];
  let grupa: TrescPdf[] = [];
  for (const blok of bloki) {
    grupa.push(akapit(blok));
    // Cytat może być dłuższy niż strona, więc nigdy nie jest niepodzielny.
    if (blok.zNastepnym) continue;
    if (blok.styl === 'cytat') tresc.push(...grupa);
    else tresc.push({ stack: grupa, unbreakable: grupa.length > 1 });
    grupa = [];
  }
  return tresc;
}

/** Moduł jest ładowany dopiero przy tworzeniu raportu, bo pdfmake z czcionkami ma prawie 2 MB. */
export function utworzPdf({ bloki, stopka }: Raport): Promise<Blob> {
  pdfMake.addVirtualFileSystem(czcionki);
  return pdfMake
    .createPdf({
      pageSize: 'A4',
      pageMargins: [48, 48, 48, 60],
      language: 'pl-PL',
      info: { title: `Redacta: ${TEKSTY_RAPORTU.tytul}` },
      defaultStyle: { fontSize: 10, lineHeight: 1.2 },
      styles: STYLE,
      content: [{ svg: logo, width: 125, margin: [0, 0, 0, 18] }, ...strony(bloki)],
      footer: (strona, stron) => ({
        margin: [48, 16, 48, 0],
        fontSize: 8,
        color: '#3C4A49',
        text: `${stopka} Strona ${strona} z ${stron}.`,
      }),
    })
    .getBlob();
}
