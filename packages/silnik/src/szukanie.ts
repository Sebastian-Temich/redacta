import { polacz, rozneWzorce, znajdz, type Dokument, type Polozenie } from './wzorce.ts';

export type { Polozenie } from './wzorce.ts';

/** Część punktu listy potrzebna do szukania; kształt zgodny z RegulaPunktu z packages/kontrakt. */
export interface Punkt {
  id: string;
  waga: 'krytyczny' | 'istotny' | 'zalecany';
  frazy: readonly string[];
}

export interface WynikPunktu {
  id: string;
  waga: Punkt['waga'];
  /** `jest`: „Zapis jest, sprawdź treść”. `brak`: „Brakuje zapisu”. */
  stan: 'jest' | 'brak';
  /** W kolejności dokumentu. Tylko do pamięci panelu, nie na serwer (ADR-006). */
  polozenia: Polozenie[];
}

/** Kolejność dokumentu, bez miejsc zawartych w innym znalezionym miejscu. */
function uporzadkuj(polozenia: Polozenie[]): Polozenie[] {
  polozenia.sort((a, b) => a.akapit - b.akapit || a.start - b.start || b.dlugosc - a.dlugosc);
  const wynik: Polozenie[] = [];
  for (const p of polozenia) {
    const ostatnie = wynik.at(-1);
    const zawarte = ostatnie?.akapit === p.akapit && p.start + p.dlugosc <= ostatnie.start + ostatnie.dlugosc;
    if (!zawarte) wynik.push(p);
  }
  return wynik;
}

/** Dzieli zwykły tekst, np. umowy testowej, na akapity. Tekst z Worda jest już podzielony. */
export function akapityZTekstu(tekst: string): string[] {
  return tekst.split(/\r\n|[\n\r\u2029]/);
}

/**
 * Sprawdza, które punkty listy mają zapis w dokumencie (W-08/R7, R8). Każdy element `akapity` to jeden akapit,
 * także gdy zawiera łamanie wiersza. Fraza nie staje się wyrażeniem regularnym, więc nie zawiesi panelu.
 */
export const sprawdzDokument = (akapity: readonly string[], punkty: readonly Punkt[]): WynikPunktu[] =>
  szukajPunktow(polacz(akapity), punkty);

/** Jak `sprawdzDokument`, dla tekstu już połączonego. Wewnętrzne: index.ts tego nie eksportuje. */
export function szukajPunktow(dokument: Dokument, punkty: readonly Punkt[]): WynikPunktu[] {
  return punkty.map(({ id, waga, frazy }) => {
    const polozenia = uporzadkuj(rozneWzorce(frazy).flatMap((w) => znajdz(dokument, w)));
    return { id, waga, stan: polozenia.length > 0 ? 'jest' : 'brak', polozenia };
  });
}
