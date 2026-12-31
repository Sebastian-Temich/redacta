/** Podział tekstu dłuższego niż okno modelu. Jednostką jest całe słowo, żeby nazwisko się nie rozpadło. */
export interface Okno {
  od: number;
  do: number;
}

/** `tokeny[i]` to liczba tokenów słowa i. Zakładka to najwyżej `zakladka` tokenów wspólnych z poprzednim oknem. */
export function podzielNaOkna(tokeny: number[], limit: number, zakladka: number): Okno[] {
  const okna: Okno[] = [];
  let od = 0;
  while (od < tokeny.length) {
    let koniec = od;
    let suma = 0;
    while (koniec < tokeny.length && (koniec === od || suma + tokeny[koniec]! <= limit)) suma += tokeny[koniec++]!;
    okna.push({ od, do: koniec });
    if (koniec === tokeny.length) break;
    // Cofnięcie o zakładkę, ale tak, żeby następne okno objęło choć jedno nowe słowo.
    let nastepny = koniec;
    let wspolne = 0;
    while (nastepny - 1 > od && wspolne + tokeny[nastepny - 1]! <= zakladka) wspolne += tokeny[--nastepny]!;
    while (nastepny < koniec && wspolne + tokeny[koniec]! > limit) wspolne -= tokeny[nastepny++]!;
    od = nastepny;
  }
  return okna;
}

/** Dla każdego słowa numer okna, w którym ma ono najwięcej kontekstu po gorszej stronie. */
export function najlepszeOkna(okna: Okno[], liczbaSlow: number): number[] {
  const wynik = Array<number>(liczbaSlow).fill(0);
  const zapas = Array<number>(liczbaSlow).fill(-1);
  okna.forEach((o, nr) => {
    for (let i = o.od; i < o.do; i++) {
      // Początek i koniec całego tekstu to nie jest ucięty kontekst.
      const lewy = o.od === 0 ? Infinity : i - o.od;
      const prawy = o.do === liczbaSlow ? Infinity : o.do - 1 - i;
      const z = Math.min(lewy, prawy);
      if (z > zapas[i]!) {
        zapas[i] = z;
        wynik[i] = nr;
      }
    }
  });
  return wynik;
}
