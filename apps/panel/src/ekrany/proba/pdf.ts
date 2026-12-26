import pdfMake from 'pdfmake/build/pdfmake.js';
import czcionki from 'pdfmake/build/vfs_fonts.js';

export const POLSKIE_ZNAKI = 'ąćęłńóśźż ĄĆĘŁŃÓŚŹŻ';

/** Próbny PDF. Moduł jest ładowany dopiero przy próbie, bo czcionki mają kilka megabajtów. */
export function utworzPdf(kompresja = true): Promise<Blob> {
  pdfMake.addVirtualFileSystem(czcionki);
  return pdfMake
    .createPdf({
      compress: kompresja,
      info: { title: 'Redacta: próba PDF (plik przykładowy)' },
      content: [
        { text: 'Redacta: próba PDF', fontSize: 18 },
        { text: `Polskie znaki: ${POLSKIE_ZNAKI}` },
        { text: 'Zażółć gęślą jaźń. Plik przykładowy, bez danych z dokumentu.' },
      ],
    })
    .getBlob();
}
