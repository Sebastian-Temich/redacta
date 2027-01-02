import type { Decyzja, PowodPominiecia } from '@redacta/kontrakt';
import { POWODY_POMINIECIA } from '../decyzje/teksty.ts';

/** Treść ekranu raportu z karty W-12 i makiety `Panel.dc.html`. */
export const TEKSTY_RAPORTU = {
  tytul: 'Raport ze sprawdzenia',
  opis: 'PDF dla IOD, prawnika lub audytora. Powstaje w Wordzie i zostaje u Ciebie.',
  pusty: 'Najpierw sprawdź dokument. Cytatów z poprzedniego sprawdzenia nie przechowujemy.',
  wTrakcie: 'Tworzymy raport…',
  pobrany: 'Raport pobrany. Zwykle trafia do folderu Pobrane.',
  /** Plansza `word-PanelRaport.png`, bez jej drugiego zdania: nie dopuszcza go W-18/K8. */
  przeglad: 'Raport pokaże, czego nie znaleźliśmy i na co zwrócić uwagę.',
  bezDecyzji: 'Wyniki bez decyzji też trafią do raportu.',
  chron: 'Raport zawiera cytaty z dokumentu, więc chroń go tak jak sam dokument.',
  bladPobrania: 'Nie udało się pobrać pliku. Otwórz raport jako nowy dokument Worda.',
  nieMaPliku: 'Nie widzisz pliku? Otwórz raport jako nowy dokument Worda.',
  otwarty: 'Raport otwarty jako nowy dokument Worda.',
  bladOtwarcia: 'Nie udało się otworzyć dokumentu. Spróbuj ponownie.',
} as const;

/** Treść samego raportu. Czyta go ktoś inny niż osoba sprawdzająca, więc bez „Ty”. */
export const TRESC_RAPORTU = {
  /** W-12/K2. */
  obecnosc: 'Redacta sprawdziła obecność zapisów i nie oceniała ich treści. Treść ocenia człowiek.',
  /** W-04 R5. */
  wygasla: 'Licencja wygasła, więc raport pokazuje same wyniki, bez decyzji.',
  zmieniony: 'Dokument zmienił się po sprawdzeniu. Raport opisuje go z chwili sprawdzenia.',
  bezNazwy: 'Word nie podał nazwy',
  /** W-18/K9. */
  nieDotyczy: 'Punkty, które nie dotyczą dokumentu',
  naLiscie: 'Sprawdzone dokładniej na liście szczegółowej',
  /** W-27/K4. */
  niedokonczone: 'Niedokończone miejsca',
} as const;

const ODMIANA = new Intl.PluralRules('pl-PL');
/** Przypomnienie przed utworzeniem raportu (W-27, stany ekranu). */
export function przypomnienie(ile: number): string {
  const [zostaly, miejsca] = {
    one: ['zostało', 'niedokończone miejsce'], few: ['zostały', 'niedokończone miejsca'],
  }[ODMIANA.select(ile) as string] ?? ['zostało', 'niedokończonych miejsc'];
  return `W dokumencie ${zostaly} ${ile} ${miejsca}. Zapiszemy to w raporcie.`;
}

const DECYZJE: Record<Decyzja, string> = {
  wstawiono: 'Wstawiono zapis jako śledzoną zmianę',
  komentarz: 'Do przeglądu, dodano komentarz w dokumencie',
  pominieto: 'Pominięto',
  // Karta W-11 Z3: raport pisze, że treść ocenił człowiek.
  sprawdzone: 'Treść wystarcza, ocenił ją człowiek',
};
export const decyzjaWRaporcie = ({ decyzja, powod }: { decyzja: Decyzja; powod?: PowodPominiecia }) =>
  DECYZJE[decyzja] + (powod ? `. Powód: ${POWODY_POMINIECIA[powod]}` : '');
