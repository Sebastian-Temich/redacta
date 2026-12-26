import { BladWorda } from '../../word/interfejs.ts';

/** Wyniki, znacznik sesji i klucz etykiet (tylko dane fikcyjne) w pamięci przeglądarki Worda. */
export interface Pamiec {
  czytaj<T>(klucz: string): T | undefined;
  zapisz(klucz: string, wartosc: unknown): void;
}

export function utworzPamiec(partycja: string, magazyn: () => Pick<Storage, 'getItem' | 'setItem'>): Pamiec {
  const pelny = (klucz: string) => `${partycja}redacta-proba-${klucz}`;
  const niedostepna = () => new BladWorda('pamiec_niedostepna', 'Word nie pozwala panelowi zapisywać danych.');
  return {
    czytaj<T>(klucz: string) {
      let zapis: string | null;
      try {
        zapis = magazyn().getItem(pelny(klucz));
      } catch {
        throw niedostepna();
      }
      if (zapis === null) return undefined;
      try {
        return JSON.parse(zapis) as T;
      } catch {
        return undefined;
      }
    },
    zapisz(klucz, wartosc) {
      try {
        magazyn().setItem(pelny(klucz), JSON.stringify(wartosc));
      } catch {
        throw niedostepna();
      }
    },
  };
}
