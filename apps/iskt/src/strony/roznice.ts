import type { PunktListy, TrescListy } from '@redacta/kontrakt';
import { data, NAZWY_WAG } from '../komunikaty.ts';

/** Pola punktu w kolejności formularza, z etykietami takimi jak w nim. */
export const POLA_PUNKTU = {
  nazwa: 'Nazwa punktu',
  pytanie: 'Pytanie kontrolne',
  przepisy: 'Przepisy',
  podstawa: 'Podstawa prawna',
  waga: 'Waga',
  frazy: 'Czego szukać w Wordzie',
  warunek: 'Kiedy punkt jest spełniony',
  wzor: 'Proponowany zapis',
  zalecenie: 'Zalecenie',
} as const;
type PolePunktu = keyof typeof POLA_PUNKTU;

export interface Roznica {
  /** Nazwa punktu albo pola listy. */
  co: string;
  pola: { etykieta: string; stare: string; nowe: string }[];
}

/** Porównanie pól, bo baza zapisuje je w innej kolejności niż formularz. */
export const rozni = (a: PunktListy | undefined, b: PunktListy | undefined) =>
  (Object.keys(POLA_PUNKTU) as PolePunktu[]).filter((p) => JSON.stringify(a?.[p]) !== JSON.stringify(b?.[p]));

function napis(pole: PolePunktu, punkt: PunktListy, przepis: (id: string) => string): string {
  const w = punkt[pole];
  if (w === undefined || w.length === 0) return 'brak';
  if (pole === 'waga') return NAZWY_WAG[punkt.waga];
  if (pole === 'przepisy') return punkt.przepisy!.map(przepis).join(', ');
  return Array.isArray(w) ? w.join(', ') : w;
}

/** Czym różnią się dwie treści listy; punkty łączy identyfikator. */
export function roznice(stara: TrescListy, nowa: TrescListy, przepis: (id: string) => string): Roznica[] {
  const wynik: Roznica[] = [];
  if (stara.nazwa !== nowa.nazwa) {
    wynik.push({ co: 'Lista', pola: [{ etykieta: 'Nazwa w Wordzie', stare: stara.nazwa, nowe: nowa.nazwa }] });
  }
  if (stara.stan_prawny !== nowa.stan_prawny) {
    wynik.push({
      co: 'Lista',
      pola: [{ etykieta: 'Stan prawny na dzień', stare: data(stara.stan_prawny), nowe: data(nowa.stan_prawny) }],
    });
  }
  for (const id of new Set([...stara.punkty, ...nowa.punkty].map((p) => p.id))) {
    const a = stara.punkty.find((p) => p.id === id);
    const b = nowa.punkty.find((p) => p.id === id);
    if (!a || !b) {
      const pola = [{ etykieta: 'Punkt', stare: a ? 'jest' : 'nie ma', nowe: b ? 'jest' : 'nie ma' }];
      wynik.push({ co: (a ?? b)!.nazwa || 'Nowy punkt', pola });
      continue;
    }
    const pola = rozni(a, b).map((p) => ({
      etykieta: POLA_PUNKTU[p], stare: napis(p, a, przepis), nowe: napis(p, b, przepis),
    }));
    if (pola.length > 0) wynik.push({ co: b.nazwa || a.nazwa, pola });
  }
  return wynik;
}

/** Numery punktów i różnice nie obejmują kolejności: formularz jej nie zmienia. */
export const zmienione = (tresc: TrescListy, poprzednia: TrescListy | undefined) =>
  new Set(
    poprzednia
      ? tresc.punkty.filter((p) => rozni(p, poprzednia.punkty.find((x) => x.id === p.id)).length > 0).map((p) => p.id)
      : [],
  );
