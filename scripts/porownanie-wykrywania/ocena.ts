/** Zaliczanie trafień. Miejsce jest ukryte dopiero, gdy nie zostało z niego nic, co wskazuje osobę, firmę albo numer. */
import { FORMA } from './let-it-be/src/regex.mjs';
import { grupujOsoby, wyrazyOsoby } from './osoby.ts';
import { KATEGORIE, nachodza, type Dokument, type Kategoria, type Span, type Zakres, type Zloty } from './typy.ts';

export type Stan = 'ukryte' | 'czesciowe' | 'pominiete';

const zakresy = (tekst: string, wzor: RegExp): Zakres[] =>
  [...tekst.matchAll(wzor)].map((m) => ({ start: m.index, end: m.index + m[0].length }));

const FORMA_PRAWNA = new RegExp(FORMA, 'gu');

/** Wyrazy, które muszą zniknąć: bez tytułów, formy prawnej i słów pospolitych („ul.”, „lok.”, „przy”). */
function istotne(wartosc: string, z: Zloty): Zakres[] {
  let out: Zakres[];
  if (z.kategoria === 'OSOBA') out = wyrazyOsoby(wartosc);
  else if (z.typ === 'EMAIL') out = [{ start: 0, end: wartosc.length }];
  else if (z.kategoria === 'NUMER') out = zakresy(wartosc, z.typ.startsWith('DOWOD') ? /[\p{L}\d]+/gu : /\d+/g);
  else {
    const bezFormy = z.kategoria === 'FIRMA' ? wartosc.replace(FORMA_PRAWNA, (f) => ' '.repeat(f.length)) : wartosc;
    out = zakresy(bezFormy, /(?<![\p{L}\p{N}])[\p{Lu}\d][\p{L}\p{N}]*/gu);
  }
  return out.length > 0 ? out : [{ start: 0, end: wartosc.length }];
}

export function ocenSpan(tekst: string, z: Zloty, wykryte: Span[]): Stan {
  const slowa = istotne(tekst.slice(z.start, z.end), z).map((s) => ({ start: s.start + z.start, end: s.end + z.start }));
  const blisko = wykryte.filter((w) => slowa.some((s) => nachodza(s, w)));
  if (blisko.length === 0) return 'pominiete';
  const ukryte = (i: number) => blisko.some((w) => w.start <= i && i < w.end);
  for (const s of slowa) for (let i = s.start; i < s.end; i++) if (!ukryte(i)) return 'czesciowe';
  return 'ukryte';
}

/**
 * Cała nazwa ulicy, placu albo osiedla, ze skrótami patronów („pl. Trzech Krzyży”, „ul. gen. J. Bema”, „ul. 8 Marca”):
 * od skrótu do numeru, przecinka albo „w” przed miejscowością.
 */
const ULICA =
  /(?<!\p{L})(?:(?:ul|al|pl|os)(?!\p{L})\.?|ulic\p{L}*|alej\p{L}*|plac\p{L}*|osiedl\p{L}*|ryn(?:ek|ku)(?!\p{L}))(?:\s+\d+(?=\s+\p{L}))?(?:(?!\s+we?\s)[^,\d])*/giu;

/** Adres częściowo ukryty, z którego widać już tylko nazwę miejscowości: bez cyfr i bez żadnego członu nazwy ulicy. */
function zostalaMiejscowosc(tekst: string, z: Zloty, wykryte: Span[]): boolean {
  if (z.kategoria !== 'ADRES' || ocenSpan(tekst, z, wykryte) !== 'czesciowe') return false;
  const wartosc = tekst.slice(z.start, z.end);
  const ulice = zakresy(wartosc, ULICA);
  return istotne(wartosc, z).every((s) => {
    if (wykryte.some((w) => w.start <= z.start + s.start && z.start + s.end <= w.end)) return true;
    return !/\d/.test(wartosc.slice(s.start, s.end)) && !ulice.some((u) => nachodza(u, s));
  });
}

/** Dlaczego ukryto miejsce, którego autor nie oznaczył. Osobne wiersze zamiast fałszywych alarmów (zasady 2 i 3). */
export type Nieoznaczone = 'miejscowosc' | 'data-dzialka' | 'falszywy';

const SAMA_DATA = /^(?:\d{1,2}[./-]\d{1,2}[./-]\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\s+\p{L}+\s+\d{4})(?:\s*r(?:\.|oku)?)?$/u;

export function rodzajNieoznaczonego(tekst: string, w: Span): Nieoznaczone {
  const wartosc = tekst.slice(w.start, w.end);
  const przed = tekst.slice(Math.max(0, w.start - 40), w.start);
  // Wyjątek obejmuje samą datę albo sam numer działki. Dalszy ciąg zdania w tym samym fragmencie to już alarm.
  if (SAMA_DATA.test(wartosc) && /(?<!\p{L})(ur\.|urodz\p{L}*)[^.;\n]*$/iu.test(przed)) return 'data-dzialka';
  const DZIALKA = String.raw`(?<!\p{L})(działk\p{L}*(\s+(ew|nr)\.)*|dz\.(\s*(ew|nr)\.?)+)`;
  const NUMER_DZIALKI = String.raw`(?:(?:ewidencyjn\p{L}*|ew\.|nr|numer\p{L}*)\s*)*[\d/]+`;
  if (
    new RegExp(`^${DZIALKA}\\s*${NUMER_DZIALKI}$`, 'iu').test(wartosc) ||
    (new RegExp(`^${NUMER_DZIALKI}$`, 'iu').test(wartosc) && new RegExp(`${DZIALKA}[^.;\\n]*$`, 'iu').test(przed))
  ) {
    return 'data-dzialka';
  }
  // Sama nazwa miejscowości: wyrazy z wielkiej litery, bez cyfr i bez ulicy.
  if (w.typ === 'ADRES' && /^\p{Lu}[\p{L}]*(?:[\s-]+(?:\p{Lu}[\p{L}]*|nad|pod|koło))*$/u.test(wartosc)) return 'miejscowosc';
  // Pozycja, która wyszła poza oznaczenie o samą miejscowość: „[Bank Rolny w Dębinie]”.
  if (/^we?(?:\s+\p{Lu}\p{L}*(?:-\p{Lu}\p{L}*)*)+$/u.test(wartosc)) return 'miejscowosc';
  // Model bierze też człon miejscowości za osobę („w Dębinie [Dolnej]”). Dopisane po pierwszym pomiarze na umowach.
  if (w.typ === 'OSOBA' && /^\p{Lu}\p{L}*$/u.test(wartosc) && /(?<!\p{L})we?\s+(?:\p{Lu}\p{L}*\s+)*$/u.test(przed)) {
    return 'miejscowosc';
  }
  return 'falszywy';
}

export interface OcenaDokumentu {
  spany: { zloty: Zloty; wartosc: string; stan: Stan; samaMiejscowosc: boolean }[];
  /** Osoby w dokumencie: czy z którejś zostało choć jedno wystąpienie, w całości albo w części. */
  osoby: { zapisy: string[]; pominieta: boolean }[];
  zjedzone: { wartosc: string; jako: string }[];
  liczbaNie: number;
  /** Ukryte miejsca poza wszystkim, co autor oznaczył jako dane albo NIE. */
  nieoznaczone: { wartosc: string; typ: Kategoria; rodzaj: Nieoznaczone }[];
}

/** Dla każdej osoby numery jej wystąpień: sprawdzone ręcznie (umowy) albo z automatu (zestawy). */
export function osobyDokumentu({ tekst, zlote, osoby }: Dokument): number[][] {
  if (osoby) return osoby;
  const out: number[][] = [];
  const zapisy = zlote.filter((z) => z.kategoria === 'OSOBA').map((z) => tekst.slice(z.start, z.end));
  grupujOsoby(zapisy).forEach((nr, i) => (out[nr] ??= []).push(i));
  return out;
}

export function ocenDokument(dokument: Dokument, wykryte: Span[]): OcenaDokumentu {
  const { tekst, zlote } = dokument;
  const wytnij = (z: Zakres) => tekst.slice(z.start, z.end);
  const spany = zlote
    .filter((z) => z.kategoria !== 'NIE' && z.kategoria !== 'POZA')
    .map((zloty) => ({
      zloty,
      wartosc: wytnij(zloty),
      stan: ocenSpan(tekst, zloty, wykryte),
      samaMiejscowosc: zostalaMiejscowosc(tekst, zloty, wykryte),
    }));
  const wystapienia = spany.filter((s) => s.zloty.kategoria === 'OSOBA');
  const osoby = osobyDokumentu(dokument).map((numery) => ({
    zapisy: numery.map((i) => wystapienia[i]!.wartosc),
    pominieta: numery.some((i) => wystapienia[i]!.stan !== 'ukryte'),
  }));
  const nie = zlote.filter((z) => z.kategoria === 'NIE');
  return {
    spany,
    osoby,
    liczbaNie: nie.length,
    zjedzone: nie.flatMap((z) => {
      const w = wykryte.filter((x) => nachodza(x, z));
      return w.length > 0 ? [{ wartosc: wytnij(z), jako: w.map((x) => `${x.typ} „${wytnij(x)}”`).join(', ') }] : [];
    }),
    nieoznaczone: wykryte.flatMap((w) => [
      ...zlote
        .filter((z) => z.kategoria === 'POZA' && nachodza(w, z))
        .map((z) => ({ wartosc: wytnij(z), typ: w.typ, rodzaj: 'data-dzialka' as const })),
      ...pozaOznaczeniami(tekst, w, zlote).map((f) => ({ wartosc: wytnij(f), typ: f.typ, rodzaj: rodzajNieoznaczonego(tekst, f) })),
    ]),
  };
}

/** Ciągłe fragmenty ukrytego miejsca, które nie należą do żadnego oznaczenia. Sama interpunkcja i odstępy się nie liczą. */
function pozaOznaczeniami(tekst: string, w: Span, zlote: Zloty[]): Span[] {
  const out: Span[] = [];
  let start = w.start;
  const zamknij = (end: number) => {
    const znaki = [...tekst.slice(start, end).matchAll(/[\p{L}\p{N}]/gu)];
    if (znaki.length === 0) return;
    const ostatni = znaki.at(-1)!;
    out.push({ start: start + znaki[0]!.index, end: start + ostatni.index + ostatni[0].length, typ: w.typ });
  };
  for (const z of zlote.filter((x) => nachodza(w, x)).sort((a, b) => a.start - b.start)) {
    if (z.start > start) zamknij(z.start);
    start = Math.max(start, z.end);
  }
  if (start < w.end) zamknij(w.end);
  return out;
}

interface Licznik {
  razem: number;
  pominiete: number;
  czesciowe: number;
}

export interface Wynik {
  kategorie: Record<Kategoria, Licznik>;
  /** Numery z błędną sumą kontrolną (W-09, R10); są też w `kategorie.NUMER`. */
  zlaSuma: Licznik;
  /** Adresy ukryte częściowo, z których została tylko miejscowość; są też w `kategorie.ADRES`. */
  samaMiejscowosc: number;
  osoby: { razem: number; pominiete: number };
  nie: { razem: number; zjedzone: number };
  falszywe: number;
  miejscowosci: number;
  datyIDzialki: number;
}

export function podsumuj(oceny: OcenaDokumentu[]): Wynik {
  const spany = oceny.flatMap((o) => o.spany);
  const osoby = oceny.flatMap((o) => o.osoby);
  const suma = (f: (o: OcenaDokumentu) => number) => oceny.reduce((s, o) => s + f(o), 0);
  const licz = (warunek: (z: Zloty) => boolean): Licznik => {
    const s = spany.filter((x) => warunek(x.zloty));
    const ile = (stan: Stan) => s.filter((x) => x.stan === stan).length;
    return { razem: s.length, pominiete: ile('pominiete'), czesciowe: ile('czesciowe') };
  };
  const nieoznaczone = (r: Nieoznaczone) => suma((o) => o.nieoznaczone.filter((n) => n.rodzaj === r).length);
  return {
    kategorie: Object.fromEntries(KATEGORIE.map((k) => [k, licz((z) => z.kategoria === k)])) as Wynik['kategorie'],
    zlaSuma: licz((z) => z.typ.endsWith('_ZLY')),
    samaMiejscowosc: spany.filter((s) => s.samaMiejscowosc).length,
    osoby: { razem: osoby.length, pominiete: osoby.filter((o) => o.pominieta).length },
    nie: { razem: suma((o) => o.liczbaNie), zjedzone: suma((o) => o.zjedzone.length) },
    falszywe: nieoznaczone('falszywy'),
    miejscowosci: nieoznaczone('miejscowosc'),
    datyIDzialki: nieoznaczone('data-dzialka'),
  };
}

/** Przedział ufności Wilsona 95% dla k z n. */
export function wilson(k: number, n: number): [number, number] {
  if (n === 0) return [0, 1];
  const z = 1.959964;
  const p = k / n;
  const m = 1 + z ** 2 / n;
  const srodek = (p + z ** 2 / (2 * n)) / m;
  const pol = (z * Math.sqrt((p * (1 - p)) / n + z ** 2 / (4 * n ** 2))) / m;
  return [k === 0 ? 0 : srodek - pol, k === n ? 1 : srodek + pol];
}
