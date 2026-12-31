/** Trzy warianty wykrywania na jednym tekście. */
import { odrzucOczywisteBledy, polacz } from './laczenie.ts';
import { doNfc } from './nfc.ts';
import { dopiszNazwiska, wykryjRegulami } from './reguly.ts';
import { spanyModelu, type SlowoModelu, type UstawieniaModelu } from './spany-modelu.ts';
import type { Span } from './typy.ts';

export interface UstawieniaLaczenia extends UstawieniaModelu {
  /** Czy nazwiska znalezione przez model też szukać w dalszych wystąpieniach i odmianie. */
  propagacja: boolean;
  /** Czy odrzucać z modelu pozycje błędne z samego kształtu (laczenie.ts). */
  filtr: boolean;
}

export const wariantA = wykryjRegulami;

/** `slowa` policzono na tekście po NFC. */
export function wariantB(oryginal: string, slowa: SlowoModelu[], u: UstawieniaModelu): Span[] {
  const { naOryginal } = doNfc(oryginal);
  return spanyModelu(slowa, u).map(naOryginal);
}

export function wariantC(oryginal: string, slowa: SlowoModelu[], u: UstawieniaLaczenia): Span[] {
  const { tekst, naOryginal } = doNfc(oryginal);
  const zModelu = spanyModelu(slowa, u);
  const razem = polacz(wykryjRegulami(tekst), u.filtr ? odrzucOczywisteBledy(tekst, zModelu) : zModelu);
  return (u.propagacja ? dopiszNazwiska(tekst, razem) : razem).map(naOryginal);
}
