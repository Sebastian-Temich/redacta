/** Zapis statusów na serwerze (W-04, W-08). Wychodzą identyfikatory, statusy i skrót, nigdy tekst dokumentu. */
import {
  czyKluczSkrotu, czyZapisane, SCIEZKA_KLUCZA, SCIEZKA_SPRAWDZEN, type NoweSprawdzenie,
} from '@redacta/kontrakt';
import { skrotDokumentu } from '@redacta/silnik';
import type { Sprawdzenie } from '../odczyt/sprawdzenie.ts';
import { BladZadania } from '../sesja/klient.ts';
import type { Sesja } from '../sesja/sesja.ts';
import { tekstDokumentu, type PunktWyniku } from './wynik.ts';

export interface StanZapisu {
  trwa: boolean;
  /** Kod błędu ostatniej próby. */
  blad?: string;
}

/** Serwer odrzucił dane, więc ponowienie nic nie da i nie może zatrzymać następnych sprawdzeń. */
const OSTATECZNE = ['operacja_uzyta', 'niepoprawne_dane', 'lista_spoza_licencji', 'licencja_wygasla'];

/**
 * Kolejka zapisów. Każde sprawdzenie ma identyfikator nadany raz, więc ponowienie po utraconej odpowiedzi
 * niczego nie dubluje. Równocześnie trwa jedno wysłanie.
 */
export function utworzZapis(sesja: Sesja) {
  const kolejka: (() => Promise<NoweSprawdzenie>)[] = [];
  const sluchacze = new Set<() => void>();
  let stan: StanZapisu = { trwa: false };
  /** Po wylogowaniu nic nie wychodzi: następna osoba dostałaby cudze sprawdzenie. */
  let dziala = false;

  function ustaw(nowy: StanZapisu) {
    stan = nowy;
    sluchacze.forEach((f) => f());
  }

  async function wyslij(): Promise<void> {
    if (stan.trwa || !dziala || kolejka.length === 0) return;
    ustaw({ trwa: true });
    let blad: string | undefined;
    while (dziala && kolejka[0]) {
      try {
        const nowe = await kolejka[0]();
        if (!dziala) break;
        const odpowiedz = await sesja.zadanie('POST', SCIEZKA_SPRAWDZEN, nowe);
        if (!czyZapisane(odpowiedz)) throw new BladZadania(200, 'nieznana_odpowiedz');
        kolejka.shift();
      } catch (b) {
        blad = b instanceof BladZadania ? b.kod : 'nieznany';
        if (!OSTATECZNE.includes(blad)) break;
        kolejka.shift();
      }
    }
    ustaw({ trwa: false, ...(blad === undefined ? {} : { blad }) });
  }

  return {
    stan: () => stan,
    nasluchuj(f: () => void) {
      sluchacze.add(f);
      return () => void sluchacze.delete(f);
    },
    uruchom() {
      dziala = true;
      const ponow = () => void wyslij();
      window.addEventListener('online', ponow);
      return () => {
        dziala = false;
        window.removeEventListener('online', ponow);
      };
    },
    ponow: wyslij,
    /** Czy jest co ponawiać. */
    czeka: () => kolejka.length > 0,

    dodaj({ lista, zakres, odczyt }: Sprawdzenie, punkty: PunktWyniku[]) {
      const id = crypto.randomUUID();
      let gotowe: NoweSprawdzenie | undefined;
      kolejka.push(async () => {
        if (gotowe) return gotowe;
        const klucz = await sesja.zadanie('GET', SCIEZKA_KLUCZA);
        if (!czyKluczSkrotu(klucz)) throw new BladZadania(200, 'nieznana_odpowiedz');
        const bajty = Uint8Array.from(klucz.klucz.match(/../g)!, (b) => parseInt(b, 16));
        gotowe = {
          id,
          lista: lista.id,
          wersja: lista.wersja,
          zakres,
          skrot: await skrotDokumentu(tekstDokumentu(odczyt), bajty),
          wyniki: Object.fromEntries(punkty.map((p) => [p.id, p.stan])),
        };
        return gotowe;
      });
      void wyslij();
    },
  };
}
