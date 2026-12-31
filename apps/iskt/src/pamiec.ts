/**
 * Ostatnie odpowiedzi API według adresu. Żyją tylko w tej karcie i do przeładowania strony, nigdy w pamięci
 * przeglądarki. Czyści je `zadanie`: po każdym zapisie, przy końcu sesji i po odmowie z powodu ról.
 */
const dane = new Map<string, unknown>();
const wToku = new Map<string, Promise<unknown>>();

export const zapamietane = <T>(sciezka: string) => dane.get(sciezka) as T | undefined;

/** Odczyt z zapamiętaniem. Kilka miejsc, które naraz potrzebują tego samego adresu, dostaje jedną odpowiedź. */
export function pobierz<T>(sciezka: string, zapytaj: () => Promise<T>): Promise<T> {
  const trwa = wToku.get(sciezka);
  if (trwa) return trwa as Promise<T>;
  // Po `zapomnijDane` to zapytanie nie jest już w toku: jego odpowiedź jest sprzed zapisu albo z cudzej sesji.
  const aktualne = () => wToku.get(sciezka) === obietnica;
  const obietnica: Promise<T> = zapytaj()
    .then((wynik) => {
      if (aktualne()) dane.set(sciezka, wynik);
      return wynik;
    })
    .finally(() => {
      if (aktualne()) wToku.delete(sciezka);
    });
  wToku.set(sciezka, obietnica);
  return obietnica;
}

export function zapomnijDane() {
  dane.clear();
  wToku.clear();
}
