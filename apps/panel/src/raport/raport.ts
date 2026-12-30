/** Treść raportu (W-12), jedna dla PDF i dokumentu Worda. Powstaje w pamięci panelu i nigdzie nie jest wysyłana. */
import { MIEJSCA, opisStanu, SEKCJE, STANY_PRZEGLADU, TEKSTY_WYNIKU } from '../ekrany/wyniki/teksty.ts';
import { ostrzezenie } from '../ekrany/start/teksty.ts';
import type { Biezace } from '../sprawdzenie/kontekst.tsx';
import { cytat, type PunktWyniku } from '../sprawdzenie/wynik.ts';
import { data } from '../teksty.ts';
import { decyzjaWRaporcie, TEKSTY_RAPORTU, TRESC_RAPORTU } from './teksty.ts';

export interface Czesc {
  tekst: string;
  gruby?: true;
  /** Znaleziony zapis w cytacie. */
  zapis?: true;
}
export interface Blok {
  styl: 'tytul' | 'sekcja' | 'punkt' | 'tekst' | 'cytat';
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

/** Liczby z ekranu raportu. Bez zapisu sprawdzenia, czyli po wygaśnięciu licencji, decyzji nie ma (W-04 R5). */
export function liczby({ sprawdzenie, punkty, decyzje, id }: Biezace): [nazwa: string, ile: number][] {
  const braki = punkty.filter((p) => p.stan === 'brak').length;
  // Przegląd ogólny nie mówi „Brakuje zapisu”, bo nie każdy dokument musi mieć tę informację (W-18/R7).
  const wyniki: [string, number][] = sprawdzenie.sygnaly
    ? [[STANY_PRZEGLADU.informacja, braki], [STANY_PRZEGLADU.sygnal, punkty.length - braki]]
    : [['Sprawdzone punkty', punkty.length], ['Brakuje zapisu', braki], ['Zapis jest', punkty.length - braki]];
  if (id === undefined) return wyniki;
  const ile = (decyzja?: string) => punkty.filter((p) => decyzje[p.id]?.decyzja === decyzja).length;
  return [
    ...wyniki,
    ['Wstawione zapisy', ile('wstawiono')],
    ['Do przeglądu, z komentarzem', ile('komentarz')],
    ['Treść oceniona przez człowieka', ile('sprawdzone')],
    ['Pominięte', ile('pominieto')],
    ['Bez decyzji', ile()],
  ];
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
  return [
    ...opis.map((b, i): Blok => (i < opis.length - 1 ? { ...b, zNastepnym: true } : b)),
    ...(miejsca.length === 0 ? [pole('Cytat', TEKSTY_WYNIKU.nieZnaleziono)] : cytaty),
    ...(reszta > 0 ? [tekst(`Dalsze miejsca z tym zapisem w dokumencie: ${reszta}.`)] : []),
  ];
}

export function utworzRaport(biezace: Biezace, { dokument, osoba }: { dokument: string; osoba: string }): Raport {
  const { sprawdzenie, punkty, kiedy, id, zmienione } = biezace;
  const { lista, zakres, odczyt } = sprawdzenie;
  const wersja = `„${czysc(lista.nazwa)}”, wersja ${lista.wersja}`;
  const niesprawdzone = ostrzezenie(odczyt.pominiete, true);
  return {
    stopka: `Lista ${wersja}. ${TEKSTY_WYNIKU.zastrzezenie}`,
    bloki: [
      { styl: 'tytul', czesci: [{ tekst: TEKSTY_RAPORTU.tytul }] },
      { styl: 'tekst', czesci: [{ tekst: TRESC_RAPORTU.obecnosc, gruby: true }] },
      pole('Dokument', dokument || TRESC_RAPORTU.bezNazwy),
      pole('Zakres', zakres === 'dokument' ? 'Cały dokument' : 'Zaznaczony fragment'),
      pole('Lista', wersja),
      pole('Stan prawny', data(lista.stan_prawny)),
      pole('Sprawdzono', `${czasSprawdzenia(kiedy)}, ${osoba}`),
      ...(id === undefined ? [tekst(TRESC_RAPORTU.wygasla)] : []),
      ...(zmienione ? [tekst(TRESC_RAPORTU.zmieniony)] : []),
      ...(niesprawdzone ? [sekcja('Czego nie sprawdzono'), pole(niesprawdzone.tytul, niesprawdzone.tresc)] : []),
      sekcja('Podsumowanie'),
      ...liczby(biezace).map(([nazwa, ile]) => pole(nazwa, String(ile))),
      ...(['krytyczny', 'istotny', 'zalecany'] as const).flatMap((waga) => {
        const moje = punkty.filter((p) => p.waga === waga);
        return moje.length ? [sekcja(`Punkty ${SEKCJE[waga].toLowerCase()}`),...moje.flatMap((p) => blokiPunktu(p, biezace))] : [];
      }),
    ],
  };
}
