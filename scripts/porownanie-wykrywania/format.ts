/** Teksty z oznaczeniami {{TYP|tekst}}: zestawy Let It Be (fragment na linię) i umowy (dokument na plik). */
import type { Dokument, Zloty } from './typy.ts';

const KATEGORIA: Record<string, Zloty['kategoria']> = {
  OSOBA: 'OSOBA',
  FIRMA: 'FIRMA',
  ADRES: 'ADRES',
  PESEL: 'NUMER',
  NIP: 'NUMER',
  REGON: 'NUMER',
  KRS: 'NUMER',
  DOWOD: 'NUMER',
  IBAN: 'NUMER',
  EMAIL: 'NUMER',
  TELEFON: 'NUMER',
  PHONE: 'NUMER',
  DATA_UR: 'POZA',
  NIE: 'NIE',
};

export function rozbierz(zrodlo: string): Dokument {
  let tekst = '';
  let kursor = 0;
  const zlote: Zloty[] = [];
  for (const m of zrodlo.matchAll(/\{\{([A-Z_]+)\|([^{}]*)\}\}/g)) {
    const typ = m[1]!;
    const kategoria = KATEGORIA[typ.replace(/_ZLY$/, '')];
    if (!kategoria) throw new Error(`Nieznany typ oznaczenia: ${typ}`);
    tekst += zrodlo.slice(kursor, m.index);
    const start = tekst.length;
    tekst += m[2]!;
    zlote.push({ start, end: tekst.length, typ, kategoria });
    kursor = m.index + m[0].length;
  }
  tekst += zrodlo.slice(kursor);
  // Literówka w oznaczeniu po cichu zmieniłaby mianownik.
  if (/\{\{|\}\}/.test(tekst)) throw new Error('Niepoprawne oznaczenie: w tekście zostały klamry {{ albo }}');
  return { tekst, zlote };
}

const linie = (zrodlo: string) => zrodlo.replace(/^\uFEFF/, '').split(/\r?\n/);

export const wczytajZestaw = (zrodlo: string): Dokument[] =>
  linie(zrodlo).filter((l) => l.trim() && !l.startsWith('#')).map(rozbierz);

/** Komentarzem jest tylko pierwsza linia: „#” dalej w umowie to jej treść. */
export function wczytajDokument(zrodlo: string): Dokument {
  const l = linie(zrodlo);
  return rozbierz((l[0]?.startsWith('#') ? l.slice(1) : l).join('\n'));
}
