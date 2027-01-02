/**
 * Tekst i ostrzeżenia z pliku .docx otwartego dokumentu (W-07, ADR-005). Tekst bierzemy z pliku, a nie z akapitów
 * Office.js, bo tylko plik pokazuje, co jest śledzoną zmianą albo ukrytym tekstem, i ma stopki, przypisy i komentarze.
 */
import { LIMIT_ZNAKOW_DOKUMENTU } from '@redacta/kontrakt';
import { czesciRodzaju, LIMITY, odkoduj, otworzPakiet, uszkodzony } from '../word/pakiet.ts';

export type Czesc =
  | 'tresc' | 'tabela' | 'naglowek' | 'stopka' | 'przypis' | 'przypis_koncowy' | 'komentarz' | 'link' | 'wlasciwosci'
  | 'zaznaczenie';

export interface Fragment {
  tekst: string;
  czesc: Czesc;
  /** Część pliku .docx, np. word/footer1.xml; pusta dla zaznaczenia. */
  plik: string;
  /** Numer akapitu w tej części od 0, razem z pustymi, bez akapitów w polach tekstowych. */
  akapit: number;
}

/** Czego nie sprawdzimy: liczba miejsc każdego rodzaju (W-07/R2). */
export interface Pominiete {
  zmiany: number;
  pola: number;
  ukryty: number;
  zalaczniki: number;
  /** Uszkodzone części pliku. */
  nieodczytane: Czesc[];
  /** Zaznaczenie: Word nie mówi, który tekst jest wstawiony w śledzonej zmianie albo ukryty, więc mógł być sprawdzony. */
  nieodroznione?: true;
}

export interface Odczyt {
  fragmenty: Fragment[];
  pominiete: Pominiete;
  /**
   * Ten sam tekst razem ze wstawionym w śledzonych zmianach, bez usuniętego; tylko gdy dokument ma wstawienia. Służy
   * wyłącznie niedokończonym miejscom: zapis z nawiasem, który wstawiła Redacta, jest śledzoną zmianą (W-27/K2).
   */
  zeWstawionymi?: Fragment[];
}

const brakPominietych = (): Pominiete => ({ zmiany: 0, pola: 0, ukryty: 0, zalaczniki: 0, nieodczytane: [] });

const atrybut = (znacznik: string, nazwa: string) => new RegExp(`\\s${nazwa}="([^"]*)"`).exec(znacznik)?.[1];
/** Właściwość bez wartości jest włączona, np. `<w:vanish/>`. */
const wlaczona = (znacznik: string) => !/^(0|false|off)$/.test(atrybut(znacznik, 'w:val') ?? '');

/**
 * Przechodzi przez XML raz, od początku do końca, więc czas rośnie z rozmiarem także przy uszkodzonym pliku.
 * Niedomknięty albo źle domknięty znacznik to uszkodzona część.
 */
function przejdz(
  xml: string,
  zdarzenia: { otwarcie(nazwa: string, znacznik: string, pusty: boolean): void; zamkniecie(nazwa: string): void; tekst(t: string): void },
) {
  const otwarte: string[] = [];
  let koniec = 0;
  let elementy = 0;
  for (let start = xml.indexOf('<'); start >= 0; start = xml.indexOf('<', koniec)) {
    if (start > koniec && otwarte.length > 0) zdarzenia.tekst(xml.slice(koniec, start));
    const zamkniecie = xml.indexOf('>', start);
    if (zamkniecie < 0) throw uszkodzony();
    const znacznik = xml.slice(start, zamkniecie + 1);
    koniec = zamkniecie + 1;
    if (znacznik[1] === '?' || znacznik[1] === '!') continue;
    if (znacznik[1] === '/') {
      const nazwa = znacznik.slice(2, -1).trim();
      if (otwarte.pop() !== nazwa) throw uszkodzony();
      zdarzenia.zamkniecie(nazwa);
      continue;
    }
    const nazwa = /^<([^\s/<>]+)/.exec(znacznik)?.[1];
    if (!nazwa) throw uszkodzony();
    const pusty = znacznik.endsWith('/>');
    elementy += 1;
    if (!pusty) otwarte.push(nazwa);
    zdarzenia.otwarcie(nazwa, znacznik, pusty);
  }
  if (otwarte.length > 0 || elementy === 0) throw uszkodzony();
}

/** Style, które ukrywają tekst, także przez styl, na którym się opierają. */
function styleUkryte(xml: string): Set<string> {
  const style = new Map<string, { ukryty?: boolean; na?: string }>();
  let biezacy: { ukryty?: boolean; na?: string } = {};
  przejdz(xml, {
    otwarcie(nazwa, znacznik) {
      if (nazwa === 'w:style') style.set(atrybut(znacznik, 'w:styleId') ?? '', (biezacy = {}));
      else if (nazwa === 'w:vanish') biezacy.ukryty = wlaczona(znacznik);
      else if (nazwa === 'w:basedOn') biezacy.na = atrybut(znacznik, 'w:val') ?? '';
    },
    zamkniecie() {},
    tekst() {},
  });
  const ukryte = new Set<string>();
  for (const id of style.keys()) {
    const odwiedzone = new Set<string>();
    for (let s: string | undefined = id; s !== undefined && !odwiedzone.has(s); s = style.get(s)?.na) {
      odwiedzone.add(s);
      const { ukryty } = style.get(s) ?? {};
      if (ukryty) ukryte.add(id);
      if (ukryty !== undefined) break;
    }
  }
  return ukryte;
}

const ZMIANY = new Set(['w:ins', 'w:del', 'w:moveFrom', 'w:moveTo', 'w:cellIns', 'w:cellDel', 'w:cellMerge']);
/** Zmiany, po których przyjęciu tekstu nie ma. */
const USUNIECIA = new Set(['w:del', 'w:moveFrom']);
const ZNAKI: Record<string, string> = {
  'w:tab': '\t', 'w:br': '\n', 'w:cr': '\n', 'w:noBreakHyphen': '\u2011', 'w:softHyphen': '\u00AD',
};

/** Akapity jednej części. Pomijane miejsca dolicza do `pominiete`. */
function czytajCzesc(xml: string, ukryteStyle: Set<string>, pominiete: Pominiete) {
  const akapity: { tekst: string; zeWstawionymi: string; wTabeli: boolean }[] = [];
  const linki: string[] = [];
  /** Ile razy jesteśmy teraz wewnątrz danego elementu. */
  const w = { zapas: 0, pole: 0, zmiana: 0, dawne: 0, tabela: 0, wlasciwosci: 0, tekst: 0, polecenie: 0 };
  const licznik = (nazwa: string): keyof typeof w | undefined => {
    if (nazwa === 'mc:Fallback') return 'zapas';
    if (nazwa === 'w:txbxContent') return 'pole';
    if (ZMIANY.has(nazwa)) return 'zmiana';
    // Poprzedni wygląd tekstu, zapamiętany przy śledzonej zmianie formatowania.
    if (/^w:\w+Change$/.test(nazwa)) return 'dawne';
    if (nazwa === 'w:tbl') return 'tabela';
    if (nazwa === 'w:rPr' || nazwa === 'w:pPr') return 'wlasciwosci';
    if (nazwa === 'w:t') return 'tekst';
    if (nazwa === 'w:instrText') return 'polecenie';
    return undefined;
  };
  let usuniecia = 0;
  let wBiegu = false;
  let ukrytyBieg: boolean | undefined;
  let ukrytyStyl = false;
  let ukrytyAkapit = false;
  let polecenie = '';

  const dopisz = (t: string) => {
    const biezacy = akapity.at(-1);
    if (!biezacy || w.pole || usuniecia) return;
    if (ukrytyBieg ?? (ukrytyStyl || ukrytyAkapit)) {
      if (t.trim() && !w.zmiana) pominiete.ukryty += 1;
      return;
    }
    biezacy.zeWstawionymi += t;
    if (!w.zmiana) biezacy.tekst += t;
  };

  przejdz(xml, {
    otwarcie(nazwa, znacznik, pusty) {
      const l = licznik(nazwa);
      if (l && !pusty) w[l] += 1;
      if (USUNIECIA.has(nazwa) && !pusty) usuniecia += 1;
      if (w.zapas || w.dawne) return;
      if (l === 'zmiana') pominiete.zmiany += 1;
      else if (l === 'pole' || nazwa === 'dgm:relIds') pominiete.pola += 1;
      if (w.pole) return;
      switch (nazwa) {
        case 'w:p':
          akapity.push({ tekst: '', zeWstawionymi: '', wTabeli: w.tabela > 0 });
          ukrytyAkapit = false;
          break;
        case 'w:pStyle':
          ukrytyAkapit = ukryteStyle.has(atrybut(znacznik, 'w:val') ?? '');
          break;
        case 'w:r':
          wBiegu = !pusty;
          ukrytyBieg = undefined;
          ukrytyStyl = false;
          break;
        case 'w:rStyle':
          if (wBiegu) ukrytyStyl = ukryteStyle.has(atrybut(znacznik, 'w:val') ?? '');
          break;
        case 'w:vanish':
          if (wBiegu) ukrytyBieg = wlaczona(znacznik);
          break;
        default:
          if (wBiegu && !w.wlasciwosci && ZNAKI[nazwa]) dopisz(ZNAKI[nazwa]);
      }
    },
    zamkniecie(nazwa) {
      const l = licznik(nazwa);
      if (l) w[l] -= 1;
      if (USUNIECIA.has(nazwa)) usuniecia -= 1;
      if (w.zapas || w.dawne || w.pole) return;
      if (nazwa === 'w:r') wBiegu = false;
      if (nazwa === 'w:p') {
        for (const [, adres] of polecenie.matchAll(/HYPERLINK\s+"([^"]+)"/g)) linki.push(adres!);
        polecenie = '';
      }
    },
    tekst(t) {
      if (w.zapas || w.dawne || w.pole) return;
      if (w.tekst) dopisz(odkoduj(t));
      else if (w.polecenie && !w.zmiana) polecenie += odkoduj(t);
    },
  });
  return { akapity, linki };
}

const CZESCI: [rodzaj: string, czesc: Czesc][] = [
  ['header', 'naglowek'], ['footer', 'stopka'], ['footnotes', 'przypis'], ['endnotes', 'przypis_koncowy'],
  ['comments', 'komentarz'],
];
const WLASCIWOSCI: [plik: string, pola: RegExp][] = [
  [
    'docProps/core.xml',
    /<(?:dc:title|dc:subject|dc:creator|dc:description|cp:keywords|cp:category|cp:lastModifiedBy|cp:contentStatus)(?:\s[^>]*)?>([^<]+)</g,
  ],
  ['docProps/app.xml', /<(?:Company|Manager)>([^<]+)</g],
  ['docProps/custom.xml', /<vt:lpwstr>([^<]+)</g],
];

/** Czyta cały dokument. Uszkodzona część trafia do ostrzeżenia, a uszkodzona główna treść kończy odczyt błędem. */
export function czytajPakiet(pakiet: Uint8Array, limity = LIMITY): Odczyt {
  const { nazwy, xml } = otworzPakiet(pakiet, limity);
  const istnieje = new Set(nazwy);
  const typy = xml('[Content_Types].xml');
  const glowna = ['document', 'macroEnabled', 'template', 'macroEnabledTemplate'].flatMap((r) => czesciRodzaju(typy, r))[0];
  if (!glowna) throw uszkodzony();

  const fragmenty: Fragment[] = [];
  const zeWstawionymi: Fragment[] = [];
  let saWstawione = false;
  const pominiete = brakPominietych();
  const dodaj = (tekst: string, czesc: Czesc, plik: string, akapit: number) => {
    if (tekst.trim()) fragmenty.push({ tekst, czesc, plik, akapit });
  };
  /** Uszkodzoną część zapisuje w ostrzeżeniu zamiast przerywać odczyt. */
  const ostroznie = (czesc: Czesc, praca: () => void) => {
    try {
      praca();
    } catch {
      if (!pominiete.nieodczytane.includes(czesc)) pominiete.nieodczytane.push(czesc);
    }
  };

  let ukryteStyle = new Set<string>();
  ostroznie('tresc', () => {
    for (const plik of czesciRodzaju(typy, 'styles')) ukryteStyle = styleUkryte(xml(plik));
  });

  const linki: [adres: string, plik: string][] = [];
  const czytaj = (plik: string, czesc: Czesc) => {
    // Liczniki doliczamy dopiero po całej części, żeby uszkodzona nie zostawiła połowy.
    const nowe = brakPominietych();
    const wynik = czytajCzesc(xml(plik), ukryteStyle, nowe);
    for (const k of ['zmiany', 'pola', 'ukryty'] as const) pominiete[k] += nowe[k];
    wynik.akapity.forEach((a, akapit) => {
      const miejsce = { czesc: czesc === 'tresc' && a.wTabeli ? 'tabela' as const : czesc, plik, akapit };
      dodaj(a.tekst, miejsce.czesc, plik, akapit);
      if (a.zeWstawionymi.trim()) zeWstawionymi.push({ tekst: a.zeWstawionymi, ...miejsce });
      saWstawione ||= a.zeWstawionymi !== a.tekst;
    });
    linki.push(...wynik.linki.map((adres): [string, string] => [adres, plik]));

    const powiazania = plik.replace(/([^/]+)$/, '_rels/$1.rels');
    if (!istnieje.has(powiazania)) return;
    ostroznie('link', () =>
      przejdz(xml(powiazania), {
        otwarcie(nazwa, znacznik) {
          if (nazwa !== 'Relationship') return;
          const typ = atrybut(znacznik, 'Type') ?? '';
          if (/\/(oleObject|package|aFChunk)$/.test(typ)) pominiete.zalaczniki += 1;
          if (typ.endsWith('/hyperlink') && atrybut(znacznik, 'TargetMode') === 'External') {
            linki.push([odkoduj(atrybut(znacznik, 'Target') ?? ''), plik]);
          }
        },
        zamkniecie() {},
        tekst() {},
      }),
    );
  };

  czytaj(glowna, 'tresc');
  for (const [rodzaj, czesc] of CZESCI) {
    for (const plik of czesciRodzaju(typy, rodzaj)) ostroznie(czesc, () => czytaj(plik, czesc));
  }
  linki.forEach(([adres, plik], i) => dodaj(adres, 'link', plik, i));
  for (const [plik, pola] of WLASCIWOSCI) {
    if (!istnieje.has(plik)) continue;
    ostroznie('wlasciwosci', () => [...xml(plik).matchAll(pola)].forEach((m, i) => dodaj(odkoduj(m[1]!), 'wlasciwosci', plik, i)));
  }
  return { fragmenty, pominiete, ...(saWstawione ? { zeWstawionymi } : {}) };
}

/** Zaznaczony tekst; Word rozdziela akapity znakiem \r albo \n, a komórki tabeli znakiem 0x07. */
export const czytajZaznaczenie = (tekst: string): Odczyt => ({
  fragmenty: tekst
    .split('\u0007').join('\n')
    .split(/[\r\n\v]+/)
    .filter((t) => t.trim())
    .map((t, akapit) => ({ tekst: t, czesc: 'zaznaczenie', plik: '', akapit })),
  pominiete: { ...brakPominietych(), nieodroznione: true },
});

export const liczZnaki = ({ fragmenty }: Odczyt) => fragmenty.reduce((n, f) => n + f.tekst.length, 0);

/** Same właściwości pliku, np. autor, to nadal pusty dokument. */
export function ocen(odczyt: Odczyt): 'pusty' | 'za_dlugi' | 'gotowy' {
  if (!odczyt.fragmenty.some((f) => f.czesc !== 'wlasciwosci')) return 'pusty';
  return liczZnaki(odczyt) > LIMIT_ZNAKOW_DOKUMENTU ? 'za_dlugi' : 'gotowy';
}
