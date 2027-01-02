/** Treść raportu (W-12), jedna dla PDF i dokumentu Worda. Powstaje w pamięci panelu i nigdzie nie jest wysyłana. */
import { MIEJSCA, opisStanu, SEKCJE, STANY_PRZEGLADU, TEKSTY_WYNIKU } from '../ekrany/wyniki/teksty.ts';
import { ostrzezenie } from '../ekrany/start/teksty.ts';
import type { Przeglad } from '../odczyt/sprawdzenie.ts';
import type { Biezace } from '../sprawdzenie/kontekst.tsx';
import { niedokonczoneMiejsca } from '../sprawdzenie/niedokonczone.ts';
import { cytat, podzial, pominietePrzegladu, type PunktWyniku } from '../sprawdzenie/wynik.ts';
import { data } from '../teksty.ts';
import { decyzjaWRaporcie, TEKSTY_RAPORTU, TRESC_RAPORTU } from './teksty.ts';

export interface Czesc {
  tekst: string;
  gruby?: true;
  /** Znaleziony zapis w cytacie. */
  zapis?: true;
}
export interface Blok {
  /** `czesc`: lista szczegółowa albo przegląd ogólny (W-18). */
  styl: 'tytul' | 'czesc' | 'sekcja' | 'punkt' | 'tekst' | 'cytat';
  czesci: Czesc[];
  /** Zostaje na jednej stronie z następnym blokiem. */
  zNastepnym?: true;
}
export interface Raport {
  bloki: Blok[];
  /** Na każdej stronie (W-12/K6). */
  stopka: string;
}

const LIMIT_CYTATOW = 5;

const CZAS = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Warsaw' });
const DZIEN = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' });
export const czasSprawdzenia = (kiedy: Date) => CZAS.format(kiedy);
export const nazwaPliku = (kiedy: Date) => `redacta-raport-${DZIEN.format(kiedy)}.pdf`;

type Liczba = [nazwa: string, ile: number];

function liczbyWynikow({ sprawdzenie, punkty }: Biezace): Liczba[] {
  const braki = punkty.filter((p) => p.stan === 'brak').length;
  // Przegląd ogólny nie mówi „Brakuje zapisu”, bo nie każdy dokument musi mieć tę informację (W-18/R7).
  return sprawdzenie.sygnaly
    ? [[STANY_PRZEGLADU.informacja, braki], [STANY_PRZEGLADU.sygnal, punkty.length - braki]]
    : [['Sprawdzone punkty', punkty.length], ['Brakuje zapisu', braki], ['Zapis jest', punkty.length - braki]];
}

/** Bez zapisu sprawdzenia, czyli po wygaśnięciu licencji, decyzji nie ma (W-04 R5). */
function liczbyDecyzji({ sprawdzenie, punkty, decyzje, id }: Biezace): Liczba[] {
  if (id === undefined) return [];
  const ile = (decyzja?: string) => punkty.filter((p) => decyzje[p.id]?.decyzja === decyzja).length;
  return [
    // Przegląd ogólny nie ma wzorów, więc nie ma też wstawionych zapisów.
    ...(sprawdzenie.sygnaly ? [] : [['Wstawione zapisy', ile('wstawiono')] satisfies Liczba]),
    ['Do przeglądu, z komentarzem', ile('komentarz')],
    ['Treść oceniona przez człowieka', ile('sprawdzone')],
    ['Pominięte', ile('pominieto')],
    ['Bez decyzji', ile()],
  ];
}

/** Liczby z ekranu raportu: wyniki każdej części, a decyzje razem. */
export function liczbyRazem(czesci: Biezace[]): Liczba[] {
  const razem = new Map<string, number>();
  for (const [nazwa, ile] of [...czesci.flatMap(liczbyWynikow), ...czesci.flatMap(liczbyDecyzji)]) {
    razem.set(nazwa, (razem.get(nazwa) ?? 0) + ile);
  }
  return [...razem];
}

/** Znaki, których czcionka raportu nie ma albo których nie wolno zapisać w pliku .docx. */
const czysc = (tekst: string) =>
  tekst
    .normalize('NFC')
    .replace(/[\u00AD\u200B-\u200D\u2060\uFEFF\uFFFE\uFFFF]|\p{Cs}/gu, '')
    .replace(/[\u2010\u2011]/g, '-')
    .replace(/\p{Cc}+/gu, ' ');

const pole = (nazwa: string, tresc: string): Blok => ({
  styl: 'tekst',
  czesci: [{ tekst: `${nazwa}: `, gruby: true }, { tekst: czysc(tresc) }],
});
const tekst = (tresc: string): Blok => ({ styl: 'tekst', czesci: [{ tekst: czysc(tresc) }] });
const sekcja = (nazwa: string): Blok => ({ styl: 'sekcja', czesci: [{ tekst: nazwa }], zNastepnym: true });

function blokiPunktu(punkt: PunktWyniku, { decyzje, id, zmienione }: Biezace): Blok[] {
  const { nazwa, pytanie, podstawa, miejsca } = punkt;
  const decyzja = decyzje[punkt.id];
  const opis: Blok[] = [
    { styl: 'punkt', czesci: [{ tekst: czysc(nazwa) }] },
    pole('Status', opisStanu(punkt) + (zmienione?.has(punkt.id) ? `, ${TEKSTY_WYNIKU.zmieniony}` : '')),
    ...(id === undefined ? [] : [pole('Decyzja', decyzja ? decyzjaWRaporcie(decyzja) : 'Bez decyzji')]),
    pole('Podstawa', podstawa),
    pole('Pytanie', pytanie),
  ];
  const cytaty = miejsca.slice(0, LIMIT_CYTATOW).flatMap((m): Blok[] => {
    const { przed, zapis, po } = cytat(m);
    return [
      { ...pole('Cytat', MIEJSCA[m.fragment.czesc]), zNastepnym: true },
      { styl: 'cytat', czesci: [{ tekst: czysc(przed) }, { tekst: czysc(zapis), zapis: true }, { tekst: czysc(po) }] },
    ];
  });
  const reszta = miejsca.length - LIMIT_CYTATOW;
  // Status „Nie znaleźliśmy informacji” mówi już wszystko, a o „zapisie” przegląd nie pisze (W-18/R7).
  const bezCytatu = punkt.rodzaj ? [] : [pole('Cytat', TEKSTY_WYNIKU.nieZnaleziono)];
  return [
    ...opis.map((b, i): Blok => (i < opis.length - 1 ? { ...b, zNastepnym: true } : b)),
    ...(miejsca.length === 0 ? bezCytatu : cytaty),
    ...(reszta > 0 ? [tekst(`Dalsze miejsca z tym zapisem w dokumencie: ${reszta}.`)] : []),
  ];
}

const grupa = (nazwa: string, punkty: PunktWyniku[], czesc: Biezace): Blok[] =>
  punkty.length ? [sekcja(nazwa), ...punkty.flatMap((p) => blokiPunktu(p, czesc))] : [];
const polaLiczb = (liczby: Liczba[]) => liczby.map(([nazwa, ile]) => pole(nazwa, String(ile)));

function czescListy(czesc: Biezace): Blok[] {
  return [
    sekcja('Podsumowanie'),
    ...polaLiczb([...liczbyWynikow(czesc), ...liczbyDecyzji(czesc)]),
    ...(['krytyczny', 'istotny', 'zalecany'] as const).flatMap((waga) =>
      grupa(`Punkty ${SEKCJE[waga].toLowerCase()}`, czesc.punkty.filter((p) => p.waga === waga), czesc)),
  ];
}

function czescOgolna(czesc: Biezace, przeglad: Przeglad): Blok[] {
  const { braki: informacje, znalezione: sygnaly } = podzial(czesc.punkty);
  const { nieDotyczy, naLiscie } = pominietePrzegladu(przeglad);
  return [
    sekcja('Podsumowanie'),
    ...(czesc.punkty.length
      ? polaLiczb([...liczbyWynikow(czesc), ...liczbyDecyzji(czesc)])
      : [tekst(`${TEKSTY_WYNIKU.nicNieWskazal} ${TEKSTY_WYNIKU.nieZnaczy}`)]),
    pole(TRESC_RAPORTU.nieDotyczy, String(nieDotyczy)),
    ...(naLiscie ? [pole(TRESC_RAPORTU.naLiscie, String(naLiscie))] : []),
    ...grupa(STANY_PRZEGLADU.informacja, informacje, czesc),
    ...grupa(STANY_PRZEGLADU.sygnal, sygnaly, czesc),
  ];
}

const wersjaListy = ({ sprawdzenie: { lista } }: Biezace) => `„${czysc(lista.nazwa)}”, wersja ${lista.wersja}`;
const opisListy = (czesc: Biezace): Blok[] => [
  pole('Lista', wersjaListy(czesc)),
  pole('Stan prawny', data(czesc.sprawdzenie.lista.stan_prawny)),
];

/** Nazwa części, taka sama jak na ekranie wyniku. */
export const nazwaCzesci = ({ sprawdzenie: { sygnaly, lista } }: Biezace) => (sygnaly ? TEKSTY_WYNIKU.przeglad : lista.nazwa);

/** `czesci` w kolejności z ekranu wyniku, co najmniej jedna. Wszystkie są z jednego odczytu dokumentu (W-18). */
export function utworzRaport(czesci: Biezace[], { dokument, osoba }: { dokument: string; osoba: string }): Raport {
  const { sprawdzenie: { zakres, odczyt }, kiedy } = czesci[0]!;
  const niesprawdzone = ostrzezenie(odczyt.pominiete, true);
  const niedokonczone = niedokonczoneMiejsca(odczyt).length;
  // Raport z samej listy szczegółowej nie dzieli się na części.
  const zCzesciami = czesci.some((c) => c.sprawdzenie.sygnaly);
  return {
    stopka: [...czesci.map((c) => `Lista ${wersjaListy(c)}.`), TEKSTY_WYNIKU.zastrzezenie].join(' '),
    bloki: [
      { styl: 'tytul', czesci: [{ tekst: TEKSTY_RAPORTU.tytul }] },
      { styl: 'tekst', czesci: [{ tekst: TRESC_RAPORTU.obecnosc, gruby: true }] },
      pole('Dokument', dokument || TRESC_RAPORTU.bezNazwy),
      pole('Zakres', zakres === 'dokument' ? 'Cały dokument' : 'Zaznaczony fragment'),
      ...(zCzesciami ? [] : czesci.flatMap(opisListy)),
      pole('Sprawdzono', `${czasSprawdzenia(kiedy)}, ${osoba}`),
      ...(czesci.every((c) => c.id === undefined) ? [tekst(TRESC_RAPORTU.wygasla)] : []),
      ...(czesci.some((c) => c.zmienione) ? [tekst(TRESC_RAPORTU.zmieniony)] : []),
      ...(niedokonczone ? [pole(TRESC_RAPORTU.niedokonczone, String(niedokonczone))] : []),
      ...(niesprawdzone ? [sekcja('Czego nie sprawdzono'), pole(niesprawdzone.tytul, niesprawdzone.tresc)] : []),
      ...czesci.flatMap((c): Blok[] => [
        ...(zCzesciami
          ? [{ styl: 'czesc', czesci: [{ tekst: czysc(nazwaCzesci(c)) }], zNastepnym: true } satisfies Blok, ...opisListy(c)]
          : []),
        ...(c.sprawdzenie.sygnaly ? czescOgolna(c, c.sprawdzenie) : czescListy(c)),
      ]),
    ],
  };
}
