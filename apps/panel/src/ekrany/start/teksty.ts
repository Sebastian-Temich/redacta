import type { Czesc, Pominiete } from '../../odczyt/dokument.ts';

/** Treść ekranu startowego z karty W-07 i makiety `Panel.dc.html`. */
export const TEKSTY_STARTU = {
  czytamy: 'Czytamy dokument…',
  pusty: 'Ten dokument jest pusty. Otwórz umowę albo wklej tekst.',
  blad: 'Nie udało się odczytać dokumentu. Zapisz go, otwórz ponownie i spróbuj jeszcze raz.',
  za_dlugi: 'Dokument jest za długi. Sprawdzamy do 60 stron. Zaznacz fragment i wybierz „Sprawdź zaznaczenie”.',
  za_krotkie_zaznaczenie: 'Zaznacz dłuższy fragment.',
  wybierz: 'Wybierz listę.',
  niePasuje: 'Ten dokument nie wygląda na umowę powierzenia. Możesz sprawdzić go mimo to.',
  /** Karta W-08, błąd odczytu reguł. */
  bladList: 'Nie udało się wczytać listy. Spróbuj ponownie.',
  czegoNie: 'Śledzonych zmian, pól tekstowych, tekstu ukrytego i załączników. Ostrzeżemy, jeśli dokument je zawiera.',
} as const;

/** W-06: wycofanie jedynej wersji. */
export const bezWersji = (nazwa: string) =>
  `Lista „${nazwa}” jest teraz niedostępna, bo żadna jej wersja nie obowiązuje. Wróci po publikacji nowej wersji.`;

const LICZBA = new Intl.PluralRules('pl');
export const liczbaPunktow = (n: number) =>
  `${n} ${{ one: 'punkt', few: 'punkty' }[LICZBA.select(n) as 'one' | 'few'] ?? 'punktów'}`;

const NAZWY_CZESCI: Record<Czesc, string> = {
  tresc: 'style dokumentu',
  tabela: 'tabele',
  naglowek: 'nagłówki',
  stopka: 'stopki',
  przypis: 'przypisy dolne',
  przypis_koncowy: 'przypisy końcowe',
  komentarz: 'komentarze',
  link: 'linki',
  wlasciwosci: 'właściwości pliku',
  zaznaczenie: 'zaznaczenie',
};

const wyliczenie = (nazwy: string[]) =>
  nazwy.length < 2 ? nazwy.join('') : `${nazwy.slice(0, -1).join(', ')} i ${nazwy.at(-1)}`;

/** Ostrzeżenie o częściach poza sprawdzeniem; `undefined`, gdy ich nie ma (W-07/R2). */
export function ostrzezenie(p: Pominiete): { tytul: string; tresc: string } | undefined {
  const rodzaje = [
    p.zmiany && 'śledzone zmiany',
    p.pola && 'pola tekstowe',
    p.ukryty && 'ukryty tekst',
    p.zalaczniki && 'załączniki',
  ].filter((n) => typeof n === 'string');
  const uszkodzone = p.nieodczytane.length
    ? `Nie udało się odczytać: ${wyliczenie(p.nieodczytane.map((c) => NAZWY_CZESCI[c]))}.`
    : '';
  if (rodzaje.length === 0) {
    return uszkodzone ? { tytul: 'Nie sprawdzimy całego dokumentu', tresc: uszkodzone } : undefined;
  }
  const zatwierdz = p.zmiany
    ? `Zatwierdź ${rodzaje.length > 1 ? 'zmiany' : 'je'} na karcie „Recenzja” albo sprawdź dokument bez nich.`
    : '';
  return {
    tytul: `Ten dokument ma ${wyliczenie(rodzaje)}`,
    tresc: ['Nie sprawdzimy ich treści.', zatwierdz, uszkodzone].filter(Boolean).join(' '),
  };
}
