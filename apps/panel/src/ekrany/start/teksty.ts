import type { Czesc, Pominiete } from '../../odczyt/dokument.ts';
import { TEKSTY_WYNIKU } from '../wyniki/teksty.ts';

/** Treść ekranu startowego z karty W-07 i makiety `Panel.dc.html`. */
export const TEKSTY_STARTU = {
  tytul: 'Co sprawdzić w tym dokumencie?',
  wybor: 'Wybierz listę kontrolną.',
  listy: 'Listy kontrolne',
  wkrotce: 'Wkrótce',
  czegoNieTytul: 'Czego nie sprawdzimy',
  sprawdzDokument: 'Sprawdź dokument',
  sprawdzZaznaczenie: 'Sprawdź zaznaczenie',
  /** Karta W-22, błąd po naszej stronie. To sprawdzenie się nie liczy. */
  polaczenie: 'Nie udało się połączyć z serwisem. Spróbuj ponownie za chwilę.',
  /** Karta W-20, ekran po zalogowaniu. */
  lokalnie: 'Dokument zostaje na Twoim komputerze.',
  czytamy: 'Czytamy dokument…',
  /** Karta W-08, w trakcie. */
  szukamy: 'Szukamy zapisów…',
  pusty: 'Ten dokument jest pusty. Otwórz umowę albo wklej tekst.',
  blad: 'Nie udało się odczytać dokumentu. Zapisz go, otwórz ponownie i spróbuj jeszcze raz.',
  za_dlugi: 'Dokument jest za długi. Sprawdzamy do 60 stron. Zaznacz fragment i wybierz „Sprawdź zaznaczenie”.',
  za_krotkie_zaznaczenie: 'Zaznacz dłuższy fragment.',
  wybierz: 'Wybierz listę.',
  listaPozaLicencja: TEKSTY_WYNIKU.listaPozaLicencja,
  niePasuje: 'Ten dokument nie wygląda na umowę powierzenia. Możesz sprawdzić go mimo to.',
  /** Karta W-08, błąd odczytu reguł. */
  bladList: 'Nie udało się wczytać listy. Spróbuj ponownie.',
  czegoNie: 'Śledzonych zmian, pól tekstowych, tekstu ukrytego i załączników. Ostrzeżemy, jeśli dokument je zawiera.',
} as const;

/** Podsumowanie dostępu na dole ekranu. */
export const TEKSTY_PLANU = {
  organizacja: 'Organizacja', jednostka: 'Jednostka', plan: 'Plan', waznyDo: 'Ważny do',
  plany: { pokazowy: 'Dostęp pokazowy', organizacja: 'Licencja organizacji', demo: 'Tryb demo' },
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

/** Ostrzeżenie o częściach poza sprawdzeniem, przed nim albo przy wyniku; `undefined`, gdy ich nie ma (W-07/R2). */
export function ostrzezenie(p: Pominiete, przyWyniku = false): { tytul: string; tresc: string } | undefined {
  if (p.nieodroznione) {
    return {
      tytul: 'Sprawdziliśmy tylko zaznaczenie',
      tresc: 'Tekst wstawiony w śledzonych zmianach i tekst ukryty w zaznaczeniu też mógł zostać sprawdzony.',
    };
  }
  const nieSprawdzimy = przyWyniku ? 'Nie sprawdziliśmy' : 'Nie sprawdzimy';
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
    return uszkodzone ? { tytul: `${nieSprawdzimy} całego dokumentu`, tresc: uszkodzone } : undefined;
  }
  const zatwierdz = p.zmiany
    ? `Zatwierdź ${rodzaje.length > 1 ? 'zmiany' : 'je'} na karcie „Recenzja” ${przyWyniku ? 'i sprawdź dokument ponownie' : 'albo sprawdź dokument bez nich'}.`
    : '';
  return {
    tytul: `Ten dokument ma ${wyliczenie(rodzaje)}`,
    tresc: [`${nieSprawdzimy} ich treści.`, zatwierdz, uszkodzone].filter(Boolean).join(' '),
  };
}
