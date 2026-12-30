import type { StanPunktu, Waga } from '@redacta/kontrakt';
import type { Czesc } from '../../odczyt/dokument.ts';
import type { Zakres } from '../../odczyt/sprawdzenie.ts';
import type { PunktWyniku } from '../../sprawdzenie/wynik.ts';

/** Treść ekranów wyniku i punktu z kart W-08 i W-04 oraz makiety `Panel.dc.html`. */
export const TEKSTY_WYNIKU = {
  zapisBlad: 'Nie udało się zapisać sprawdzenia. Spróbuj ponownie.',
  listaPozaLicencja: 'Ta lista nie jest dostępna w Twojej licencji.',
  /** Zapis bez startu, gdy limit już wykorzystano, np. w panelu, który nie wiedział o demo. */
  limitDemo: 'Limit sprawdzeń w trybie demo jest wykorzystany, więc nie zapisaliśmy tego sprawdzenia.',
  zmieniony: 'tekst zmieniony',
  dokumentZmieniony: 'Dokument zmienił się po sprawdzeniu. Sprawdź go ponownie.',
  brakPunktow: 'Nie ma takich punktów.',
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

/** Nagłówek i zdanie pod nim (W-08, stany ekranu). Mówią tylko, czy zapis jest, a nie czy jest dobry (R1, R3). */
export function podsumowanie(punkty: readonly PunktWyniku[], zakres: Zakres): { tytul: string; tresc: string } {
  const braki = punkty.filter((p) => p.stan === 'brak').length;
  const gdzie = zakres === 'dokument' ? 'w umowie' : 'w zaznaczonym fragmencie';
  if (braki === punkty.length) {
    return {
      tytul: 'Nie znaleźliśmy żadnego z wymaganych zapisów',
      tresc: 'Sprawdź, czy wybrana lista pasuje do dokumentu.',
    };
  }
  const przeczytaj = 'Przeczytaj je i sprawdź, czy ich treść wystarcza.';
  return braki === 0
    ? { tytul: `Wszystkie wymagane zapisy są ${gdzie}`, tresc: przeczytaj }
    : { tytul: `Brakuje ${braki} ${braki === 1 ? 'zapisu' : 'zapisów'}`, tresc: `Pozostałe są ${gdzie}. ${przeczytaj}` };
}
