/** Szukanie jednej frazy w dokumencie. Wewnętrzne: index.ts eksportuje stąd tylko typ `Polozenie`. */
import { kluczFrazy, ujednolic, type Ujednolicony } from './tekst.ts';

/** Miejsce w oryginalnym tekście: `akapity[akapit].slice(start, start + dlugosc)`. */
export interface Polozenie {
  akapit: number;
  start: number;
  dlugosc: number;
}

/**
 * Wszystkie akapity w jednym tekście, bo jedno szukanie w całości jest wielokrotnie szybsze niż osobne w tysiącach
 * krótkich akapitów. `poczatki` i `konce` są nadal względem swojego akapitu.
 */
export interface Dokument extends Ujednolicony {
  /** Numer akapitu dla każdego znaku `tekst`. */
  akapity: number[];
}

/** `ujednolic` zamienia każdy taki znak na spację, więc żadna fraza nie przejdzie przez granicę akapitu. */
const GRANICA = '\n';

export function polacz(akapity: readonly string[]): Dokument {
  const dokument: Dokument = { tekst: '', poczatki: [], konce: [], slowo: [], akapity: [] };
  const teksty: string[] = [];
  for (const [nr, akapit] of akapity.entries()) {
    const { tekst, poczatki, konce, slowo } = ujednolic(akapit);
    teksty.push(tekst);
    for (let i = 0; i < tekst.length; i++) {
      dokument.poczatki.push(poczatki[i]!);
      dokument.konce.push(konce[i]!);
      dokument.slowo.push(slowo[i]!);
      dokument.akapity.push(nr);
    }
    dokument.poczatki.push(0);
    dokument.konce.push(0);
    dokument.slowo.push(false);
    dokument.akapity.push(nr);
  }
  dokument.tekst = teksty.join(GRANICA);
  return dokument;
}

/** Fraza pocięta na gwiazdkach: po każdej części oprócz ostatniej może być dowolna końcówka słowa. */
export interface Wzorzec {
  czesci: string[];
  /** Czy fraza zaczyna się i kończy znakiem słowa, więc wymaga tam granicy słowa. */
  odSlowa: boolean;
  doSlowa: boolean;
}

export function wzorzec(fraza: string): Wzorzec | undefined {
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

/** Wzorce bez powtórzeń: fraza zapisana drugi raz, np. inną wielkością liter, nie liczy się jako różna. */
export function rozneWzorce(frazy: readonly string[]): Wzorzec[] {
  const rozne = new Map(frazy.map((f) => [kluczFrazy(f), f]));
  return [...rozne.values()].map(wzorzec).filter((w) => w !== undefined);
}

/** Koniec dopasowania, które zaczyna się w `start`, albo -1. Bez nawrotów, więc czas jest liniowy. */
export function dopasuj({ tekst, slowo }: Ujednolicony, { czesci, odSlowa, doSlowa }: Wzorzec, start: number): number {
  if (odSlowa && slowo[start - 1]) return -1;
  let i = start;
  for (const [nr, czesc] of czesci.entries()) {
    if (nr > 0) while (slowo[i]) i++;
    if (!tekst.startsWith(czesc, i)) return -1;
    i += czesc.length;
  }
  return doSlowa && slowo[i] ? -1 : i;
}

export function znajdz(dokument: Dokument, szukany: Wzorzec, najwyzej = Infinity): Polozenie[] {
  const wynik: Polozenie[] = [];
  const [pierwsza = ''] = szukany.czesci;
  let i = dokument.tekst.indexOf(pierwsza);
  while (i >= 0 && wynik.length < najwyzej) {
    const koniec = dopasuj(dokument, szukany, i);
    if (koniec > i) {
      const start = dokument.poczatki[i]!;
      wynik.push({ akapit: dokument.akapity[i]!, start, dlugosc: dokument.konce[koniec - 1]! - start });
    }
    i = dokument.tekst.indexOf(pierwsza, koniec > i ? koniec : i + 1);
  }
  return wynik;
}

/** Ile z tych wzorców występuje w dokumencie choć raz. */
export const ileWystepuje = (dokument: Dokument, wzorce: readonly Wzorzec[]) =>
  wzorce.filter((w) => znajdz(dokument, w, 1).length > 0).length;
