/** Wariant A: reguły Let It Be 0.8.0 z propagacją nazwisk i nazw firm. */
import { detect } from './let-it-be/src/detect.mjs';
import { propagujNazwiska } from './let-it-be/src/propaguj.mjs';
import { doNfc } from './nfc.ts';
import type { Kategoria, Span } from './typy.ts';

const TYPY: Record<string, Kategoria> = {
  OSOBA: 'OSOBA', FIRMA: 'FIRMA', ADRES: 'ADRES', PESEL: 'NUMER', NIP: 'NUMER', REGON: 'NUMER', KRS: 'NUMER',
  IBAN: 'NUMER', DOWOD_OSOBISTY: 'NUMER', EMAIL: 'NUMER', PHONE: 'NUMER',
};

export function wykryjRegulami(oryginal: string): Span[] {
  const { tekst, naOryginal } = doNfc(oryginal);
  const encje = detect(tekst).entities as { start: number; end: number; type: string; isPii: boolean }[];
  return encje.filter((e) => e.isPii).map((e) => naOryginal({ start: e.start, end: e.end, typ: TYPY[e.type]! }));
}

/** Dalsze wystąpienia nazwisk z podanych osób (także tych, które znalazł tylko model). Tekst i pozycje w NFC. */
export function dopiszNazwiska(tekst: string, spany: Span[]): Span[] {
  const encje = spany.map((s) => ({ start: s.start, end: s.end, type: s.typ, raw: tekst.slice(s.start, s.end) }));
  const nowe = propagujNazwiska(tekst, encje) as { start: number; end: number }[];
  return [...spany, ...nowe.map((n) => ({ start: n.start, end: n.end, typ: 'OSOBA' as const }))].sort((a, b) => a.start - b.start);
}
