import type { Decyzja, DecyzjaPunktu, PowodPominiecia, RegulaPunktu } from '@redacta/kontrakt';

/** Treść decyzji z karty W-11 i makiety `Panel.dc.html`. */
export const TEKSTY_DECYZJI = {
  podpisWstawienia: 'Wstawimy go w trybie śledzenia zmian.',
  /** Odpowiedź Z1 w karcie W-11: panel prosi o wskazanie miejsca. */
  miejsce: 'Najpierw kliknij w dokumencie miejsce, do którego ma trafić zapis albo komentarz.',
  miejsceKomentarza: 'Najpierw kliknij w dokumencie miejsce, do którego ma trafić komentarz.',
  wTrakcie: 'Wstawiamy…',
  pytanieOPowod: 'Dlaczego pomijasz krytyczny wynik?',
  /** Plansza `word-PanelPominiecie.png`. */
  oPowodzie: (punkt: string) => `„${punkt}” to punkt krytyczny. Powód zapiszemy w raporcie.`,
  chroniony:
    'Dokument jest chroniony, więc nie możemy w nim nic wstawić. Nadal możesz pominąć wynik i utworzyć raport.',
  czeka: 'Decyzję zapiszemy, gdy wróci połączenie.',
  wszystkie: 'Wszystkie wyniki mają decyzję.',
} as const;

export const BLEDY_DECYZJI = {
  powod: 'Wybierz powód. Zapiszemy go w raporcie.',
  zapis: 'Nie udało się zapisać decyzji.',
  chroniony: TEKSTY_DECYZJI.chroniony,
  wstawienie: 'Nie udało się wstawić zapisu. Dokument się nie zmienił. Skopiuj zapis i wklej go ręcznie.',
  zmieniony: 'Tego miejsca nie ma już w dokumencie. Niczego nie wstawiliśmy. Sprawdź dokument ponownie.',
  pozostal: 'Word wstawił zapis bez śledzenia zmian. Cofnij to w Wordzie skrótem Cmd+Z albo Ctrl+Z.',
  tryb: 'Word nie przywrócił ustawienia śledzenia zmian. Sprawdź je na karcie Recenzja.',
  komentarz: 'Nie udało się dodać komentarza. Dokument się nie zmienił. Skopiuj treść i dodaj komentarz ręcznie.',
  cofniecie: 'Nie udało się cofnąć zmiany w dokumencie. Spróbuj ponownie.',
  recznieZapis: 'Tekst zapisu zmienił się w dokumencie, więc go nie usunęliśmy. Usuń go ręcznie.',
  recznieKomentarz: 'Komentarz zmienił się w dokumencie, więc go nie usunęliśmy. Usuń go ręcznie.',
} as const;
export type BladDecyzji = keyof typeof BLEDY_DECYZJI;

export const POWODY_POMINIECIA: Record<PowodPominiecia, string> = {
  inny_dokument: 'Zapis jest w innym dokumencie',
  nie_dotyczy: 'Wymóg nie dotyczy tej umowy',
  uzgodnienie: 'Strony uzgodniły inaczej',
};

const NA_LISCIE: Record<Decyzja, string> = {
  wstawiono: 'Wstawiono zapis',
  komentarz: 'Dodano komentarz, do przeglądu',
  pominieto: 'Pominięto',
  sprawdzone: 'Sprawdzone przez Ciebie',
};
/** Decyzja na liście wyników i w poprzednim sprawdzeniu, z powodem pominięcia. */
export const opisDecyzji = ({ decyzja, powod }: { decyzja: Decyzja; powod?: DecyzjaPunktu['powod'] | undefined }) =>
  NA_LISCIE[decyzja] + (powod ? `: ${POWODY_POMINIECIA[powod]}` : '');

/** Komunikat po decyzji. Puste miejsce we wzorze, np. „[liczba]”, uzupełnia użytkownik. */
export function sukces(decyzja: Decyzja, tresc = ''): string {
  if (decyzja === 'wstawiono') {
    return /\[[^\]]+\]/.test(tresc)
      ? 'Zapis wstawiony. Uzupełnij w dokumencie miejsce w nawiasie.'
      : 'Zapis wstawiony jako śledzona zmiana.';
  }
  return {
    komentarz: 'Komentarz dodany. W raporcie: do przeglądu.',
    pominieto: 'Wynik pominięty. Zapiszemy to w raporcie.',
    sprawdzone: 'Oznaczono jako sprawdzone przez Ciebie.',
  }[decyzja];
}

/** Początek każdego komentarza Redacty. Po nim ponowne sprawdzenie odróżnia go od komentarzy ludzi. */
export const PODPIS_KOMENTARZA = 'Redacta: ';
const zdanie = (tekst: string) => {
  const t = tekst.replace(/\s+/g, ' ').trim();
  return t && !/[.!?…]$/.test(t) ? `${t}.` : t;
};
/** Treść komentarza do dokumentu, w całości z listy (E-003). Bez podstawy albo zalecenia zdanie odpada. */
export function trescKomentarza({ nazwa, zalecenie = '', podstawa }: RegulaPunktu): string {
  const zPodstawa = zdanie(podstawa) && `Podstawa: ${zdanie(podstawa)}`;
  return PODPIS_KOMENTARZA + [zdanie(nazwa), zdanie(zalecenie), zPodstawa].filter(Boolean).join(' ');
}
