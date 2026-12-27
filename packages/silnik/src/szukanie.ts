import { ujednolic, type Ujednolicony } from './tekst.ts';

/** Część punktu listy potrzebna do szukania; kształt zgodny z RegulaPunktu z packages/kontrakt. */
export interface Punkt {
  id: string;
  waga: 'krytyczny' | 'istotny' | 'zalecany';
  frazy: readonly string[];
}

/** Miejsce w oryginalnym tekście: `akapity[akapit].slice(start, start + dlugosc)`. */
export interface Polozenie {
  akapit: number;
  start: number;
  dlugosc: number;
}

export interface WynikPunktu {
  id: string;
  waga: Punkt['waga'];
  /** `jest`: „Zapis jest, sprawdź treść”. `brak`: „Brakuje zapisu”. */
  stan: 'jest' | 'brak';
  /** W kolejności dokumentu. Tylko do pamięci panelu, nie na serwer (ADR-006). */
  polozenia: Polozenie[];
}

/** Fraza pocięta na gwiazdkach: po każdej części oprócz ostatniej może być dowolna końcówka słowa. */
interface Wzorzec {
  czesci: string[];
  /** Czy fraza zaczyna się i kończy znakiem słowa, więc wymaga tam granicy słowa. */
  odSlowa: boolean;
  doSlowa: boolean;
}

function wzorzec(fraza: string): Wzorzec | undefined {
  const { tekst, slowo } = ujednolic(fraza.trim());
  if (!tekst) return undefined;
  const czesci: string[] = [];
  let od = 0;
  for (let i = 1; i < tekst.length; i++) {
    // Gwiazdka w innym miejscu niż koniec słowa jest zwykłym znakiem.
    if (tekst[i] !== '*' || !slowo[i - 1] || slowo[i + 1]) continue;
    czesci.push(tekst.slice(od, i));
    od = i + 1;
  }
  czesci.push(tekst.slice(od));
  return { czesci, odSlowa: slowo[0] === true, doSlowa: slowo[tekst.length - 1] === true };
}

/** Koniec dopasowania, które zaczyna się w `start`, albo -1. Bez nawrotów, więc czas jest liniowy. */
function dopasuj({ tekst, slowo }: Ujednolicony, { czesci, doSlowa }: Wzorzec, start: number): number {
  let i = start;
  for (const [nr, czesc] of czesci.entries()) {
    if (nr > 0) while (slowo[i]) i++;
    if (!tekst.startsWith(czesc, i)) return -1;
    i += czesc.length;
  }
  return doSlowa && slowo[i] ? -1 : i;
}

function znajdz(akapit: Ujednolicony, nr: number, szukany: Wzorzec): Polozenie[] {
  const wynik: Polozenie[] = [];
  const [pierwsza = ''] = szukany.czesci;
  let i = akapit.tekst.indexOf(pierwsza);
  while (i >= 0) {
    const koniec = szukany.odSlowa && akapit.slowo[i - 1] ? -1 : dopasuj(akapit, szukany, i);
    if (koniec > i) {
      const start = akapit.poczatki[i]!;
      wynik.push({ akapit: nr, start, dlugosc: akapit.konce[koniec - 1]! - start });
    }
    i = akapit.tekst.indexOf(pierwsza, koniec > i ? koniec : i + 1);
  }
  return wynik;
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
export function sprawdzDokument(akapity: readonly string[], punkty: readonly Punkt[]): WynikPunktu[] {
  const ujednolicone = akapity.map(ujednolic);
  return punkty.map(({ id, waga, frazy }) => {
    const wzorce = frazy.map(wzorzec).filter((w) => w !== undefined);
    const polozenia = uporzadkuj(ujednolicone.flatMap((a, nr) => wzorce.flatMap((w) => znajdz(a, nr, w))));
    return { id, waga, stan: polozenia.length > 0 ? 'jest' : 'brak', polozenia };
  });
}
