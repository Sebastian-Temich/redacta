/** Niedokończone miejsca (W-27): nawiasy z wzorów, kropki i kreski do wypełnienia oraz „do uzupełnienia”. */
import type { Polozenie } from './wzorce.ts';

/** Ograniczona długość: otwarty nawias bez zamknięcia nie może kazać czytać reszty dokumentu. */
const NAWIAS = /\[([^[\]]{1,250})\]/g;
/** Podkreślenia, także rozdzielone jak w dacie „__.__.____”. */
const KRESKI = /_{2,}(?:[ \u00A0./-]{1,3}_{2,})*/g;
const KROPKI = /[.…]{2,}|(?:[.…][ \u00A0]){4,}[.…]/g;
/** „Wezwanie do uzupełnienia braków” to zwykłe zdanie, więc po tych słowach nie może stać to, co się uzupełnia. */
const DO_UZUPELNIENIA = /(?<![\p{L}\p{N}])do\s+uzupełnienia(?![\p{L}\p{N}])(?!\s+(?!(?:przez|przed|po|później)(?!\p{L}))\p{L})/giu;

/** Skróty aktów i instytucji, które w nawiasie są dopiskiem, a nie miejscem do wypełnienia. */
const ZNANE_SKROTY = /^(?:RODO|GDPR|UODO|PUODO|EROD|TSUE|UE|EOG|AI Act|KC|KPC|KPA|KP|KK)$/;
/** Inny skrót jest dopiskiem tylko zaraz po wskazaniu przepisu, np. „art. 5 ust. 1 [PZP]”, bo „[DATA]” też jest wielkimi literami. */
const SKROT = /^\p{Lu}{2,6}$/u;
const PO_PRZEPISIE = /(?:§|(?<!\p{L})(?:art|ust|pkt|lit)\.?)\s*[\p{L}\p{N}]{1,5}\)?\s*$/iu;
const ODESLANIE = /^(?:§|(?:art|ust|pkt|lit|dz|zob|por|przyp|sic|dalej)(?!\p{L}))/iu;
/** Etykieta z kopii do pracy z AI, np. OSOBA_1 (W-26). */
const ETYKIETA = /^\p{Lu}+(?:_\p{Lu}+)*_\d+$/u;
const RZYMSKA = /^(?:i{1,3}|iv|vi{0,3}|ix)$/i;
/** „[…]” z kopii do publikacji i opuszczenie w cytacie. */
const OPUSZCZENIE = /^(?:…|\.{3})$/;

/** Sam podpis, a nie „podpisana” ani „podpisanie”. */
const PODPIS = /(?<!\p{L})podpis(?:y|u|em|ów|om|ami|ach|owi)?(?!\p{L})/iu;
const PODPIS_NA_POCZATKU = /^[\s(]*(?:(?:czytelny|data i|pieczęć i)\s+)?podpis(?:y|u|ów)?(?!\p{L})/iu;
const LITERA = /\p{L}/u;
/** Dłuższy akapit to zdanie umowy, a nie opis linii. */
const NAJDLUZSZY_OPIS = 100;

interface Miejsce {
  start: number;
  koniec: number;
}

const dopasowania = (tekst: string, wzor: RegExp): Miejsce[] =>
  [...tekst.matchAll(wzor)].map(({ 0: znaki, index }) => ({ start: index, koniec: index + znaki.length }));

function doWypelnienia(tresc: string, przed: string): boolean {
  const t = tresc.trim();
  if (OPUSZCZENIE.test(t) || ODESLANIE.test(t) || ETYKIETA.test(t) || RZYMSKA.test(t) || PODPIS.test(t)) return false;
  if (ZNANE_SKROTY.test(t) || (SKROT.test(t) && PO_PRZEPISIE.test(przed))) return false;
  return /\p{L}{2}/u.test(t) || (/^[_.…·•●*\s]+$/.test(t) && t !== '.');
}

function nawiasy(tekst: string): Miejsce[] {
  return [...tekst.matchAll(NAWIAS)]
    .filter(({ 1: tresc, index }) => doWypelnienia(tresc!, tekst.slice(Math.max(0, index - 20), index)))
    .map(({ 0: znaki, index }) => ({ start: index, koniec: index + znaki.length }));
}

/** Kropki i kreski dość długie, żeby w nich pisać. Wielokropek liczy się jak trzy kropki. */
function linie(tekst: string): Miejsce[] {
  const kreski = dopasowania(tekst, KRESKI).filter((m) => tekst.slice(m.start, m.koniec).replace(/[^_]/g, '').length >= 3);
  const kropki = dopasowania(tekst, KROPKI).filter((m) => {
    const znaki = tekst.slice(m.start, m.koniec);
    const dlugosc = znaki.replace(/[^.]/g, '').length + 3 * znaki.replace(/[^…]/g, '').length;
    // Kropki, po których akapit kończy się numerem strony, to spis treści.
    return dlugosc >= 5 && !/^\s*\d{1,3}\s*$/.test(tekst.slice(m.koniec, m.koniec + 20));
  });
  return [...kreski, ...kropki].sort((a, b) => a.start - b.start);
}

interface Akapit {
  tekst: string;
  linie: Miejsce[];
  /** Poza liniami nie ma ani jednej litery. */
  bezSlow: boolean;
}

/** Najbliższe akapity ze słowami: w tabeli między linią a słowem „podpis” bywają linie z sąsiednich kolumn. */
function sasiedzi(akapity: readonly Akapit[]): (Akapit | undefined)[] {
  let ostatni: Akapit | undefined;
  return akapity.map((a) => {
    const poprzedni = ostatni;
    if (!a.bezSlow) ostatni = a;
    return poprzedni;
  });
}

const opisujePodpis = (a: Akapit | undefined, wzor: RegExp) =>
  a !== undefined && a.linie.length === 0 && a.tekst.length <= NAJDLUZSZY_OPIS && wzor.test(a.tekst);

/** Czy linia jest miejscem na podpis, bo obok niej jest „podpis” (W-27 Z1). */
function naPodpis({ tekst, linie, bezSlow }: Akapit, i: number, obok: { przedtem?: Akapit; potem?: Akapit; nizej?: Akapit }): boolean {
  if (bezSlow) return opisujePodpis(obok.przedtem, PODPIS) || opisujePodpis(obok.potem, PODPIS);
  // Tylko akapit tuż pod spodem: „Cena: ____ zł” przed liniami na podpisy to zwykłe miejsce do uzupełnienia.
  if (opisujePodpis(obok.nizej, PODPIS_NA_POCZATKU)) return true;
  const nastepna = linie[i + 1];
  const przed = tekst.slice(linie[i - 1]?.koniec ?? 0, linie[i]!.start).slice(-NAJDLUZSZY_OPIS);
  const po = tekst.slice(linie[i]!.koniec, nastepna?.start).slice(0, NAJDLUZSZY_OPIS);
  // Tylko słowa tuż przed linią: „składają podpis pod umową zawartą dnia ____” to data.
  if (PODPIS.test(przed.trim().split(/\s+/).slice(-4).join(' '))) return true;
  // „Data: ____ Podpis: ____”: słowo za pierwszą linią opisuje drugą, chyba że pierwsza nie ma własnego opisu.
  const opisujeTe = !nastepna || !LITERA.test(przed) || /^\s*\(/.test(po);
  return opisujeTe && PODPIS_NA_POCZATKU.test(po);
}

/** Miejsca, których nikt nie uzupełnił, w kolejności dokumentu. Każdy element `akapity` to jeden akapit. */
export function znajdzNiedokonczone(akapity: readonly string[]): Polozenie[] {
  const opisane = akapity.map((tekst): Akapit => ({ tekst, linie: linie(tekst), bezSlow: !LITERA.test(tekst) }));
  const przedtem = sasiedzi(opisane);
  const potem = sasiedzi([...opisane].reverse()).reverse();
  return opisane.flatMap((akapit, nr) => {
    const wNawiasach = nawiasy(akapit.tekst);
    const obok = { przedtem: przedtem[nr], potem: potem[nr], nizej: opisane[nr + 1] };
    const reszta = [
      ...akapit.linie.filter((_, i) => !naPodpis(akapit, i, obok)),
      ...dopasowania(akapit.tekst, DO_UZUPELNIENIA),
    ];
    // „[do uzupełnienia]” i „[____]” to jedno miejsce: zostaje nawias, a to, co w nim jest, pomijamy.
    const wszystkie = [...wNawiasach, ...reszta].sort((a, b) => a.start - b.start || b.koniec - a.koniec);
    let koniec = 0;
    return wszystkie.flatMap((m): Polozenie[] => {
      if (m.start < koniec) return [];
      koniec = m.koniec;
      return [{ akapit: nr, start: m.start, dlugosc: m.koniec - m.start }];
    });
  });
}
