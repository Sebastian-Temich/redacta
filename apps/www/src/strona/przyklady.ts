/**
 * Dane i stany przykładów na stronie głównej (W-16/K2). Z tych samych funkcji korzysta HTML przy budowaniu
 * (pierwszy widok, także bez skryptów) i skrypt `uruchom.ts` po kliknięciu. Osoby, firmy i numery są zmyślone.
 */
export const DANE = [
  { klucz: 'osoba', wartosc: 'Jan Testowy', etykieta: 'OSOBA_1', usunieta: 'dane osoby', rodzaj: 'osoba' },
  { klucz: 'adres', wartosc: 'ul. Wzorcowa 1, 00-000 Przykładowo', etykieta: 'ADRES_1', usunieta: 'adres', rodzaj: 'adres' },
  { klucz: 'pesel', wartosc: '00000000000', etykieta: 'PESEL_1', usunieta: 'numer', rodzaj: 'PESEL' },
  { klucz: 'firma', wartosc: 'Przykładowe Systemy sp. z o.o.', etykieta: 'FIRMA_1', usunieta: 'nazwa firmy', rodzaj: 'firma' },
  { klucz: 'nip', wartosc: '123-456-32-18', etykieta: 'NIP_1', usunieta: 'numer', rodzaj: 'NIP' },
  { klucz: 'konto', wartosc: '00 0000 0000 0000 0000 0000 0000', etykieta: 'KONTO_1', usunieta: 'numer konta', rodzaj: 'konto firmy' },
  { klucz: 'telefon', wartosc: '32 000 00 00', etykieta: 'TELEFON_1', usunieta: 'telefon', rodzaj: 'telefon' },
] as const;

export type KluczDanej = (typeof DANE)[number]['klucz'];
export type Wersja = 'oryginal' | 'ai' | 'publikacja';

export interface StanAnonimizacji {
  wersja: Wersja;
  /** Dane, które gość odznaczył, więc zostają w kopii. */
  zostaja: ReadonlySet<KluczDanej>;
}

export const POCZATEK_ANONIMIZACJI: StanAnonimizacji = { wersja: 'ai', zostaja: new Set() };

export function widokDanej(klucz: KluczDanej, { wersja, zostaja }: StanAnonimizacji) {
  const dana = DANE.find((d) => d.klucz === klucz)!;
  if (wersja === 'oryginal') return { tekst: dana.wartosc, postac: 'zaznaczona' };
  if (zostaja.has(klucz)) return { tekst: dana.wartosc, postac: 'zwykla' };
  return wersja === 'ai' ? { tekst: dana.etykieta, postac: 'etykieta' } : { tekst: dana.usunieta, postac: 'usunieta' };
}

/** Odznaczenie danej w oryginale od razu pokazuje kopię do AI, bo w oryginale nic by się nie zmieniło. */
export function przelaczDana({ wersja, zostaja }: StanAnonimizacji, klucz: KluczDanej): StanAnonimizacji {
  const nowe = new Set(zostaja);
  if (!nowe.delete(klucz)) nowe.add(klucz);
  return { wersja: wersja === 'oryginal' ? 'ai' : wersja, zostaja: nowe };
}

export const licznikDanych = ({ zostaja }: StanAnonimizacji) => `Do ukrycia: ${DANE.length - zostaja.size} z ${DANE.length}`;

export const OPISY_WERSJI: Record<Wersja, { przycisk: string; tytul: string; tekst: string }> = {
  oryginal: {
    przycisk: 'Oryginał',
    tytul: 'Dane znalezione w dokumencie',
    tekst: 'Żółtym kolorem zaznaczono dane osób i firm, które możesz ukryć.',
  },
  ai: {
    przycisk: 'Kopia do AI',
    tytul: 'Kopia do pracy z AI',
    tekst: 'Każda dana ma swoją etykietę, więc AI rozumie, kto jest kim. Po pracy przywrócisz dane jednym kliknięciem.',
  },
  publikacja: {
    przycisk: 'Kopia do publikacji',
    tytul: 'Kopia do publikacji',
    tekst:
      'Dane znikają z kopii na stałe i nie da się ich przywrócić. Taka wersja nadaje się do BIP lub na stronę. Przejrzyj ją przed publikacją.',
  },
};

/** Krótki pokaz obok nagłówka strony. */
export const OPISY_POKAZU = {
  widoczne: {
    stan: 'Znalezione dane: 5',
    tekst: 'W tekście są dane osoby i firmy. Ukryj je, zanim przekażesz dokument dalej.',
    przycisk: 'Ukryj dane',
  },
  ukryte: {
    stan: 'Dane ukryte',
    tekst: 'Dane zastąpiły etykiety. Możesz użyć tekstu w narzędziu AI, a potem przywrócić dane.',
    przycisk: 'Przywróć dane',
  },
};

export interface Wynik {
  id: 'usun' | 'podwykonawcy' | 'naruszenia' | 'eog';
  /** `umowa`: brak albo słaby zapis z listy umowy powierzenia. `przeglad`: uwaga z przeglądu RODO i AI Act. */
  grupa: 'umowa' | 'przeglad';
  tytul: string;
  rodzaj: 'blad' | 'uwaga';
  etykieta: string;
  /** Zapis w umowie. Pusty, gdy go brakuje. */
  zapis: string;
  dlaczego: string;
  podstawa: string;
  propozycja: string;
}

export const WYNIKI: Wynik[] = [
  {
    id: 'usun',
    grupa: 'umowa',
    tytul: 'Usunięcie lub zwrot danych',
    rodzaj: 'blad',
    etykieta: 'Brak zapisu',
    zapis: '',
    dlaczego: 'W umowie nie ma zapisu, co stanie się z danymi po zakończeniu usługi.',
    podstawa: 'Art. 28 ust. 3 lit. g RODO',
    propozycja:
      'Po zakończeniu usług Podmiot przetwarzający, zależnie od decyzji Administratora, usuwa lub zwraca mu wszelkie dane osobowe oraz usuwa ich kopie, chyba że przepisy prawa nakazują ich przechowywanie.',
  },
  {
    id: 'podwykonawcy',
    grupa: 'umowa',
    tytul: 'Dalsze powierzenie',
    rodzaj: 'uwaga',
    etykieta: 'Sprawdź treść',
    zapis: 'Podmiot przetwarzający może korzystać z usług podwykonawców.',
    dlaczego: 'Zapis nie wymaga zgody administratora na podwykonawców.',
    podstawa: 'Art. 28 ust. 2 RODO',
    propozycja:
      'Podmiot przetwarzający korzysta z usług podwykonawców wyłącznie za uprzednią pisemną zgodą Administratora.',
  },
  {
    id: 'naruszenia',
    grupa: 'umowa',
    tytul: 'Zgłaszanie naruszeń',
    rodzaj: 'uwaga',
    etykieta: 'Sprawdź treść',
    zapis: 'Podmiot przetwarzający zawiadamia Administratora o naruszeniu w rozsądnym terminie.',
    dlaczego: '„Rozsądny termin” jest zbyt ogólny. Zgłoszenie ma nastąpić bez zbędnej zwłoki.',
    podstawa: 'Art. 33 ust. 2 RODO',
    propozycja: 'Podmiot przetwarzający zgłasza Administratorowi naruszenie bez zbędnej zwłoki po jego stwierdzeniu.',
  },
  {
    id: 'eog',
    grupa: 'przeglad',
    tytul: 'Dane poza EOG',
    rodzaj: 'uwaga',
    etykieta: 'Zwróć uwagę',
    zapis: 'Kopie zapasowe mogą być przechowywane poza Europejskim Obszarem Gospodarczym.',
    dlaczego: 'Czy przekazanie danych ma podstawę i zabezpieczenia?',
    podstawa: 'Art. 44–49 RODO',
    propozycja: 'Wskaż decyzję Komisji albo standardowe klauzule umowne.',
  },
];

export const wynik = (id: Wynik['id']) => WYNIKI.find((w) => w.id === id)!;

/** `przyjmij` to „Wstaw zapis”, a przy uwadze z przeglądu „Treść wystarcza”. */
export type Decyzja = 'przyjmij' | 'komentarz';

export function widokWyniku({ grupa, rodzaj, etykieta, zapis }: Wynik, decyzja?: Decyzja) {
  const wstawiony = decyzja === 'przyjmij' && grupa === 'umowa';
  return {
    stan: !decyzja ? etykieta : decyzja === 'komentarz' ? 'Komentarz' : wstawiony ? 'Wstawiono' : 'Wystarcza',
    kolor: decyzja ? 'sukces' : rodzaj,
    /** Wygląd dotychczasowego zapisu w dokumencie. */
    zapis: !decyzja ? rodzaj : wstawiony && zapis ? 'skreslony' : 'zwykly',
    wstawiony,
    komentarz: decyzja === 'komentarz',
  };
}

export const licznikDecyzji = (ile: number) => (ile ? `Do decyzji: ${ile}` : 'Wszystko sprawdzone');
