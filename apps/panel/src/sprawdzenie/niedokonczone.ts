/** Niedokończone miejsca w sprawdzanym dokumencie (W-27). Jak cytaty, zostają w pamięci panelu. */
import { znajdzNiedokonczone } from '@redacta/silnik';
import type { Fragment, Odczyt } from '../odczyt/dokument.ts';
import { wystapienia, type CelPrzejscia } from '../word/interfejs.ts';
import { LIMIT_SZUKANIA, wGlownejTresci, type Miejsce } from './wynik.ts';

/** To nie jest tekst, który ktoś podpisuje. */
const POZA_TRESCIA: readonly Fragment['czesc'][] = ['komentarz', 'link', 'wlasciwosci'];
const sprawdzane = ({ fragmenty, zeWstawionymi = fragmenty }: Odczyt) =>
  zeWstawionymi.filter((f) => !POZA_TRESCIA.includes(f.czesc));

export function niedokonczoneMiejsca(odczyt: Odczyt): Miejsce[] {
  const fragmenty = sprawdzane(odczyt);
  return znajdzNiedokonczone(fragmenty.map((f) => f.tekst)).map(({ akapit, start, dlugosc }) => ({
    fragment: fragmenty[akapit]!, start, dlugosc,
  }));
}

/**
 * Dokąd przejść w Wordzie; `undefined`: panel tam nie przejdzie, np. do stopki. Takie same miejsca, np. „[data]”,
 * odróżnia otoczenie, a gdy i ono się powtarza, numer wystąpienia. Dzięki temu po uzupełnieniu jednego panel nie
 * przejdzie po cichu do drugiego.
 */
export function celPrzejscia(odczyt: Odczyt, { fragment, start, dlugosc }: Miejsce): CelPrzejscia | undefined {
  if (!wGlownejTresci(fragment)) return undefined;
  const tresc = sprawdzane(odczyt).filter(wGlownejTresci);
  const { tekst } = fragment;
  const koniec = start + dlugosc;
  const miejsce = tekst.slice(start, koniec);
  let najlepszy: CelPrzejscia | undefined;
  for (const zapas of [0, 20, 50, 100]) {
    // Tabulator i łamanie wiersza Word zapisuje inaczej niż plik, a „^” jest w jego wyszukiwaniu znakiem specjalnym.
    const przed = tekst.slice(Math.max(0, start - zapas), start).split(/[\p{Cc}^]/u).at(-1)!;
    const po = tekst.slice(koniec, koniec + zapas).split(/[\p{Cc}^]/u)[0]!;
    const szukany = przed + miejsce + po;
    if (szukany.length > LIMIT_SZUKANIA || /[\p{Cc}^]/u.test(szukany)) break;
    let numer = -1;
    let ile = 0;
    for (const f of tresc) {
      const poczatki = wystapienia(f.tekst, szukany);
      if (f === fragment) {
        const i = poczatki.indexOf(start - przed.length);
        if (i >= 0) numer = ile + i;
      }
      ile += poczatki.length;
    }
    const zaznacz = { tekst: miejsce, numer: wystapienia(szukany, miejsce).indexOf(przed.length) };
    if (numer < 0 || zaznacz.numer < 0) continue;
    najlepszy = { tekst: szukany, numer, ile, zaznacz };
    if (ile === 1) break;
  }
  return najlepszy;
}
