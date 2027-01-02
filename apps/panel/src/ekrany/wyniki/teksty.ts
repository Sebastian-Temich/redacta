import type { RodzajPunktu, StanPunktu, Waga } from '@redacta/kontrakt';
import type { Czesc } from '../../odczyt/dokument.ts';
import type { Zakres } from '../../odczyt/sprawdzenie.ts';
import type { Biezace } from '../../sprawdzenie/kontekst.tsx';
import type { PunktWyniku } from '../../sprawdzenie/wynik.ts';

/** Treść ekranów wyniku i punktu z kart W-08 i W-04 oraz makiety `Panel.dc.html`. */
export const TEKSTY_WYNIKU = {
  tytul: 'Wynik sprawdzenia',
  /** Karta W-18, R8 i stany ekranu. */
  przeglad: 'Przegląd RODO i AI Act',
  nicNieWskazal: 'Przegląd ogólny nic nie wskazał.',
  nieZnaczy: 'To nie znaczy, że dokument jest zgodny z przepisami.',
  pokazWszystkie: 'Pokaż wszystkie',
  zaznaczylismy: 'Zaznaczyliśmy ten fragment w dokumencie.',
  zapisBlad: 'Nie udało się zapisać sprawdzenia. Spróbuj ponownie.',
  listaPozaLicencja: 'Ta lista nie jest dostępna w Twojej licencji.',
  /** Zapis bez startu, gdy limit już wykorzystano, np. w panelu, który nie wiedział o demo. */
  limitDemo: 'Limit sprawdzeń w trybie demo jest wykorzystany, więc nie zapisaliśmy tego sprawdzenia.',
  zmieniony: 'tekst zmieniony',
  dokumentZmieniony: 'Dokument zmienił się po sprawdzeniu. Sprawdź go ponownie.',
  zastrzezenie: 'Wynik nie zastępuje porady prawnej.',
  nieZnaleziono: 'Nie znaleźliśmy tego zapisu.',
  przejscie: 'Nie udało się przejść do tego miejsca. Mogło się zmienić po sprawdzeniu.',
  wzorPobieranie: 'Pobieramy wzór zapisu…',
  wzorBlad: 'Nie udało się pobrać wzoru zapisu. Spróbuj ponownie.',
  wzorWygasla: 'Wzory zapisów wrócą po odnowieniu licencji.',
  wzorWylaczony: 'Punkt chwilowo wyłączony.',
  wzorUwaga: 'Wzór do sprawdzenia, nie gotowa porada prawna.',
} as const;

export const STANY: Record<StanPunktu, string> = { brak: 'Brakuje zapisu', jest: 'Zapis jest, sprawdź treść' };
/** Przegląd nie pisze „Brakuje zapisu”, bo nie każdy dokument musi mieć tę informację (W-18/R7). */
export const STANY_PRZEGLADU: Record<RodzajPunktu, string> = {
  informacja: 'Nie znaleźliśmy informacji', sygnal: 'Zwróć uwagę',
};
export const opisStanu = ({ stan, rodzaj }: Pick<PunktWyniku, 'stan' | 'rodzaj'>) =>
  rodzaj ? STANY_PRZEGLADU[rodzaj] : STANY[stan];

/** Punkty dwóch list mogą mieć ten sam identyfikator, dlatego adres wskazuje też listę. */
export const adresPunktu = ({ sprawdzenie }: Biezace, { id }: PunktWyniku) =>
  `#/szczegol?${new URLSearchParams({ lista: sprawdzenie.lista.id, punkt: id }).toString()}`;

/** Wybrana lista jest poza licencją, więc wynik ma samą część ogólną (W-18, stany ekranu). */
export const pozaLicencja = (nazwa: string) => `Lista „${nazwa}” nie jest w Twojej licencji. Zrobiliśmy przegląd ogólny.`;

const MNOGA_WAGA: Record<Waga, string> = { krytyczny: 'krytyczne', istotny: 'istotne', zalecany: 'zalecane' };
/** Wiersz braku na liście szczegółowej, np. „Brakuje zapisu, krytyczne”. */
export const opisBraku = (waga: Waga) => `${STANY.brak}, ${MNOGA_WAGA[waga]}`;

export const SEKCJE: Record<Waga, string> = { krytyczny: 'Krytyczne', istotny: 'Istotne', zalecany: 'Zalecane' };
export const WAGA: Record<Waga, string> = {
  krytyczny: 'Wynik krytyczny.', istotny: 'Wynik istotny.', zalecany: 'Wynik zalecany.',
};
export const MIEJSCA: Record<Czesc, string> = {
  tresc: 'Treść dokumentu',
  tabela: 'Tabela',
  naglowek: 'Nagłówek strony',
  stopka: 'Stopka',
  przypis: 'Przypis dolny',
  przypis_koncowy: 'Przypis końcowy',
  komentarz: 'Komentarz',
  link: 'Adres linku',
  wlasciwosci: 'Właściwości pliku',
  zaznaczenie: 'Zaznaczony fragment',
};

const gdzie = (zakres: Zakres) => (zakres === 'dokument' ? 'w umowie' : 'w zaznaczonym fragmencie');

/**
 * Zdania pod nazwą listy (W-08, stany ekranu). Mówią tylko, czy zapis jest, a nie czy jest dobry (R1, R3). Bez `tresc`
 * o reszcie zapisów mówi `pozostale`.
 */
export function podsumowanie(punkty: readonly PunktWyniku[], zakres: Zakres): { tytul: string; tresc?: string } {
  const braki = punkty.filter((p) => p.stan === 'brak').length;
  if (braki === punkty.length) {
    return {
      tytul: 'Nie znaleźliśmy żadnego z wymaganych zapisów.',
      tresc: 'Sprawdź, czy wybrana lista pasuje do dokumentu.',
    };
  }
  return braki === 0
    ? { tytul: `Wszystkie wymagane zapisy są ${gdzie(zakres)}.`, tresc: 'Przeczytaj je i sprawdź, czy ich treść wystarcza.' }
    : { tytul: `Brakuje ${braki} ${braki === 1 ? 'zapisu' : 'zapisów'}` };
}
export const pozostale = (zakres: Zakres) => `Są ${gdzie(zakres)}, sprawdź ich treść.`;

/** Karta W-27. Nagłówek i zdanie pod nim to razem jej komunikat „Sukces”. */
export const TEKSTY_NIEDOKONCZONYCH = {
  tytul: (ile: number) => `Niedokończone miejsca: ${ile}`,
  uzupelnij: 'Uzupełnij je przed podpisaniem.',
  zmieniony: 'Tekst się zmienił. Sprawdź dokument ponownie.',
} as const;

/** Karta W-18, układ części ogólnej. */
export const nieZnalezlismy = (ile: number) =>
  `Nie znaleźliśmy ${ile} informacji. Nie każdy dokument musi ${ile === 1 ? 'ją' : 'je'} mieć.`;
export const zwrocUwage = (ile: number) => `${STANY_PRZEGLADU.sygnal}: ${ile}`;
