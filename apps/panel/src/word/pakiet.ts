import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { BladWorda } from './interfejs.ts';

/** Limity rozpakowania (ADR-005): chronią panel przed plikiem, który po rozpakowaniu zająłby całą pamięć. */
export const LIMITY = { pakiet: 50 * 1024 * 1024, rozpakowane: 200 * 1024 * 1024, czesci: 5000 };

export const uszkodzony = () => new BladWorda('pakiet_uszkodzony', 'Pliku dokumentu nie da się odczytać.');
const zaDuzy = () => new BladWorda('pakiet_za_duzy', 'Dokument przekracza limit rozmiaru.');

function rozpakuj(pakiet: Uint8Array, limity: typeof LIMITY, tylkoXml: boolean): Record<string, Uint8Array> {
  if (pakiet.length > limity.pakiet) throw zaDuzy();
  let razem = 0;
  let czesci = 0;
  try {
    return unzipSync(pakiet, {
      // Rozmiary z nagłówków sprawdzamy przed rozpakowaniem; fflate nie zapisze więcej, niż podaje nagłówek.
      filter: ({ name, originalSize }) => {
        if (++czesci > limity.czesci) throw zaDuzy();
        if (tylkoXml && !/\.(xml|rels)$/i.test(name)) return false;
        razem += originalSize;
        if (razem > limity.rozpakowane) throw zaDuzy();
        return true;
      },
    });
  } catch (blad) {
    throw blad instanceof BladWorda ? blad : uszkodzony();
  }
}

export interface OtwartyPakiet {
  nazwy: string[];
  /** Tekst jednej części. Rozpakowuje tylko ją, więc uszkodzona część nie psuje odczytu pozostałych. */
  xml(nazwa: string): string;
}

/** Sprawdza limity całego pliku .docx, zanim cokolwiek rozpakuje. */
export function otworzPakiet(pakiet: Uint8Array, limity = LIMITY): OtwartyPakiet {
  if (pakiet.length > limity.pakiet) throw zaDuzy();
  const nazwy: string[] = [];
  let razem = 0;
  try {
    unzipSync(pakiet, {
      filter: ({ name, originalSize }) => {
        nazwy.push(name);
        if (/\.(xml|rels)$/i.test(name)) razem += originalSize;
        if (nazwy.length > limity.czesci || razem > limity.rozpakowane) throw zaDuzy();
        return false;
      },
    });
  } catch (blad) {
    throw blad instanceof BladWorda ? blad : uszkodzony();
  }
  return {
    nazwy,
    xml(nazwa) {
      let dane: Uint8Array | undefined;
      try {
        dane = unzipSync(pakiet, { filter: ({ name }) => name === nazwa })[nazwa];
      } catch {
        throw uszkodzony();
      }
      if (!dane) throw uszkodzony();
      return strFromU8(dane);
    },
  };
}

export const odkoduj = (t: string) =>
  t
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, n: string) =>
      String.fromCodePoint(/^x/i.test(n) ? parseInt(n.slice(1), 16) : Number(n)),
    )
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&');
const zakoduj = (t: string) => t.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

const ile = (xml: string, wzor: RegExp) => (xml.match(wzor) ?? []).length;

/** Nazwy części według rodzaju z [Content_Types].xml; Word w przeglądarce nazywa treść np. document2.xml. */
export function czesciRodzaju(typy: string, rodzaj: string): string[] {
  return [...typy.matchAll(/<Override\b[^>]*>/g)]
    .map(([wpis]) => wpis)
    .filter((wpis) => new RegExp(`ContentType="[^"]*[.]${rodzaj}(?:[.]main)?[+]xml"`).test(wpis))
    .flatMap((wpis) => /PartName="\/([^"]+)"/.exec(wpis)?.[1] ?? []);
}

export interface CzescPominieta {
  nazwa: string;
  liczba: number;
}

export interface OpisPakietu {
  tabele: number;
  /** Części, których nie ma w tekście czytanym przez Office.js. */
  pominiete: CzescPominieta[];
}

/** Sprawdza plik .docx i wymienia części, których odczyt tekstu nie obejmuje. */
export function opiszPakiet(pakiet: Uint8Array, limity = LIMITY): OpisPakietu {
  const pliki = rozpakuj(pakiet, limity, true);
  const xml = (nazwa: string) => (pliki[nazwa] ? strFromU8(pliki[nazwa]) : '');
  const typy = xml('[Content_Types].xml');
  const [glowna] = czesciRodzaju(typy, 'document');
  const tresc = glowna ? xml(glowna) : '';
  if (!tresc) throw uszkodzony();

  const teksty = (rodzaj: string) => czesciRodzaju(typy, rodzaj).map(xml);
  const zTekstem = (rodzaj: string) => teksty(rodzaj).filter((x) => /<w:t[ >]/.test(x)).length;
  // Separatory są w każdym pliku z przypisami i mają atrybut w:type.
  const przypisy = (rodzaj: string, znacznik: string) =>
    teksty(rodzaj).reduce((n, x) => n + ile(x, new RegExp(`<w:${znacznik} (?![^>]*w:type=)`, 'g')), 0);

  // Pole tekstowe jest zapisane dwa razy: w mc:Choice i zapasowo w mc:Fallback.
  const bezKopii = tresc.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '');
  const metadane = xml('docProps/core.xml');
  const pominiete: CzescPominieta[] = [
    { nazwa: 'nagłówki', liczba: zTekstem('header') },
    { nazwa: 'stopki', liczba: zTekstem('footer') },
    { nazwa: 'przypisy dolne', liczba: przypisy('footnotes', 'footnote') },
    { nazwa: 'przypisy końcowe', liczba: przypisy('endnotes', 'endnote') },
    { nazwa: 'komentarze', liczba: teksty('comments').reduce((n, x) => n + ile(x, /<w:comment /g), 0) },
    { nazwa: 'pola tekstowe', liczba: ile(bezKopii, /<w:txbxContent[ >]/g) },
    { nazwa: 'śledzone zmiany', liczba: ile(bezKopii, /<w:(ins|del|moveFrom|moveTo) /g) },
    { nazwa: 'ukryty tekst', liczba: ile(bezKopii, /<w:vanish(\/>| (?!w:val="(0|false)")[^>]*>)/g) },
    { nazwa: 'obrazy', liczba: ile(bezKopii, /<pic:pic[ >]/g) },
    { nazwa: 'osadzone pliki', liczba: ile(bezKopii, /<o:OLEObject /g) },
    { nazwa: 'metadane (autor, tytuł)', liczba: ile(metadane, /<(dc:creator|dc:title|cp:lastModifiedBy)>[^<]/g) },
  ];
  return { tabele: ile(bezKopii, /<w:tbl>/g), pominiete: pominiete.filter((p) => p.liczba > 0) };
}

/** Tekst akapitów głównej treści. */
export function akapityPakietu(pakiet: Uint8Array): string[] {
  const pliki = rozpakuj(pakiet, LIMITY, true);
  const typy = pliki['[Content_Types].xml'];
  const [glowna] = typy ? czesciRodzaju(strFromU8(typy), 'document') : [];
  const tresc = glowna && pliki[glowna];
  if (!tresc) throw uszkodzony();
  return strFromU8(tresc)
    .replace(/<w:txbxContent>[\s\S]*?<\/w:txbxContent>/g, '')
    .split('</w:p>')
    .slice(0, -1)
    .map((a) => [...a.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => odkoduj(m[1] ?? '')).join(''));
}

/** Zamienia teksty w jednym akapicie, także gdy Word podzielił je na kilka fragmentów. */
function zamienWFragmentach(fragmenty: string[], pary: [string, string][]): string[] {
  const wynik = [...fragmenty];
  for (const [z, na] of pary) {
    for (let od = 0; ; ) {
      const start = wynik.join('').indexOf(z, od);
      if (start < 0) break;
      const koniec = start + z.length;
      let pozycja = 0;
      let wstawione = false;
      for (const [i, f] of wynik.entries()) {
        const a = Math.max(start - pozycja, 0);
        const b = Math.min(koniec - pozycja, f.length);
        pozycja += f.length;
        if (a >= b) continue;
        wynik[i] = f.slice(0, a) + (wstawione ? '' : na) + f.slice(b);
        wstawione = true;
      }
      od = start + na.length;
    }
  }
  return wynik;
}

/** Kopia pliku .docx z zamienionymi tekstami w treści, nagłówkach, stopkach, przypisach i komentarzach. */
export function zamienWPakiecie(pakiet: Uint8Array, pary: [z: string, na: string][]): Uint8Array {
  const pliki = rozpakuj(pakiet, LIMITY, false);
  for (const [nazwa, dane] of Object.entries(pliki)) {
    if (!/^word\/[^/]+\.xml$/.test(nazwa)) continue;
    const xml = strFromU8(dane);
    const kawalki = xml.split(/(<w:t(?: [^>]*)?>[^<]*<\/w:t>|<w:p[ >]|<\/w:p>)/);
    let grupa: number[] = [];
    let zmieniono = false;
    const zamknijGrupe = () => {
      const przed = grupa.map((i) => odkoduj((kawalki[i] ?? '').replace(/<[^>]*>/g, '')));
      zamienWFragmentach(przed, pary).forEach((tekst, n) => {
        const i = grupa[n];
        if (i === undefined || tekst === przed[n]) return;
        kawalki[i] = `<w:t xml:space="preserve">${zakoduj(tekst)}</w:t>`;
        zmieniono = true;
      });
      grupa = [];
    };
    kawalki.forEach((k, i) => {
      if (k.startsWith('<w:t>') || k.startsWith('<w:t ')) grupa.push(i);
      else if (/^<\/?w:p[ >]/.test(k)) zamknijGrupe();
    });
    zamknijGrupe();
    if (zmieniono) pliki[nazwa] = strToU8(kawalki.join(''));
  }
  return zipSync(pliki);
}
