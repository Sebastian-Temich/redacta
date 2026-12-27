import type { DaneZaproszenia } from '@redacta/kontrakt';

/**
 * Wypełnia formularz rejestracji. Dane z linku zaproszenia mają pierwszeństwo przed adresem zapamiętanym w karcie
 * (powrót przez „Zmień e-mail”), a tego, co użytkownik zdążył wpisać, nic nie nadpisuje. Nieważny link nie
 * przeszkadza w założeniu konta.
 */
export async function wypelnijRejestracje(
  pola: { imie: { value: string }; email: { value: string } },
  zapamietany: string | undefined,
  zaproszenie: Promise<DaneZaproszenia | undefined> | undefined,
): Promise<void> {
  const dane = await zaproszenie;
  pola.imie.value ||= dane?.imie_nazwisko ?? '';
  pola.email.value ||= dane?.email ?? zapamietany ?? '';
}
