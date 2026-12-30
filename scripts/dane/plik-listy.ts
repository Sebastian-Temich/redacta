/**
 * Plik dla `pnpm dane:dodaj` (W-19/K9): odczyt i sprawdzenie bez bazy. Kształt opisuje README.md obok.
 * Plik ma prawdziwą treść listy, więc błąd podaje tylko miejsce i kod (ADR-011).
 */
import { createHash } from 'node:crypto';
import {
  bledyTresciListy, bledyUmowyTestowej, LIMIT_ZNAKOW_DOKUMENTU, PEWNOSCI_RODZAJU, RODZAJE_LISTY,
  type BladPola, type FrazyRozpoznania, type PewnoscRodzaju, type RodzajListy, type TrescListy,
} from '../../packages/kontrakt/src/index.ts';

export interface Blad {
  /** Np. `tresc.punkty[0].frazy[2]`, liczone od zera. `?` zastępuje nazwę, której nie znamy. */
  miejsce: string;
  kod: string;
  /** Stałe zdanie dla właściciela, nigdy treść pliku. */
  opis?: string;
}

const NAJWIECEJ_BLEDOW = 20;

/** Odmowa z komunikatem, który można pokazać: bez treści pliku i bazy. */
export class Odmowa extends Error {
  constructor(bledy: Blad[]) {
    const wiersze = bledy.slice(0, NAJWIECEJ_BLEDOW).map((b) => `${b.miejsce}: ${b.kod}${b.opis ? `. ${b.opis}` : ''}`);
    if (bledy.length > NAJWIECEJ_BLEDOW) wiersze.push(`Pozostałe błędy: ${bledy.length - NAJWIECEJ_BLEDOW}.`);
    super(`Nic nie zapisano.\n${wiersze.join('\n')}`);
  }
}
export const odmow = (miejsce: string, kod: string, opis?: string): never => {
  throw new Odmowa([{ miejsce, kod, ...(opis ? { opis } : {}) }]);
};

export interface PrzepisPliku {
  id: string;
  oznaczenie: string;
  tresc: string;
  od: string;
  do: string | null;
}
export interface RegulacjaPliku {
  id: string;
  nazwa: string;
  numer: string;
  zrodlo: string;
  przepisy: PrzepisPliku[];
}
export interface DokumentPliku {
  id: string;
  nazwa: string;
  tekst: string;
  oczekiwane: Record<string, string>;
  oczekiwany_rodzaj: PewnoscRodzaju | null;
}
/**
 * Identyfikatory wynikają z treści pliku, więc ponowienie trafia na te same wiersze, także gdy ekspert zmienił je potem
 * w panelu ISKT.
 */
export interface PlikListy {
  lista: { id: string; nazwa: string; rodzaj: RodzajListy };
  powod: string;
  regulacje: RegulacjaPliku[];
  dokumenty: DokumentPliku[];
  /** `null`: plik dodaje tylko dokumenty albo oczekiwany rodzaj, więc nowa wersja listy nie powstaje. */
  wersja: { id: string; tresc: TrescListy } | { id: string; uzupelnienie: Uzupelnienie } | null;
  rodzajeDokumentow: { dokument: string; rodzaj: PewnoscRodzaju }[];
}
export interface Uzupelnienie {
  rozpoznanie?: FrazyRozpoznania;
  zastepuje?: string[];
}

type Obiekt = Record<string, unknown>;
type Sprawdzenie = (w: unknown) => string | undefined;

const czyObiekt = (w: unknown): w is Obiekt => typeof w === 'object' && w !== null && !Array.isArray(w);

const uporzadkuj = (w: unknown): unknown =>
  Array.isArray(w)
    ? w.map(uporzadkuj)
    : czyObiekt(w)
      ? Object.fromEntries(Object.keys(w).sort().map((k) => [k, uporzadkuj(w[k])]))
      : w;

function identyfikator(...czesci: unknown[]): string {
  const h = createHash('sha256').update(JSON.stringify(uporzadkuj(['redacta:dane:dodaj', ...czesci]))).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

// Miejsca błędów ------------------------------------------------------------------------------------

const NAZWY = [
  'nazwa', 'stan_prawny', 'punkty', 'sygnaly', 'dane', 'przetwarzanie', 'ai', 'minimum', 'frazy', 'rozpoznanie', 'tytul',
  'tresc', 'zastepuje', 'id', 'pytanie', 'podstawa', 'waga', 'zalecenie', 'przepisy', 'warunek', 'wzor', 'rodzaj', 'sygnal',
  'fikcyjna', 'tekst', 'oczekiwane', 'oczekiwany_rodzaj',
];
const ZNANE_CZLONY = new RegExp(`^(?:(?:${NAZWY.join('|')})(?:\\[\\d{1,3}\\])?(?:\\.|$))*`);

/** Miejsce z kontraktu może mieć nazwę pola z pliku, a ta jest treścią. Zostają tylko nazwy ze schematu. */
function zKontraktu(przedrostek: string, { pole, kod }: BladPola): Blad {
  const znane = pole.match(ZNANE_CZLONY)![0];
  return { miejsce: `${przedrostek}${pole ? '.' : ''}${znane}${znane === pole ? '' : '?'}`, kod };
}

// Pola pliku ------------------------------------------------------------------------------------------

const tekst =
  (min: number, max: number): Sprawdzenie =>
  (w) => {
    if (typeof w !== 'string' || !w.trim()) return 'brak';
    const { length } = w.trim();
    return length < min || w.length > max ? 'dlugosc' : undefined;
  };
const wzor =
  (r: RegExp): Sprawdzenie =>
  (w) =>
    typeof w !== 'string' || !w ? 'brak' : r.test(w) ? undefined : 'format';
const opcjonalnie =
  (s: Sprawdzenie): Sprawdzenie =>
  (w) =>
    w === undefined ? undefined : s(w);
const jedenZ =
  (wartosci: readonly unknown[]): Sprawdzenie =>
  (w) =>
    w === undefined ? 'brak' : wartosci.includes(w) ? undefined : 'format';
const tablica: Sprawdzenie = (w) => (Array.isArray(w) ? undefined : 'brak');
const obiekt: Sprawdzenie = (w) => (czyObiekt(w) ? undefined : 'brak');
const data: Sprawdzenie = (w) => {
  if (typeof w !== 'string' || !w) return 'brak';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(w)) return 'format';
  const d = new Date(`${w}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== w ? 'format' : undefined;
};

// Te same granice co ograniczenia tabel.
const REGULACJA = {
  nazwa: tekst(2, 200),
  numer: tekst(1, 100),
  zrodlo: (w: unknown) => tekst(1, 500)(w) ?? wzor(/^https:\/\/[^\s/]+\.\S+$/)(w),
  przepisy: tablica,
};
const PRZEPIS = {
  klucz: wzor(/^[a-z0-9_.-]{1,64}$/),
  oznaczenie: tekst(2, 200),
  tresc: tekst(1, 20_000),
  od: data,
  do: (w: unknown) => (w == null ? undefined : data(w)),
};

/** Zbiera wszystkie błędy, żeby właściciel poprawił plik za jednym razem. */
class Zbior {
  bledy: Blad[] = [];
  dodaj(miejsce: string, kod: string, opis?: string) {
    this.bledy.push({ miejsce, kod, ...(opis ? { opis } : {}) });
  }
  /** `undefined`: to nie jest obiekt. */
  pola(w: unknown, pola: Record<string, Sprawdzenie>, miejsce = ''): Obiekt | undefined {
    if (!czyObiekt(w)) return void this.dodaj(miejsce || 'plik', 'brak');
    const przedrostek = miejsce && `${miejsce}.`;
    for (const [pole, sprawdz] of Object.entries(pola)) {
      const kod = sprawdz(w[pole]);
      if (kod) this.dodaj(przedrostek + pole, kod);
    }
    for (const pole of Object.keys(w)) if (!Object.hasOwn(pola, pole)) this.dodaj(`${przedrostek}?`, 'nieznane');
    return w;
  }
  przerwij() {
    if (this.bledy.length > 0) throw new Odmowa(this.bledy);
  }
}

const elementy = (w: unknown): unknown[] => (Array.isArray(w) ? w : []);
const zmalej = (w: string) => w.trim().toLowerCase();

function czytajRegulacje(z: Zbior, wartosc: unknown) {
  const klucze = new Map<string, string>();
  const znane = new Set<string>();
  const nowy = (id: string, miejsce: string) => {
    if (znane.has(id)) z.dodaj(miejsce, 'powtorzone');
    znane.add(id);
    return id;
  };
  const regulacje = elementy(wartosc).map((w, i): RegulacjaPliku => {
    const miejsce = `regulacje[${i}]`;
    const r = z.pola(w, REGULACJA, miejsce) ?? {};
    const [nazwa, numer, zrodlo] = [r.nazwa, r.numer, r.zrodlo].map((x) => String(x).trim()) as [string, string, string];
    const przepisy = elementy(r.przepisy).map((x, j): PrzepisPliku => {
      const tu = `${miejsce}.przepisy[${j}]`;
      const p = z.pola(x, PRZEPIS, tu) ?? {};
      const dane = {
        oznaczenie: String(p.oznaczenie).trim(), tresc: String(p.tresc), od: String(p.od), do: (p.do ?? null) as string | null,
      };
      if (dane.do !== null && dane.do <= dane.od) z.dodaj(`${tu}.do`, 'daty', '„do” musi być po „od”.');
      const id = nowy(identyfikator('przepis', zmalej(numer), zmalej(nazwa), dane), tu);
      const klucz = String(p.klucz);
      if (klucze.has(klucz)) z.dodaj(`${tu}.klucz`, 'powtorzone');
      klucze.set(klucz, id);
      return { id, ...dane };
    });
    return { id: nowy(identyfikator('regulacja', zmalej(numer), zmalej(nazwa)), miejsce), nazwa, numer, zrodlo, przepisy };
  });
  return { regulacje, klucze };
}

/** Treść z identyfikatorami przepisów w miejscu kluczy z pliku. */
function czytajTresc(z: Zbior, wartosc: unknown, klucze: Map<string, string>, rodzaj: RodzajListy): TrescListy {
  const tresc = structuredClone(wartosc) as Obiekt;
  elementy(tresc.punkty).forEach((punkt, i) => {
    if (!czyObiekt(punkt)) return;
    const miejsce = `tresc.punkty[${i}].przepisy`;
    // Kontrakt dopuszcza punkt bez przepisów, a zapis szkicu nie (W-06/R1).
    if (!Array.isArray(punkt.przepisy)) return z.dodaj(miejsce, 'brak');
    punkt.przepisy = punkt.przepisy.map((klucz: unknown, j) => {
      const id = klucze.get(klucz as string);
      if (!id) z.dodaj(`${miejsce}[${j}]`, 'nieznany_przepis', 'Tego klucza nie ma w „regulacje”.');
      // Poprawny kształt, żeby kontrakt nie zgłosił tego samego miejsca drugi raz.
      return id ?? identyfikator('nieznany', i, j);
    });
  });
  z.bledy.push(...bledyTresciListy(tresc, rodzaj).map((b) => zKontraktu('tresc', b)));
  return tresc as unknown as TrescListy;
}

function czytajDokumenty(z: Zbior, wartosc: unknown, lista: string, rodzaj: RodzajListy): DokumentPliku[] {
  const nazwy = new Set<string>();
  return elementy(wartosc).map((w, i) => {
    const miejsce = `dokumenty[${i}]`;
    for (const blad of bledyUmowyTestowej(w, rodzaj)) {
      const klucze = czyObiekt(w) && czyObiekt(w.oczekiwane) ? Object.keys(w.oczekiwane) : [];
      const nr = klucze.findIndex((id) => blad.pole === `oczekiwane.${id}`);
      z.bledy.push(nr < 0 ? zKontraktu(miejsce, blad) : { miejsce: `${miejsce}.oczekiwane[${nr}]`, kod: blad.kod });
    }
    const d = czyObiekt(w) ? w : {};
    const dane = {
      nazwa: String(d.nazwa).trim(),
      tekst: String(d.tekst),
      oczekiwane: d.oczekiwane as Record<string, string>,
      oczekiwany_rodzaj: (d.oczekiwany_rodzaj ?? null) as PewnoscRodzaju | null,
    };
    // Kontrakt liczy znaki bez spacji na brzegach, a tabela ze spacjami.
    if (dane.tekst.length > LIMIT_ZNAKOW_DOKUMENTU && dane.tekst.trim().length <= LIMIT_ZNAKOW_DOKUMENTU) {
      z.dodaj(`${miejsce}.tekst`, 'dlugosc');
    }
    if (nazwy.has(zmalej(dane.nazwa))) z.dodaj(`${miejsce}.nazwa`, 'powtorzone');
    nazwy.add(zmalej(dane.nazwa));
    return { id: identyfikator('dokument', lista, dane), ...dane };
  });
}

function czytajUzupelnienie(z: Zbior, wartosc: unknown, rodzaj: RodzajListy) {
  const szczegolowa = rodzaj === 'szczegolowa';
  const u =
    z.pola(
      wartosc,
      szczegolowa
        ? { rozpoznanie: opcjonalnie(obiekt), zastepuje: opcjonalnie(tablica), oczekiwany_rodzaj: opcjonalnie(tablica) }
        : {},
      'uzupelnij',
    ) ?? {};
  const uzupelnienie = {
    ...(u.rozpoznanie === undefined ? {} : { rozpoznanie: u.rozpoznanie }),
    ...(u.zastepuje === undefined ? {} : { zastepuje: u.zastepuje }),
  } as Uzupelnienie;
  if (szczegolowa) {
    // Zły typ zgłosiło już sprawdzenie pól, a punktów tu nie ma: kopiuje je dopiero baza.
    const bledy = bledyTresciListy(uzupelnienie).filter(
      ({ pole }) =>
        (pole.startsWith('rozpoznanie.') && czyObiekt(u.rozpoznanie)) || (pole === 'zastepuje' && Array.isArray(u.zastepuje)),
    );
    z.bledy.push(...bledy.map((b) => zKontraktu('uzupelnij', b)));
  }
  const nazwy = new Set<string>();
  const rodzajeDokumentow = elementy(szczegolowa ? u.oczekiwany_rodzaj : []).map((w, i) => {
    const miejsce = `uzupelnij.oczekiwany_rodzaj[${i}]`;
    const r = z.pola(w, { dokument: tekst(2, 120), rodzaj: jedenZ(PEWNOSCI_RODZAJU) }, miejsce) ?? {};
    const dokument = String(r.dokument).trim();
    if (nazwy.has(zmalej(dokument))) z.dodaj(`${miejsce}.dokument`, 'powtorzone');
    nazwy.add(zmalej(dokument));
    return { dokument, rodzaj: r.rodzaj as PewnoscRodzaju };
  });
  return { uzupelnienie, rodzajeDokumentow };
}

function zJson(bajty: Uint8Array): unknown {
  let tekstPliku: string;
  try {
    tekstPliku = new TextDecoder('utf-8', { fatal: true }).decode(bajty);
  } catch {
    return odmow('plik', 'kodowanie', 'Zapisz plik w kodowaniu UTF-8.');
  }
  try {
    return JSON.parse(tekstPliku);
  } catch (blad) {
    // Komunikat parsera cytuje fragment pliku, więc bierzemy z niego tylko pozycję.
    const pozycja = /position (\d+)/.exec((blad as Error).message)?.[1];
    const wiersz = pozycja && tekstPliku.slice(0, Number(pozycja)).split('\n').length;
    return odmow(wiersz ? `plik, wiersz ${wiersz}` : 'plik', 'json', 'To nie jest poprawny JSON.');
  }
}

export function czytajPlikListy(bajty: Uint8Array): PlikListy {
  const dane = zJson(bajty);
  // Tekst w Postgresie nie przyjmuje znaku zerowego.
  if (/(?<!\\)(?:\\\\)*\\u0000/.test(JSON.stringify(dane))) odmow('plik', 'znak_zerowy');
  const z = new Zbior();
  const uzupelnia = czyObiekt(dane) && dane.uzupelnij !== undefined;
  const p = z.pola(dane, {
    format: (w) => (w === 1 ? undefined : 'format'),
    lista: obiekt,
    powod: opcjonalnie(tekst(5, 500)),
    dokumenty: opcjonalnie(tablica),
    ...(uzupelnia ? { uzupelnij: obiekt } : { regulacje: tablica, tresc: obiekt }),
  });
  if (!p) throw new Odmowa(z.bledy);
  const l = czyObiekt(p.lista)
    ? z.pola(
        p.lista,
        { id: wzor(/^[a-z][a-z0-9_]{1,59}$/), nazwa: tekst(2, 120), rodzaj: opcjonalnie(jedenZ(RODZAJE_LISTY)) },
        'lista',
      )!
    : {};
  // Bez listy i jej rodzaju nie wiadomo, które pola są poprawne.
  z.przerwij();

  const lista = { id: String(l.id), nazwa: String(l.nazwa).trim(), rodzaj: (l.rodzaj ?? 'szczegolowa') as RodzajListy };
  const wspolne = { lista, powod: String(p.powod ?? 'Wczytanie listy z pliku').trim() };
  const dokumenty = czytajDokumenty(z, p.dokumenty, lista.id, lista.rodzaj);
  if (!uzupelnia) {
    const { regulacje, klucze } = czytajRegulacje(z, p.regulacje);
    const tresc = czytajTresc(z, p.tresc, klucze, lista.rodzaj);
    z.przerwij();
    const wersja = { id: identyfikator('wersja', lista.id, tresc), tresc };
    return { ...wspolne, regulacje, dokumenty, wersja, rodzajeDokumentow: [] };
  }
  const { uzupelnienie, rodzajeDokumentow } = czytajUzupelnienie(z, p.uzupelnij, lista.rodzaj);
  const nowaWersja = Object.keys(uzupelnienie).length > 0;
  if (!nowaWersja && rodzajeDokumentow.length === 0 && dokumenty.length === 0) z.dodaj('uzupelnij', 'brak');
  z.przerwij();
  const wersja = nowaWersja ? { id: identyfikator('uzupelnienie', lista.id, uzupelnienie), uzupelnienie } : null;
  return { ...wspolne, regulacje: [], dokumenty, wersja, rodzajeDokumentow };
}
