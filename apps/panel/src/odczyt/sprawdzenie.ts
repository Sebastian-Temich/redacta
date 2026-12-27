/** Rozpoczęcie sprawdzenia: jeden odczyt dokumentu i lista w wersji z chwili startu (W-07, W-06/R6, R7). */
import type { ListaPanelu, RegulaPunktu } from '@redacta/kontrakt';
import { BladWorda, kodBledu, type DokumentWorda } from '../word/interfejs.ts';
import { czytajPakiet, czytajZaznaczenie, liczZnaki, ocen, type Odczyt } from './dokument.ts';

export type Zakres = 'dokument' | 'zaznaczenie';
export type ListaZWersja = ListaPanelu & { wersja: string; reguly: NonNullable<ListaPanelu['reguly']> };

/** Wejście dla silnika i ekranu wyników. Tekst zostaje w pamięci panelu (W-07/R5). */
export interface Sprawdzenie {
  lista: { id: string; nazwa: string; wersja: string; stan_prawny: string };
  /** Tylko punkty, których przepisy już obowiązują. */
  punkty: RegulaPunktu[];
  zakres: Zakres;
  odczyt: Odczyt;
}

export type WynikStartu =
  | { stan: 'gotowy'; sprawdzenie: Sprawdzenie }
  | { stan: 'pusty' | 'za_dlugi' | 'za_krotkie_zaznaczenie' | 'blad'; odczyt?: Odczyt };

export const MIN_ZAZNACZENIE = 200;
/** Word, który przestał odpowiadać, nie może zawiesić panelu. */
const LIMIT_CZASU_MS = 60_000;

const DZIEN = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' });
export const dzisWWarszawie = () => DZIEN.format(new Date());

export const maWersje = (l: ListaPanelu): l is ListaZWersja => l.wersja !== null && l.reguly !== null;

/** Punkt z przyszłą datą przepisu nie wpływa na wynik; silnik nie zna daty, więc odsiewamy go tutaj. */
export const punktyNaDzien = ({ reguly, od }: ListaZWersja, dzien: string): RegulaPunktu[] =>
  reguly.punkty.filter((p) => (od[p.id] ?? '') <= dzien);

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

/** Lista jest ustalana przed odczytem, więc nowa wersja opublikowana w trakcie nic tu nie zmienia. */
export async function rozpocznij(word: DokumentWorda, lista: ListaZWersja, zakres: Zakres): Promise<WynikStartu> {
  const { id, nazwa, wersja } = lista;
  const punkty = punktyNaDzien(lista, dzisWWarszawie());
  const odczyt = await odczytaj(word, zakres);
  if (!odczyt) return { stan: 'blad' };
  if (zakres === 'zaznaczenie' && liczZnaki(odczyt) < MIN_ZAZNACZENIE) return { stan: 'za_krotkie_zaznaczenie' };
  const stan = ocen(odczyt);
  if (stan !== 'gotowy') return { stan, odczyt };
  return { stan, sprawdzenie: { lista: { id, nazwa, wersja, stan_prawny: lista.reguly.stan_prawny }, punkty, zakres, odczyt } };
}
