import {
  MIEJSCA_UZYCIA, SCIEZKI_ZAPISOW, type MiejsceUzycia, type NowyZapis, type PotwierdzenieZapisu, type WypisanieZapisu,
} from '@redacta/kontrakt';
import { wyslij } from '../konto/api.ts';
import { element, tekstPola, uruchomFormularz } from '../konto/formularz.ts';
import { emailPoprawny, type BladFormularza } from '../konto/walidacja.ts';
import { KOMUNIKATY_ZAPISU as K, TEKSTY_LINKOW } from './teksty.ts';

const BLEDY: Record<string, BladFormularza> = {
  email: { komunikat: K.email, pola: ['email'] },
  organizacja: { komunikat: K.organizacja, pola: ['organizacja'] },
  miejsce: { komunikat: K.miejsce, pola: ['miejsce'] },
  za_duzo_prob: { komunikat: K.limit, pola: [] },
};

export function bladZapisu(p: { email: string; organizacja: string; miejsce: string }): BladFormularza | undefined {
  if (!emailPoprawny(p.email)) return BLEDY.email;
  if ([...p.organizacja.trim()].length > 200) return BLEDY.organizacja;
  return MIEJSCA_UZYCIA.includes(p.miejsce as MiejsceUzycia) ? undefined : BLEDY.miejsce;
}

/** Wynik zastępuje formularz. Obszar `role="status"` jest na stronie od początku, a fokus nie ginie z przyciskiem. */
function pokazWynik(tekst: string) {
  element('form').hidden = true;
  const wynik = element('#wynik');
  wynik.textContent = tekst;
  wynik.focus();
}

const pola = (d: FormData) => ({
  email: tekstPola(d, 'email'), organizacja: tekstPola(d, 'organizacja'), miejsce: tekstPola(d, 'miejsce'),
});

/** Formularz na stronie głównej i w poradnikach. */
export function uruchomZapis() {
  uruchomFormularz({
    wTrakcie: K.wTrakcie,
    sprawdz: (d) => bladZapisu(pola(d)),
    async wyslij(d) {
      const { email, organizacja, miejsce } = pola(d);
      const tresc: NowyZapis = {
        email: email.trim(),
        organizacja: organizacja.trim() || null,
        miejsce: miejsce as MiejsceUzycia,
        prezentacja: d.has('prezentacja'),
        strona: element('form').dataset.strona!,
      };
      const wynik = await wyslij('POST', SCIEZKI_ZAPISOW.zapis, { tresc });
      if (!wynik.ok) return BLEDY[wynik.kod] ?? { komunikat: K.awaria, pola: [] };
      pokazWynik(K.sprawdzPoczte);
      return undefined;
    },
  });
}

/**
 * Strona z linku. Samo otwarcie niczego nie wysyła, bo programy pocztowe same otwierają linki (K3). Token jest czytany
 * przy kliknięciu: drugi link otwarty w tej samej karcie zmienia tylko część adresu po #.
 */
export function uruchomLink(rodzaj: 'potwierdz' | 'wypisz') {
  const T = TEKSTY_LINKOW[rodzaj];
  const ponownie = element('#ponownie');
  const zlyLink = (): BladFormularza => {
    ponownie.hidden = false;
    return { komunikat: K.link, pola: [] };
  };
  const formularz = uruchomFormularz({
    wTrakcie: T.wTrakcie,
    sprawdz: () => {
      ponownie.hidden = true;
      return undefined;
    },
    async wyslij() {
      const link = new URLSearchParams(location.hash.slice(1));
      const token = link.get('token');
      const id = link.get('id');
      if (!token || (rodzaj === 'wypisz' && !id)) return zlyLink();
      const tresc = rodzaj === 'wypisz' ? ({ id: id!, token } satisfies WypisanieZapisu) : ({ token } satisfies PotwierdzenieZapisu);
      const wynik = await wyslij('POST', SCIEZKI_ZAPISOW[rodzaj], { tresc });
      if (wynik.ok) {
        pokazWynik(T.gotowe);
        return undefined;
      }
      if (wynik.status === 400) return zlyLink();
      return { komunikat: wynik.status === 429 ? K.limit : K.polaczenie, pola: [] };
    },
  });
  if (!location.hash) formularz.pokaz(zlyLink());
}
