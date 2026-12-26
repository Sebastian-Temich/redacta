import type { Srodowisko } from '../../word/interfejs.ts';
import { BRAK_ZAMIENNIKA, proby, type Wynik } from './proby.ts';

/** Środowiska ze specyfikacji (W-01 i „Poza zakresem”). Każde bez próby ma wpis „niesprawdzone”. */
export const SRODOWISKA = [
  'Word na Macu',
  'Word w przeglądarce',
  'Word na Windows',
  'Office 2024',
  'Konto Personal lub Family',
] as const;

export function nazwaSrodowiska(s: Srodowisko): string {
  if (!s.wWordzie) return 'poza Wordem';
  const nazwy: Record<string, string> = {
    Mac: 'Word na Macu',
    OfficeOnline: 'Word w przeglądarce',
    PC: 'Word na Windows',
  };
  return nazwy[s.platforma] ?? `Word (${s.platforma || 'nieznana platforma'})`;
}

/** System i, dla Worda w przeglądarce, przeglądarka. Wersji macOS przeglądarki nie podają prawdziwie. */
export function opisSystemu(userAgent: string, platforma: string): string {
  const system = /Mac OS X/.test(userAgent) ? 'macOS' : /Windows/.test(userAgent) ? 'Windows' : 'inny system';
  if (platforma !== 'OfficeOnline') return system;
  const [, edge] = /Edg\/([\d.]+)/.exec(userAgent) ?? [];
  const [, firefox] = /Firefox\/([\d.]+)/.exec(userAgent) ?? [];
  const [, chrome] = /Chrome\/([\d.]+)/.exec(userAgent) ?? [];
  const [, safari] = /Version\/([\d.]+).*Safari/.exec(userAgent) ?? [];
  const przegladarka = edge
    ? `Edge ${edge}`
    : firefox
      ? `Firefox ${firefox}`
      : chrome
        ? `Chrome ${chrome}`
        : safari
          ? `Safari ${safari}`
          : 'inna przeglądarka';
  return `${system}, ${przegladarka}`;
}

const komorka = (t: string) => t.replaceAll('|', '\\|').replace(/\s+/g, ' ').trim();
const wiersz = (...pola: string[]) => `| ${pola.map((p) => komorka(p) || '-').join(' | ')} |`;

export interface OpisProby {
  srodowisko: Srodowisko;
  /** Wersja systemu wpisana przez osobę testującą. */
  system: string;
  wyniki: Record<string, Wynik>;
}

/** Tabela w Markdown do wklejenia w docs/07-realizacja/proba-word.md. */
export function tabelaWynikow({ srodowisko, system, wyniki }: OpisProby): string {
  const biezace = nazwaSrodowiska(srodowisko);
  const wersja = srodowisko.wersja ? `${srodowisko.wersja} (WordApi ${srodowisko.wordApi || 'brak'})` : '';
  const wiersze = proby.map((p) => {
    const w = wyniki[p.id] ?? { stan: 'niesprawdzone' };
    const zamiennik = w.stan === 'blad' ? (p.zamiennik ?? BRAK_ZAMIENNIKA) : '';
    const [wynik, szczegoly] =
      w.stan === 'dziala'
        ? ['działa', w.szczegoly]
        : w.stan === 'blad'
          ? ['błąd', `${w.kod}: ${w.szczegoly}`]
          : ['niesprawdzone', w.stan === 'potwierdz' ? 'czeka na odpowiedź osoby testującej' : ''];
    return wiersz(biezace, wersja, system, p.nazwa, wynik, szczegoly, zamiennik);
  });
  const pozostale = SRODOWISKA.filter((s) => s !== biezace).map((s) =>
    wiersz(s, '', '', 'wszystkie próby', 'niesprawdzone', '', ''),
  );
  return [
    wiersz('Środowisko', 'Wersja Worda', 'System', 'Próba', 'Wynik', 'Kod i szczegóły', 'Zamiennik'),
    '|---|---|---|---|---|---|---|',
    ...wiersze,
    ...pozostale,
  ].join('\n');
}
