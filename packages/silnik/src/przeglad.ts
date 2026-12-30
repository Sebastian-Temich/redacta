/** Przegląd ogólny: sygnały i to, które punkty dotyczą dokumentu (W-18, W-19, ADR-011). */
import { szukajPunktow, type Punkt, type WynikPunktu } from './szukanie.ts';
import { ileWystepuje, polacz, rozneWzorce, type Dokument } from './wzorce.ts';

/** Kiedy pokazywać punkt. `zawsze` jest spełniony bez fraz, więc lista go nie zapisuje. */
export type NazwaSygnalu = 'zawsze' | 'dane' | 'przetwarzanie' | 'ai';

export interface FrazySygnalu {
  /** Ile różnych fraz włącza sygnał. */
  minimum: number;
  frazy: readonly string[];
}
export type FrazySygnalow = Readonly<Record<Exclude<NazwaSygnalu, 'zawsze'>, FrazySygnalu>>;

export interface PunktOgolny extends Punkt {
  /** `informacja`: uwaga, gdy jej nie ma. `sygnal`: „Zwróć uwagę”, gdy coś znaleźliśmy. */
  rodzaj: 'informacja' | 'sygnal';
  sygnal: NazwaSygnalu;
}

export interface WynikPunktuOgolnego extends WynikPunktu {
  rodzaj: PunktOgolny['rodzaj'];
}

export interface WynikPrzegladu {
  sygnaly: NazwaSygnalu[];
  /** Punkty, których sygnał jest spełniony i których nie zastępuje lista szczegółowa. */
  dotyczace: WynikPunktuOgolnego[];
  /** Na ekran i do raportu. */
  pokazane: WynikPunktuOgolnego[];
  /** Do zapisu sprawdzenia. Gdy jest pusty, nie ma czego wysyłać (ADR-012). */
  doZapisu: WynikPunktuOgolnego[];
}

/** Spełnione sygnały, zawsze z `zawsze` na początku. Liczą się różne frazy, a nie ich wystąpienia. */
export const spelnioneSygnaly = (akapity: readonly string[], sygnaly: FrazySygnalow): NazwaSygnalu[] =>
  sygnalyDokumentu(polacz(akapity), sygnaly);

function sygnalyDokumentu(dokument: Dokument,sygnaly: FrazySygnalow): NazwaSygnalu[] {
  const spelnione = (['dane', 'przetwarzanie', 'ai'] as const).filter(
    (nazwa) => ileWystepuje(dokument, rozneWzorce(sygnaly[nazwa].frazy)) >= sygnaly[nazwa].minimum,
  );
  return ['zawsze', ...spelnione];
}

/** Czy punkt, który dotyczy dokumentu, widać na ekranie. */
export const czyPokazany = ({ rodzaj, stan }: Pick<WynikPunktuOgolnego, 'rodzaj' | 'stan'>) =>
  rodzaj === 'informacja' ? stan === 'brak' : stan === 'jest';

/** `zastapione`: identyfikatory z pola `zastepuje` wybranej listy szczegółowej; nieznany nie ma skutku. */
export function sprawdzOgolnie(
  akapity: readonly string[],
  lista: { sygnaly: FrazySygnalow; punkty: readonly PunktOgolny[] },
  zastapione: readonly string[] = [],
): WynikPrzegladu {
  const dokument = polacz(akapity);
  const sygnaly = sygnalyDokumentu(dokument, lista.sygnaly);
  const punkty = lista.punkty.filter((p) => sygnaly.includes(p.sygnal) && !zastapione.includes(p.id));
  const dotyczace = szukajPunktow(dokument, punkty).map((w, i) => ({ ...w, rodzaj: punkty[i]!.rodzaj }));
  return {
    sygnaly,
    dotyczace,
    pokazane: dotyczace.filter(czyPokazany),
    doZapisu: dotyczace.filter((w) => w.rodzaj === 'informacja' || w.stan === 'jest'),
  };
}
