import { SCIEZKI_ZAPISOW, type MojZapis, type NowyMojZapis } from '@redacta/kontrakt';
import { wyslijZSesja, type Wynik } from '../konto/api.ts';
import { element, jednoNaRaz } from '../konto/formularz.ts';
import { KOMUNIKATY_ZAPISU, ZAPIS_NA_KONCIE as T } from './teksty.ts';

/**
 * „Powiadom mnie” i „Wypisz mnie” na /konto (W-24/K6, K8). Zapisać się może osoba w demo, a wypisać każda zapisana,
 * więc poza demo blok przechodzi z ramki „Co po zakończeniu demo?” do danych konta.
 */
export async function uruchomZapisNaKoncie({ demo, email, bezSesji }: { demo: boolean; email: string; bezSesji: () => void }) {
  const blok = element('#lista-oczekujacych');
  const powiadom = element<HTMLButtonElement>('#powiadom');
  const wypisz = element<HTMLButtonElement>('#wypisz');
  const stan = element('#stan-zapisu');
  const blad = element('#blad-zapisu');
  if (!demo) element('#dane-konta').append(blok);

  function pokaz(zapisany: boolean, opis = zapisany ? T.napiszemy(email) : '') {
    stan.textContent = opis;
    powiadom.hidden = zapisany || !demo;
    wypisz.hidden = !zapisany;
    element('#zapis-po-usunieciu').hidden = !zapisany;
    if (!zapisany) element<HTMLInputElement>('#wypisz-tez').checked = false;
    blok.hidden = !zapisany && !demo && !opis;
  }

  const czynnosc = (przycisk: HTMLButtonElement, wTrakcie: string, praca: () => Promise<Wynik<MojZapis>>) => {
    const napis = przycisk.textContent;
    const { uruchom } = jednoNaRaz(async () => {
      blad.textContent = '';
      przycisk.textContent = wTrakcie;
      const wynik = await praca();
      przycisk.textContent = napis;
      if (wynik.ok) {
        pokaz(wynik.dane.zapisany, wynik.dane.zapisany ? undefined : T.wypisany);
        // Kliknięty przycisk zniknął, więc fokus przechodzi na wynik.
        stan.focus();
      } else if (wynik.status === 401) {
        bezSesji();
      } else {
        blad.textContent = KOMUNIKATY_ZAPISU.polaczenie;
      }
      return false;
    });
    przycisk.addEventListener('click', () => void uruchom());
  };
  czynnosc(powiadom, KOMUNIKATY_ZAPISU.wTrakcie, () =>
    wyslijZSesja('POST', SCIEZKI_ZAPISOW.moje, { strona: 'konto' } satisfies NowyMojZapis),
  );
  czynnosc(wypisz, T.wypisujemy, wypiszZKonta);

  // Bez odpowiedzi zostaje „Powiadom mnie”: ponowny zapis niczego nie zmienia i nie wysyła drugiej wiadomości.
  const wynik = await wyslijZSesja<MojZapis>('GET', SCIEZKI_ZAPISOW.moje);
  pokaz(wynik.ok && wynik.dane.zapisany);
}

export const wypiszZKonta = () => wyslijZSesja<MojZapis>('DELETE', SCIEZKI_ZAPISOW.moje);
