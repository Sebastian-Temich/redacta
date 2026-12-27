/** Wynik sprawdzenia policzony na komputerze (W-08). Miejsca i cytaty zostają w pamięci panelu. */
import type { RegulaPunktu, StanPunktu } from '@redacta/kontrakt';
import { sprawdzDokument } from '@redacta/silnik';
import { PODPIS_KOMENTARZA } from '../decyzje/teksty.ts';
import type { Fragment, Odczyt } from '../odczyt/dokument.ts';

/** `fragment.tekst.slice(start, start + dlugosc)` to znaleziony zapis. */
export interface Miejsce {
  fragment: Fragment;
  start: number;
  dlugosc: number;
}

export interface PunktWyniku extends RegulaPunktu {
  stan: StanPunktu;
  miejsca: Miejsce[];
}

export function policz(punkty: readonly RegulaPunktu[], odczyt: Odczyt): PunktWyniku[] {
  // Komentarz Redacty podaje nazwę brakującego zapisu, więc bez tego sam zamieniłby „Brakuje zapisu” w „Zapis jest”.
  const fragmenty = odczyt.fragmenty.filter((f) => f.czesc !== 'komentarz' || !f.tekst.startsWith(PODPIS_KOMENTARZA));
  const wyniki = sprawdzDokument(fragmenty.map((f) => f.tekst), punkty);
  return punkty.map((punkt, i) => {
    const { stan, polozenia } = wyniki[i]!;
    return {
      ...punkt,
      stan,
      miejsca: polozenia.map(({ akapit, start, dlugosc }) => ({ fragment: fragmenty[akapit]!, start, dlugosc })),
    };
  });
}

/** Tekst dokumentu bez właściwości pliku: Word zmienia je przy każdym zapisie, np. autora ostatniej zmiany. */
export const tekstDokumentu = ({ fragmenty }: Odczyt) =>
  fragmenty.filter((f) => f.czesc !== 'wlasciwosci').map((f) => f.tekst);

const podpis = ({ stan, miejsca }: PunktWyniku) => JSON.stringify([stan, miejsca.map((m) => [m.fragment.tekst, m.start])]);

/** Punkty, których zapis zmienił się od sprawdzenia; `undefined`, gdy cały tekst jest ten sam. */
export function porownaj(punkty: PunktWyniku[], dawny: Odczyt, nowy: Odczyt): ReadonlySet<string> | undefined {
  if (JSON.stringify(tekstDokumentu(dawny)) === JSON.stringify(tekstDokumentu(nowy))) return undefined;
  const teraz = policz(punkty, nowy);
  return new Set(punkty.filter((p, i) => podpis(p) !== podpis(teraz[i]!)).map((p) => p.id));
}

/** Odczyt bez komentarzy, które dodała Redacta: jej własna zmiana nie jest zmianą dokumentu po sprawdzeniu. */
export function bezKomentarzy(odczyt: Odczyt, tresci: readonly string[]): Odczyt {
  const fragmenty = [...odczyt.fragmenty];
  for (const wiersz of tresci.flatMap((t) => t.split('\n')).filter((t) => t.trim())) {
    const i = fragmenty.findIndex((f) => f.czesc === 'komentarz' && f.tekst.trim() === wiersz.trim());
    if (i >= 0) fragmenty.splice(i, 1);
  }
  return { ...odczyt, fragmenty };
}

const KOLEJNOSC = { krytyczny: 0, istotny: 1, zalecany: 2 } as const;
/** Kolejność z ekranu wyników: krytyczne na górze. */
export const wedlugWagi = (punkty: readonly PunktWyniku[]) =>
  [...punkty].sort((a, b) => KOLEJNOSC[a.waga] - KOLEJNOSC[b.waga]);

const OTOCZENIE = 120;

/** Znaleziony zapis z kawałkiem akapitu dookoła. */
export function cytat({ fragment: { tekst }, start, dlugosc }: Miejsce) {
  const koniec = start + dlugosc;
  const od = Math.max(0, start - OTOCZENIE);
  const doZnaku = Math.min(tekst.length, koniec + OTOCZENIE);
  return {
    przed: (od > 0 ? '…' : '') + tekst.slice(od, start),
    zapis: tekst.slice(start, koniec),
    po: tekst.slice(koniec, doZnaku) + (doZnaku < tekst.length ? '…' : ''),
  };
}

/** Najdłuższy tekst, którego Word szuka naraz (dokumentacja Range.search). */
const LIMIT_SZUKANIA = 255;
const wGlownejTresci = (f: Fragment) => f.czesc === 'tresc' || f.czesc === 'tabela';

/**
 * Tekst, którego trzeba poszukać w Wordzie, żeby trafić w to miejsce (ADR-005). Word zaznacza pierwsze wystąpienie
 * w głównej treści, więc tekst rośnie, aż pierwsze będzie to właściwe. `undefined`: panel tam nie przejdzie.
 */
export function tekstDoPrzejscia({ fragmenty }: Odczyt, { fragment, start, dlugosc }: Miejsce): string | undefined {
  if (!wGlownejTresci(fragment)) return undefined;
  const { tekst } = fragment;
  const koniec = start + dlugosc;
  for (const zapas of [0, 20, 50, 100]) {
    // Tabulator i łamanie wiersza Word zapisuje inaczej niż plik, więc szukany tekst ich nie zawiera.
    const przed = tekst.slice(Math.max(0, start - zapas), start).split(/\p{Cc}/u).at(-1)!;
    const po = tekst.slice(koniec, koniec + zapas).split(/\p{Cc}/u)[0]!;
    const szukany = przed + tekst.slice(start, koniec) + po;
    if (szukany.length > LIMIT_SZUKANIA || /\p{Cc}/u.test(szukany)) return undefined;
    if (pierwszeWystapienie(fragmenty, szukany, fragment) === start - przed.length) return szukany;
  }
  return undefined;
}

/** Położenie w akapicie, o ile to pierwsze miejsce, które Word znajdzie w głównej treści. */
function pierwszeWystapienie(fragmenty: Fragment[], szukany: string, akapit: Fragment): number | undefined {
  const pierwszy = fragmenty.find((f) => wGlownejTresci(f) && f.tekst.includes(szukany));
  return pierwszy === akapit ? akapit.tekst.indexOf(szukany) : undefined;
}

/** Możliwy koniec zdania: znak kończący przed wielką literą albo na końcu akapitu. */
const KONIEC_ZDANIA = /[.!?…]["”»)\]]*(?=\s+["„«(]?\p{Lu}|\s*$)/gu;
/** Po tych skrótach bywa wielka litera w środku zdania, np. „Dz. Urz. UE”, „tj. Administrator”, „ul. Długa”. */
const SKROT_PRZED_KROPKA =
  // Znaki „.”, „@” i „-” przed skrótem: „pl” w „iod@firma.pl” to domena, a nie skrót.
  /(?<![\p{L}\p{N}.@-])(?:dz|dz\.urz|dz\.u|urz|u|art|ust|pkt|lit|poz|nr|tj|tzn|tzw|np|m\.in|zob|por|ul|al|pl|sp|dr|mgr|inż|prof|ww)$/iu;

/** Położenie końca zdania, w którym jest `od`, licząc ze znakiem kończącym. */
function koniecZdania(tekst: string, od: number): number {
  for (const { 0: znaki, index } of tekst.slice(od).matchAll(KONIEC_ZDANIA)) {
    const skrot = znaki.startsWith('.') && SKROT_PRZED_KROPKA.test(tekst.slice(0, od + index));
    if (!skrot) return od + index + znaki.length;
  }
  return tekst.trimEnd().length;
}

/**
 * Tekst, po którym trzeba wstawić zapis, żeby trafił zaraz za znalezione zdanie (W-11/R6). `undefined`: żadnego
 * miejsca nie da się wskazać w Wordzie, np. zapis jest tylko w stopce, więc miejsce wybiera użytkownik.
 */
export function kotwicaPoZdaniu({ fragmenty }: Odczyt, miejsca: readonly Miejsce[]): string | undefined {
  for (const { fragment, start, dlugosc } of miejsca) {
    if (!wGlownejTresci(fragment)) continue;
    const { tekst } = fragment;
    const koniec = koniecZdania(tekst, start + dlugosc);
    for (const ile of [40, 80, 160, LIMIT_SZUKANIA]) {
      const szukany = tekst.slice(Math.max(0, koniec - ile), koniec).split(/\p{Cc}/u).at(-1)!.trimStart();
      if (szukany && pierwszeWystapienie(fragmenty, szukany, fragment) === koniec - szukany.length) return szukany;
    }
  }
  return undefined;
}
