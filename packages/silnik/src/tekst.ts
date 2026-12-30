/** Ujednolicony tekst razem z miejscem każdego znaku w oryginale. */
export interface Ujednolicony {
  tekst: string;
  /** Dla każdego znaku `tekst`: początek i koniec odpowiadającego fragmentu oryginału. */
  poczatki: number[];
  konce: number[];
  /** Czy znak należy do słowa (litera albo cyfra). */
  slowo: boolean[];
}

const SLOWO = /^[\p{L}\p{N}\p{M}]/u;
const NIEWIDOCZNY = /^\p{Cf}/u;
const ODSTEP = /^[\s\p{Cc}]/u;
const MYSLNIK = /^[\p{Pd}\u2212]/u;
const CUDZYSLOW = /^[\u201C-\u201F\u00AB\u00BB\u2033]/u;
const APOSTROF = /^[\u2018-\u201B\u2039\u203A\u2032\u00B4`]/u;
/** Kody, którymi Word oddaje w tekście twardy łącznik i miękki dywiz. */
const LACZNIK_WORDA = 0x1e;
const DYWIZ_WORDA = 0x1f;

function zamien(znak: string): string {
  const kod = znak.charCodeAt(0);
  if (kod === DYWIZ_WORDA || NIEWIDOCZNY.test(znak)) return '';
  if (kod === LACZNIK_WORDA || MYSLNIK.test(znak)) return '-';
  if (ODSTEP.test(znak)) return ' ';
  if (CUDZYSLOW.test(znak)) return '"';
  if (APOSTROF.test(znak)) return "'";
  return znak.normalize('NFC').toLowerCase();
}

/**
 * Dwie frazy z tym samym kluczem to dla silnika jedna fraza. Schemat list w packages/kontrakt importuje tę funkcję
 * wprost z tego pliku, żeby powtórzenia liczył tak samo, dlatego plik nie może mieć zależności.
 */
export const kluczFrazy = (fraza: string) => ujednolic(fraza.trim()).tekst;

/**
 * Jednakowa wielkość liter, pojedyncze spacje, jeden rodzaj myślnika i cudzysłowu, bez znaków niewidocznych.
 * Litera i jej osobno zapisany znak diakrytyczny („z” + kropka) to jeden znak.
 */
export function ujednolic(oryginal: string): Ujednolicony {
  const wynik: Ujednolicony = { tekst: '', poczatki: [], konce: [], slowo: [] };
  let poprzedni = '';
  for (const { 0: znak, index } of oryginal.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
    const nowy = zamien(znak);
    if (!nowy) continue;
    const koniec = index + znak.length;
    if (nowy === ' ' && poprzedni === ' ') {
      wynik.konce[wynik.konce.length - 1] = koniec;
      continue;
    }
    const slowo = SLOWO.test(nowy);
    for (let i = 0; i < nowy.length; i++) {
      wynik.poczatki.push(index);
      wynik.konce.push(koniec);
      wynik.slowo.push(slowo);
    }
    wynik.tekst += nowy;
    poprzedni = nowy;
  }
  return wynik;
}
