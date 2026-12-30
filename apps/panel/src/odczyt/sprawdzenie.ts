/** Rozpoczęcie sprawdzenia: jeden odczyt dokumentu i listy w wersjach z chwili startu (W-07, W-18, W-06/R6, R7). */
import type {
  ListaPaneluWersji2, RegulaPunktu, RegulaPunktuOgolnego, RegulyListyWersji2, RegulyOgolnej, RegulySzczegolowej,
  SygnalyListy,
} from '@redacta/kontrakt';
import { BladWorda, kodBledu, type DokumentWorda } from '../word/interfejs.ts';
import { czytajPakiet, czytajZaznaczenie, liczZnaki, ocen, type Odczyt } from './dokument.ts';

export type Zakres = 'dokument' | 'zaznaczenie';
type ZWersja<Reguly extends RegulyListyWersji2> = ListaPaneluWersji2 & { wersja: string; reguly: Reguly };
export type ListaSzczegolowa = ZWersja<RegulySzczegolowej>;
export type ListaOgolna = ZWersja<RegulyOgolnej>;

/** Wejście dla silnika i ekranu wyników. Tekst zostaje w pamięci panelu (W-07/R5). */
interface Wejscie {
  lista: { id: string; nazwa: string; wersja: string; stan_prawny: string };
  zakres: Zakres;
  odczyt: Odczyt;
}
export interface SprawdzenieListy extends Wejscie {
  /** Tylko punkty, których przepisy już obowiązują. */
  punkty: RegulaPunktu[];
  sygnaly?: undefined;
}
export interface Przeglad extends Wejscie {
  punkty: RegulaPunktuOgolnego[];
  sygnaly: SygnalyListy;
  /** Punkty, które w tym sprawdzeniu dokładniej sprawdza lista szczegółowa (W-18/R6). */
  zastapione: readonly string[];
}
/** Jedna część wyniku: lista szczegółowa albo przegląd ogólny. */
export type Sprawdzenie = SprawdzenieListy | Przeglad;

/** Co sprawdzić: przegląd, lista albo oba. */
export interface Wybrane {
  szczegolowa?: ListaSzczegolowa | undefined;
  ogolna?: ListaOgolna | undefined;
}

export type WynikStartu =
  /** Lista szczegółowa jest pierwsza (W-18 Z4). */
  | { stan: 'gotowy'; sprawdzenia: Sprawdzenie[] }
  | { stan: 'pusty' | 'za_dlugi' | 'za_krotkie_zaznaczenie' | 'blad'; odczyt?: Odczyt };

export const MIN_ZAZNACZENIE = 200;
/** Word, który przestał odpowiadać, nie może zawiesić panelu. */
const LIMIT_CZASU_MS = 60_000;

const DZIEN = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' });
export const dzisWWarszawie = () => DZIEN.format(new Date());

export const czySzczegolowa = (l: ListaPaneluWersji2): l is ListaSzczegolowa =>
  l.wersja !== null && l.reguly?.rodzaj === 'szczegolowa';
export const czyOgolna = (l: ListaPaneluWersji2): l is ListaOgolna => l.wersja !== null && l.reguly?.rodzaj === 'ogolna';

/** Punkt z przyszłą datą przepisu nie wpływa na wynik; silnik nie zna daty, więc odsiewamy go tutaj. */
export const punktyNaDzien = <P extends RegulaPunktu>(
  { reguly, od }: { reguly: { punkty: P[] }; od: ListaPaneluWersji2['od'] }, dzien: string,
): P[] => reguly.punkty.filter((p) => (od[p.id] ?? '') <= dzien);

async function zLimitem<T>(praca: Promise<T>): Promise<T> {
  let budzik: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, blad) => {
    budzik = setTimeout(() => blad(new BladWorda('limit_czasu', 'Word nie oddał dokumentu na czas.')), LIMIT_CZASU_MS);
  });
  try {
    return await Promise.race([praca, limit]);
  } finally {
    clearTimeout(budzik);
  }
}

/** Czyta dokument albo zaznaczenie. Błąd zapisuje lokalnie w konsoli: sam kod, bez treści; nic nie idzie na serwer. */
export async function odczytaj(word: DokumentWorda, zakres: Zakres = 'dokument'): Promise<Odczyt | undefined> {
  try {
    return zakres === 'dokument'
      ? czytajPakiet(await zLimitem(word.pobierzPakiet()))
      : czytajZaznaczenie(await zLimitem(word.czytajZaznaczenie()));
  } catch (blad) {
    console.error(JSON.stringify({ zdarzenie: 'odczyt.blad', kod: kodBledu(blad) }));
    return undefined;
  }
}

const opis = ({ id, nazwa, wersja, reguly }: ListaSzczegolowa | ListaOgolna) => ({
  id, nazwa, wersja, stan_prawny: reguly.stan_prawny,
});

/** Listy są ustalane przed odczytem, więc nowa wersja opublikowana w trakcie nic tu nie zmienia. */
export async function rozpocznij(
  word: DokumentWorda, { szczegolowa, ogolna }: Wybrane, zakres: Zakres,
): Promise<WynikStartu> {
  const dzien = dzisWWarszawie();
  const odczyt = await odczytaj(word, zakres);
  if (!odczyt) return { stan: 'blad' };
  if (zakres === 'zaznaczenie' && liczZnaki(odczyt) < MIN_ZAZNACZENIE) return { stan: 'za_krotkie_zaznaczenie' };
  const stan = ocen(odczyt);
  if (stan !== 'gotowy') return { stan, odczyt };
  const sprawdzenia: Sprawdzenie[] = [];
  if (szczegolowa) {
    sprawdzenia.push({ lista: opis(szczegolowa), punkty: punktyNaDzien(szczegolowa, dzien), zakres, odczyt });
  }
  if (ogolna) {
    sprawdzenia.push({
      lista: opis(ogolna), punkty: punktyNaDzien(ogolna, dzien), zakres, odczyt, sygnaly: ogolna.reguly.sygnaly,
      zastapione: szczegolowa?.reguly.zastepuje ?? [],
    });
  }
  return { stan, sprawdzenia };
}
