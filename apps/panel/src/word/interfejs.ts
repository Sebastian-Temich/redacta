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

export interface DokumentWorda {
  srodowisko(): Promise<Srodowisko>;
  obsluguje(wordApi: string): boolean;
  czytajAkapity(): Promise<string[]>;
  /** Cały plik .docx otwartego dokumentu. */
  pobierzPakiet(): Promise<Uint8Array>;
  /** Zaznaczony tekst bez fragmentów usuniętych w śledzonych zmianach; pusty, gdy nic nie zaznaczono. */
  czytajZaznaczenie(): Promise<string>;
  przejdzDo(tekst: string): Promise<void>;
  podkresl(tekst: string): Promise<void>;
  /** Wstawia zapis jako śledzoną zmianę i przywraca poprzedni tryb śledzenia, także po błędzie. */
  wstawZapis(tresc: string, poTekscie: string): Promise<void>;
  /** Odrzuca wyłącznie zmianę wstawioną przez wstawZapis. */
  cofnijZapis(tresc: string): Promise<void>;
  dodajKomentarz(tresc: string, doTekstu: string): Promise<void>;
  usunKomentarz(tresc: string): Promise<void>;
  otworzKopie(pakiet: Uint8Array): Promise<void>;
  /** Zamienia teksty w otwartym dokumencie i zwraca liczbę zamian. */
  zamien(pary: [z: string, na: string][]): Promise<number>;
}

/** Błąd z kodem do tabeli wyników. Komunikat nie zawiera treści dokumentu. */
export class BladWorda extends Error {
  readonly kod: string;
  constructor(kod: string, komunikat: string) {
    super(komunikat);
    this.name = 'BladWorda';
    this.kod = kod;
  }
}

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
