/**
 * Które wystąpienia w dokumencie to ta sama osoba. Służy tylko do liczenia (mianownik „osób w dokumencie”),
 * jest takie samo dla każdego wariantu i nie korzysta z reguł Let It Be.
 */

const zloz = (s: string) => s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/\p{M}/gu, '');

const KONCOWKI = new Set(
  // „ia”, „iu”, „iowi” (Gwóźdź – Gwoździa) dopisane po pierwszym pomiarze na umowach, opis w raporcie.
  ' a ia u iu owi iowi em iem e ie y i o owie ow om ami ach ego iego emu iemu im ym ej iej ich ych imi ymi'.split(' '),
);
// Oboczności w miejscowniku i celowniku: Marta – Marcie, Żmuda – Żmudzie, Piotr – Piotrze, Jadwiga – Jadwidze.
const OBOCZNOSCI: [RegExp, string][] = [[/dzie$/, 'd'], [/cie$/, 't'], [/rze$/, 'r'], [/dze$/, 'g'], [/ce$/, 'k']];

function rdzenie(slowo: string): string[] {
  const s = zloz(slowo);
  const out = [s];
  // e ruchome: Marek – Marka, Kozieł – Kozła, Stępień – Stępnia.
  const ruchome = s.match(/^(.{2,}?)i?e([lkcnr])$/);
  if (ruchome) out.push(ruchome[1]! + ruchome[2]!);
  for (const [wzor, na] of OBOCZNOSCI) if (wzor.test(s)) out.push(s.replace(wzor, na));
  return out;
}

function wspolnyRdzen(a: string, b: string): boolean {
  for (let k = Math.min(a.length, b.length); k >= 2; k--) {
    if (a.slice(0, k) === b.slice(0, k) && KONCOWKI.has(a.slice(k)) && KONCOWKI.has(b.slice(k))) return true;
  }
  return false;
}

export function tenSamWyraz(a: string, b: string): boolean {
  const [x, y] = [a.split('-'), b.split('-')];
  if (x.length !== y.length) return false;
  if (x.length > 1) return x.every((c, i) => tenSamWyraz(c, y[i]!));
  // Inicjał pasuje do każdego wyrazu na tę literę.
  if (a.length === 1 || b.length === 1) return zloz(a)[0] === zloz(b)[0];
  return rdzenie(a).some((r) => rdzenie(b).some((s) => wspolnyRdzen(r, s)));
}

const TYTULY = new Set(['pan', 'pani', 'panu', 'pana', 'panem', 'panią', 'państwo', 'ssr', 'sso', 'ssa', 'ssn', 'mec', 'dr', 'prof']);

/** Imiona i nazwiska w zapisie osoby, z pozycjami; bez tytułów („adw.”, „dr inż.”, „Pan”). */
export const wyrazyOsoby = (zapis: string) =>
  [...zapis.matchAll(/(?<![\p{L}\p{N}])\p{Lu}[\p{L}'’]*(?:-\p{Lu}[\p{L}'’]*)*/gu)]
    .filter((m) => !TYTULY.has(m[0].toLowerCase()))
    .map((m) => ({ slowo: m[0], start: m.index, end: m.index + m[0].length }));

type Rodzaj = 'M' | 'K' | undefined;
function rodzaj(slowa: string[]): Rodzaj {
  for (const s of slowa) {
    const m = zloz(s).match(/[sc]k(i|iego|iemu|im|a|iej)$/);
    if (m) return m[1] === 'a' || m[1] === 'iej' ? 'K' : 'M';
  }
  return undefined;
}

interface Osoba {
  slowa: string[];
  rodzaj: Rodzaj;
  miejsca: number[];
}

function pasuje(o: Osoba, slowa: string[]): boolean {
  const r = rodzaj(slowa);
  if (r && o.rodzaj && r !== o.rodzaj) return false;
  const [krotsze, dluzsze] = slowa.length <= o.slowa.length ? [slowa, [...o.slowa]] : [o.slowa, [...slowa]];
  return krotsze.every((k) => {
    const i = dluzsze.findIndex((d) => tenSamWyraz(k, d));
    if (i >= 0) dluzsze.splice(i, 1);
    return i >= 0;
  });
}

/** Zwraca numer osoby dla każdego wystąpienia, w kolejności pierwszego pojawienia się. */
export function grupujOsoby(wystapienia: string[]): number[] {
  const slowa = wystapienia.map((w) => {
    const s = wyrazyOsoby(w).map((x) => x.slowo);
    return s.length > 0 ? s : [w];
  });
  const osoby: Osoba[] = [];
  const przypisane: Osoba[] = [];
  const przypisz = (i: number, o: Osoba) => {
    o.miejsca.push(i);
    if (slowa[i]!.length > o.slowa.length) o.slowa = slowa[i]!;
    o.rodzaj ??= rodzaj(slowa[i]!);
    przypisane[i] = o;
  };
  const nowa = (i: number) => {
    const o: Osoba = { slowa: slowa[i]!, rodzaj: undefined, miejsca: [] };
    osoby.push(o);
    przypisz(i, o);
  };
  // Najpierw pełne zapisy, potem same nazwiska i imiona: „Lis” przed „Jan Lis” to nadal jedna osoba.
  slowa.forEach((s, i) => {
    if (s.length < 2) return;
    const o = osoby.find((x) => pasuje(x, s));
    if (o) przypisz(i, o);
    else nowa(i);
  });
  slowa.forEach((s, i) => {
    if (s.length >= 2) return;
    // Najbliższa wcześniejsza osoba, a gdy takiej nie ma, najbliższa późniejsza.
    const odleglosc = (o: Osoba) => Math.min(...o.miejsca.map((m) => (m < i ? i - m : 1e6 + m - i)));
    const kandydaci = osoby.filter((o) => pasuje(o, s)).sort((a, b) => odleglosc(a) - odleglosc(b));
    if (kandydaci[0]) przypisz(i, kandydaci[0]);
    else nowa(i);
  });
  const numery = new Map<Osoba, number>();
  return przypisane.map((o) => {
    if (!numery.has(o)) numery.set(o, numery.size);
    return numery.get(o)!;
  });
}
