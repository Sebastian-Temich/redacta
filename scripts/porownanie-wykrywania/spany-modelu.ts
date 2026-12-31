/** Zamiana wyników modelu dla słów na pozycje do ukrycia. */
import type { Kategoria, Span } from './typy.ts';

/** Etykiety modelu bez przedrostków B-/I-. */
export type Etykieta =
  | 'O' | 'PER' | 'ORG' | 'LOC' | 'LOC_PUB' | 'DATE' | 'MONEY' | 'EMAIL' | 'PHONE' | 'ID' | 'IBAN' | 'DIAGNOSIS'
  | 'HEALTH_FACILITY' | 'MEDICAL_ID' | 'WATERMARK';

export interface SlowoModelu {
  start: number;
  end: number;
  /** Prawdopodobieństwa etykiet, średnio po tokenach słowa. */
  p: Partial<Record<Etykieta, number>>;
  /** Największe prawdopodobieństwo osoby wśród tokenów słowa. */
  osobaMax: number;
  /** Pierwszy token słowa zaczyna nową pozycję (B-). */
  poczatek: boolean;
}

export interface UstawieniaModelu {
  /** Słowo jest osobą, gdy prawdopodobieństwo osoby sięga progu, nawet jeśli inna etykieta ma więcej. */
  progOsoby: number;
  /** Czy brać z modelu numery, e-maile i telefony. */
  numery: boolean;
}

// Miejsc publicznych (LOC_PUB), dat i kwot nie ukrywamy: karta W-09 (R1, Z9) i opis modelu.
const TYPY: Partial<Record<Etykieta, Kategoria>> = {
  PER: 'OSOBA', ORG: 'FIRMA', HEALTH_FACILITY: 'FIRMA', LOC: 'ADRES',
  EMAIL: 'NUMER', PHONE: 'NUMER', ID: 'NUMER', IBAN: 'NUMER', MEDICAL_ID: 'NUMER',
};

function typSlowa(s: SlowoModelu, u: UstawieniaModelu): Kategoria | undefined {
  if (s.osobaMax >= u.progOsoby) return 'OSOBA';
  const najlepsza = (Object.entries(s.p) as [Etykieta, number][]).reduce((a, b) => (b[1] > a[1] ? b : a), ['O', 0])[0];
  // Poniżej progu osoba nie wraca przez najwyższy wynik.
  const typ = najlepsza === 'PER' ? undefined : TYPY[najlepsza];
  return typ === 'NUMER' && !u.numery ? undefined : typ;
}

export function spanyModelu(slowa: SlowoModelu[], u: UstawieniaModelu): Span[] {
  const out: Span[] = [];
  let poprzedni: Kategoria | undefined;
  for (const s of slowa) {
    const typ = typSlowa(s, u);
    const ostatni = out.at(-1);
    if (typ && ostatni && typ === poprzedni && !s.poczatek) ostatni.end = s.end;
    else if (typ) out.push({ start: s.start, end: s.end, typ });
    poprzedni = typ;
  }
  return out;
}
