import { SYGNALY_Z_FRAZAMI, type PunktListy, type TrescListy } from '@redacta/kontrakt';
import { data, NAZWY_RODZAJOW, NAZWY_SYGNALOW, NAZWY_WAG, ROZPOZNANIE, SYGNALY_LISTY } from '../komunikaty.ts';

/** Pola punktu w kolejności formularza, z etykietami takimi jak w nim. */
export const POLA_PUNKTU = {
  nazwa: 'Nazwa punktu',
  rodzaj: 'Rodzaj punktu',
  sygnal: 'Kiedy pokazywać',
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

/** Nazwy tego, co treść listy wskazuje identyfikatorem. */
export interface Nazwy {
  przepis: (id: string) => string;
  punktOgolny: (id: string) => string;
}

/** Porównanie pól, bo baza zapisuje je w innej kolejności niż formularz. */
export const rozni = (a: PunktListy | undefined, b: PunktListy | undefined) =>
  (Object.keys(POLA_PUNKTU) as PolePunktu[]).filter((p) => JSON.stringify(a?.[p]) !== JSON.stringify(b?.[p]));

function napis(pole: PolePunktu, punkt: PunktListy, nazwy: Nazwy): string {
  const w = punkt[pole];
  if (w === undefined || w.length === 0) return 'brak';
  if (pole === 'waga') return NAZWY_WAG[punkt.waga];
  if (pole === 'rodzaj') return NAZWY_RODZAJOW[punkt.rodzaj!];
  if (pole === 'sygnal') return NAZWY_SYGNALOW[punkt.sygnal!];
  if (pole === 'przepisy') return punkt.przepisy!.map(nazwy.przepis).join(', ');
  return Array.isArray(w) ? w.join(', ') : w;
}

interface PoleListy {
  etykieta: string;
  /** Do porównania; puste pole i brak pola to to samo. */
  wartosc: string | number | string[] | undefined;
  napis: string;
}
const lista = (etykieta: string, w: string[] | undefined, nazwa = (x: string) => x): PoleListy => ({
  etykieta, wartosc: w?.length ? w : undefined, napis: w?.length ? w.map(nazwa).join(', ') : 'brak',
});

/** Sygnały przeglądu ogólnego (W-19). */
export const polaSygnalow = ({ sygnaly }: TrescListy): PoleListy[] =>
  SYGNALY_Z_FRAZAMI.flatMap((s) => {
    const sygnal = sygnaly?.[s];
    return [
      lista(`${NAZWY_SYGNALOW[s]}, frazy`, sygnal?.frazy),
      {
        etykieta: `${NAZWY_SYGNALOW[s]}, ${SYGNALY_LISTY.minimum.toLowerCase()}`,
        wartosc: sygnal?.minimum, napis: String(sygnal?.minimum ?? 'brak'),
      },
    ];
  });

/** Rozpoznanie i zastąpione punkty listy szczegółowej (W-19). */
export const polaRozpoznania = ({ rozpoznanie, zastepuje }: TrescListy, nazwy: Nazwy): PoleListy[] => [
  lista(ROZPOZNANIE.frazyTytulu, rozpoznanie?.tytul),
  lista(ROZPOZNANIE.frazyTresci, rozpoznanie?.tresc),
  lista(ROZPOZNANIE.zastapione, zastepuje, nazwy.punktOgolny),
];

const polaListy = (t: TrescListy, nazwy: Nazwy): PoleListy[] => [
  { etykieta: 'Nazwa w Wordzie', wartosc: t.nazwa, napis: t.nazwa },
  { etykieta: 'Stan prawny na dzień', wartosc: t.stan_prawny, napis: data(t.stan_prawny) },
  ...polaSygnalow(t),
  ...polaRozpoznania(t, nazwy),
];

/** Czym różnią się dwie treści listy; punkty łączy identyfikator. */
export function roznice(stara: TrescListy, nowa: TrescListy, nazwy: Nazwy): Roznica[] {
  const wynik: Roznica[] = [];
  const nowePola = polaListy(nowa, nazwy);
  const listy = polaListy(stara, nazwy).flatMap((a, i) => {
    const b = nowePola[i]!;
    return JSON.stringify(a.wartosc) === JSON.stringify(b.wartosc) ? [] : [{ etykieta: a.etykieta, stare: a.napis, nowe: b.napis }];
  });
  if (listy.length > 0) wynik.push({ co: 'Lista', pola: listy });
  for (const id of new Set([...stara.punkty, ...nowa.punkty].map((p) => p.id))) {
    const a = stara.punkty.find((p) => p.id === id);
    const b = nowa.punkty.find((p) => p.id === id);
    if (!a || !b) {
      const pola = [{ etykieta: 'Punkt', stare: a ? 'jest' : 'nie ma', nowe: b ? 'jest' : 'nie ma' }];
      wynik.push({ co: (a ?? b)!.nazwa || 'Nowy punkt', pola });
      continue;
    }
    const pola = rozni(a, b).map((p) => ({ etykieta: POLA_PUNKTU[p], stare: napis(p, a, nazwy), nowe: napis(p, b, nazwy) }));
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
