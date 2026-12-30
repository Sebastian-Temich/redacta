import { wyloguj } from './api.ts';
import { element, jednoNaRaz } from './formularz.ts';
import { komunikatBledu } from './komunikaty.ts';

/** Pokazuje „Wyloguj” w nagłówku; błąd trafia do `#blad-wylogowania`. Strona /konto ma własną obsługę. */
export function uruchomWylogowanie() {
  const przycisk = element('#wyloguj');
  const blad = element('#blad-wylogowania');
  const wylogowanie = jednoNaRaz(async () => {
    blad.textContent = '';
    const wynik = await wyloguj();
    if (wynik.ok) location.replace('/logowanie');
    else blad.textContent = komunikatBledu(wynik);
    return wynik.ok;
  });
  przycisk.addEventListener('click', () => void wylogowanie.uruchom());
  przycisk.hidden = false;
}
