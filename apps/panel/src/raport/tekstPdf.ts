/** Tekst z PDF do testów, także e2e. Czyta go pdf.js, czyli inna biblioteka niż ta, która tworzy raport. */
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

/** Tekst każdej strony, z pojedynczymi odstępami. */
export async function tekstStron(pdf: Uint8Array): Promise<string[]> {
  const zadanie = getDocument({ data: Uint8Array.from(pdf), verbosity: 0 });
  try {
    const dokument = await zadanie.promise;
    const strony: string[] = [];
    for (let i = 1; i <= dokument.numPages; i++) {
      const { items } = await (await dokument.getPage(i)).getTextContent({ disableNormalization: true });
      const tekst = items.map((e) => ('str' in e ? e.str + (e.hasEOL ? ' ' : '') : '')).join('');
      strony.push(tekst.replace(/\s+/g, ' ').trim());
    }
    return strony;
  } finally {
    await zadanie.destroy();
  }
}
