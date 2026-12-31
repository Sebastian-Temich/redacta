/** Reguły i model pracują na tekście po NFC; pozycje trzeba oddać na tekście z dokumentu. */
import type { Zakres } from './typy.ts';

export function doNfc(oryginal: string): { tekst: string; naOryginal: <T extends Zakres>(z: T) => T } {
  const tekst = oryginal.normalize('NFC');
  if (tekst === oryginal) return { tekst, naOryginal: (z) => z };
  // Znak podstawowy z następującymi po nim znakami łączącymi składa się niezależnie od sąsiadów.
  const poczatek: number[] = [];
  const koniec: number[] = [];
  let zlozony = '';
  for (const m of oryginal.matchAll(/\P{M}\p{M}*|\p{M}+/gsu)) {
    const s = m[0].normalize('NFC');
    for (let i = 0; i < s.length; i++) {
      poczatek.push(m.index);
      koniec.push(m.index + m[0].length);
    }
    zlozony += s;
  }
  if (zlozony !== tekst) throw new Error('Nie umiem przeliczyć pozycji po NFC dla tego tekstu');
  return { tekst, naOryginal: (z) => ({ ...z, start: poczatek[z.start]!, end: koniec[z.end - 1]! }) };
}
