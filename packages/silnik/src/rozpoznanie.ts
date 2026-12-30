/**
 * Rozpoznanie rodzaju dokumentu po frazach z list (W-18, ADR-011). Wynik zostaje na komputerze użytkownika.
 * Komentarze dodane przez Redactę odfiltrowuje kod, który wywołuje silnik, tak jak przy `sprawdzDokument`.
 */
import { ujednolic, type Ujednolicony } from './tekst.ts';
import { dopasuj, ileWystepuje, polacz, rozneWzorce, type Wzorzec } from './wzorce.ts';

/** Progi są stałymi silnika, nie polami listy. */
const AKAPITY_TYTULU = 10;
const DLUGOSC_TYTULU = 200;
const MINIMUM_TRESCI = 3;

/** Część listy szczegółowej potrzebna do rozpoznania; kształt zgodny z regułami w wersji 2 z packages/kontrakt. */
export interface ListaDoRozpoznania {
  id: string;
  /** Lista bez fraz nigdy nie jest rozpoznana. */
  rozpoznanie?: { tytul: readonly string[]; tresc: readonly string[] } | undefined;
}

export interface RozpoznanyRodzaj {
  /** Tylko przy `pewna` panel sam zaznacza „Szczegółowo”. */
  pewnosc: 'pewna' | 'mozliwa' | 'brak';
  /**
   * Identyfikatory list w kolejności wejścia. `pewna`: dokładnie jedna. `mozliwa`: co najmniej jedna, a kilka, gdy
   * nie da się wskazać jednej. `brak`: pusta tablica.
   */
  listy: string[];
}

/** Numer („1.”, „§ 2”, „IV.”), odstępy i znaki przestankowe przed tytułem. Tekst jest już małymi literami. */
const PRZED_TYTULEM = /^(?:[^\p{L}]|[ivxlcdm]+(?=[.)]))*/u;

function zaczynaSieOd(akapit: Ujednolicony, wzorzec: Wzorzec): boolean {
  const { length } = PRZED_TYTULEM.exec(akapit.tekst)![0];
  // Sama fraza też może zaczynać się od cyfry albo cudzysłowu, więc sprawdzamy każde miejsce przed tytułem.
  for (let i = 0; i <= length; i++) if (dopasuj(akapit, wzorzec, i) > i) return true;
  return false;
}

/**
 * `pewna`: fraza z tytułu zaczyna krótki akapit na początku dokumentu; przy kilku listach wygrywa wcześniejszy akapit,
 * a ten sam akapit daje `mozliwa`. `mozliwa`: fraza z tytułu w innym miejscu albo 3 różne frazy z treści.
 */
export function rozpoznajRodzaj(akapity: readonly string[], listy: readonly ListaDoRozpoznania[]): RozpoznanyRodzaj {
  const zFrazami = listy.flatMap(({ id, rozpoznanie }) =>
    rozpoznanie ? [{ id, tytul: rozneWzorce(rozpoznanie.tytul), tresc: rozneWzorce(rozpoznanie.tresc) }] : [],
  );

  let niepuste = 0;
  for (const oryginal of akapity) {
    if (niepuste === AKAPITY_TYTULU) break;
    const akapit = ujednolic(oryginal);
    const { length } = akapit.tekst.trim();
    if (length > 0) niepuste += 1;
    if (length === 0 || length > DLUGOSC_TYTULU) continue;
    const pasujace = zFrazami.filter((l) => l.tytul.some((w) => zaczynaSieOd(akapit, w))).map((l) => l.id);
    if (pasujace.length > 0) return { pewnosc: pasujace.length === 1 ? 'pewna' : 'mozliwa', listy: pasujace };
  }

  const dokument = polacz(akapity);
  const mozliwe = zFrazami
    .filter((l) => ileWystepuje(dokument, l.tytul) > 0 || ileWystepuje(dokument, l.tresc) >= MINIMUM_TRESCI)
    .map((l) => l.id);
  return { pewnosc: mozliwe.length > 0 ? 'mozliwa' : 'brak', listy: mozliwe };
}
