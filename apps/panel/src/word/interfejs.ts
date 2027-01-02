/**
 * Jedyne miejsce, przez które panel rozmawia z Wordem (ADR-005). Prawdziwy Word: office.ts, testy: atrapa.ts.
 */
export interface Srodowisko {
  /** false, gdy panel otwarto w zwykłej przeglądarce. */
  wWordzie: boolean;
  /** Office.context.diagnostics.platform, np. Mac, OfficeOnline, PC. */
  platforma: string;
  wersja: string;
  /** Najwyższy obsługiwany zestaw WordApi, np. 1.9. */
  wordApi: string;
  /** Przedrostek kluczy localStorage; Microsoft zaleca go w przeglądarkach, które dzielą pamięć na witryny. */
  partycja: string;
}

/** Miejsce w głównej treści, którego tekst może się powtarzać, np. „[data]” w kilku akapitach. */
export interface CelPrzejscia {
  /** Szukany tekst: miejsce razem z kawałkiem otoczenia. */
  tekst: string;
  /** Które to wystąpienie, od 0, i ile ich było przy sprawdzeniu. Mniej oznacza, że tekst się zmienił. */
  numer: number;
  ile: number;
  /** Co zaznaczyć w znalezionym tekście i które to w nim wystąpienie, od 0. */
  zaznacz: { tekst: string; numer: number };
}

/** Początki wystąpień liczone jak w wyszukiwaniu Worda: następne jest szukane dopiero za poprzednim. */
export function wystapienia(tekst: string, szukany: string): number[] {
  const wynik: number[] = [];
  for (let i = tekst.indexOf(szukany); i >= 0; i = tekst.indexOf(szukany, i + szukany.length)) wynik.push(i);
  return wynik;
}

export interface DokumentWorda {
  srodowisko(): Promise<Srodowisko>;
  obsluguje(wordApi: string): boolean;
  czytajAkapity(): Promise<string[]>;
  /** Cały plik .docx otwartego dokumentu. */
  pobierzPakiet(): Promise<Uint8Array>;
  /** Zaznaczony tekst bez fragmentów usuniętych w śledzonych zmianach; pusty, gdy nic nie zaznaczono. */
  czytajZaznaczenie(): Promise<string>;
  przejdzDo(tekst: string): Promise<void>;
  /** Zaznacza dokładnie jedno z powtarzających się miejsc. Kod `nie_znaleziono_tekstu`: tekst się zmienił. */
  przejdzDoMiejsca(cel: CelPrzejscia): Promise<void>;
  podkresl(tekst: string): Promise<void>;
  /** Dokument otwarty do odczytu albo chroniony hasłem przed zmianą treści. Samo pytanie niczego nie zmienia. */
  tylkoDoOdczytu(): Promise<boolean>;
  /**
   * Wstawia zapis jako śledzoną zmianę i przywraca poprzedni tryb śledzenia, także po błędzie. Bez `poTekscie`
   * wstawia w miejscu kursora. `zakladka` odróżnia od siebie zapisy w jednym dokumencie.
   *
   * Po błędzie dokument jest taki jak przedtem, poza kodami `zapis_pozostal` (tekstu nie udało się usunąć)
   * i `tryb_nieprzywrocony` (zapis jest wstawiony, ale śledzenie zmian ma inne ustawienie).
   */
  wstawZapis(tresc: string, poTekscie?: string, zakladka?: string): Promise<void>;
  /**
   * Odrzuca wyłącznie zmianę wstawioną przez wstawZapis z tą zakładką. Gdy ktoś zmienił albo usunął ten tekst,
   * kończy się kodem z `ZMIENIONE_RECZNIE` i niczego nie rusza.
   */
  cofnijZapis(tresc: string, zakladka?: string): Promise<void>;
  /** Bez `doTekstu` komentuje miejsce kursora. Zwraca identyfikator komentarza. */
  dodajKomentarz(tresc: string, doTekstu?: string): Promise<string>;
  /** Usuwa komentarz o tej treści, a z `id` tylko ten jeden, i tylko bez odpowiedzi innych osób. */
  usunKomentarz(tresc: string, id?: string): Promise<void>;
  /** Nazwa pliku bez ścieżki; pusta przed pierwszym zapisem. Tylko do raportu, nigdy na serwer (W-12 Z1). */
  nazwaDokumentu(): Promise<string>;
  /** Otwiera plik .docx jako nowy dokument. */
  otworzKopie(pakiet: Uint8Array): Promise<void>;
  /** Zleca zamianę tekstów w otwartym dokumencie. Word może ją pominąć bez błędu, więc skutek trzeba odczytać. */
  zamien(pary: [z: string, na: string][]): Promise<Zamiana>;
}

export interface Zamiana {
  /** Liczba miejsc znalezionych dla każdej pary, w kolejności par. */
  znalezione: number[];
  /** Tryb śledzenia zmian w chwili zamiany; `nieznany`, gdy Word go nie podaje. */
  tryb: string;
}

/** Błąd z kodem do tabeli wyników. Komunikat nie zawiera treści dokumentu. */
export class BladWorda extends Error {
  readonly kod: string;
  /** Dane do tabeli prób, które pomagają ustalić przyczynę. Też bez treści dokumentu, identyfikatorów i osób. */
  readonly szczegoly: string;
  constructor(kod: string, komunikat: string, szczegoly = '') {
    super(komunikat);
    this.name = 'BladWorda';
    this.kod = kod;
    this.szczegoly = szczegoly;
  }
}

/** Cofnięcie niemożliwe, bo użytkownik zmienił, zaakceptował albo usunął to, co wstawiła Redacta. */
export const ZMIENIONE_RECZNIE: readonly string[] = [
  'brak_zapisu', 'zmiana_nieodnaleziona', 'brak_komentarza', 'komentarz_zmieniony',
];

/** Kod błędu z naszego kodu, z Office.js (tekst albo numer) albo nazwa wyjątku. */
export function kodBledu(blad: unknown): string {
  if (typeof blad === 'object' && blad !== null) {
    const { kod, code, name } = blad as { kod?: unknown; code?: unknown; name?: unknown };
    for (const k of [kod, code, name]) {
      if ((typeof k === 'string' && k) || (typeof k === 'number' && k)) return String(k);
    }
  }
  return 'nieznany';
}
