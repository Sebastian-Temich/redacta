/** Zapis statusów i decyzji na serwerze (W-04, W-08, W-11). Wychodzą identyfikatory i skrót, nigdy tekst dokumentu. */
import {
  czyHistoriaWersji2, czyKluczSkrotu, czyZapisane, SCIEZKA_KLUCZA, SCIEZKA_SPRAWDZEN, SCIEZKA_SPRAWDZEN_WERSJI_2,
  sciezkaDecyzji, type NoweSprawdzenieWersji2, type SprawdzenieZHistoriiWersji2, type ZapisDecyzji,
} from '@redacta/kontrakt';
import { skrotDokumentu } from '@redacta/silnik';
import type { Odczyt } from '../odczyt/dokument.ts';
import type { Sprawdzenie } from '../odczyt/sprawdzenie.ts';
import { BladZadania } from '../sesja/klient.ts';
import type { Sesja } from '../sesja/sesja.ts';
import { tekstDokumentu, type Stany } from './wynik.ts';

export interface StanZapisu {
  trwa: boolean;
  /** Kod błędu ostatniej próby i to, czego dotyczył. */
  blad?: string;
  czego?: 'sprawdzenie' | 'decyzja';
}

/** `czeka`: serwer nie odpowiedział, kolejka ponowi zapis. `odrzucony`: ponowienie nic nie da. */
export type WynikZapisu = 'zapisany' | 'czeka' | 'odrzucony';

interface Element {
  czego: 'sprawdzenie' | 'decyzja';
  wyslij(): Promise<void>;
  /** Wynik każdej próby, przy odrzuceniu z kodem serwera. */
  powiadom?(wynik: WynikZapisu, kod?: string): void;
}

/** Serwer odrzucił dane, więc ponowienie nic nie da i nie może zatrzymać następnych zapisów. */
const OSTATECZNE = [
  'operacja_uzyta', 'niepoprawne_dane', 'lista_spoza_licencji', 'licencja_wygasla', 'nie_znaleziono', 'brak_powodu',
  'limit_demo',
];

/**
 * Kolejka zapisów. Sprawdzenie ma identyfikator, a decyzja numer, oba nadane raz, więc ponowienie po utraconej
 * odpowiedzi niczego nie dubluje. Równocześnie trwa jedno wysłanie, dlatego decyzja trafia na serwer zawsze po
 * swoim sprawdzeniu.
 */
export function utworzZapis(sesja: Sesja) {
  const kolejka: Element[] = [];
  const sluchacze = new Set<() => void>();
  let stan: StanZapisu = { trwa: false };
  /** Po wylogowaniu nic nie wychodzi: następna osoba dostałaby cudze sprawdzenie. */
  let dziala = false;
  let numer = 0;
  let klucz: Promise<Uint8Array> | undefined;

  function ustaw(nowy: StanZapisu) {
    stan = nowy;
    sluchacze.forEach((f) => f());
  }

  /** Klucz organizacji zostaje w pamięci panelu do wylogowania. */
  function pobierzKlucz(): Promise<Uint8Array> {
    klucz ??= (async () => {
      const odpowiedz = await sesja.zadanie('GET', SCIEZKA_KLUCZA);
      if (!czyKluczSkrotu(odpowiedz)) throw new BladZadania(200, 'nieznana_odpowiedz');
      return Uint8Array.from(odpowiedz.klucz.match(/../g)!, (b) => parseInt(b, 16));
    })().catch((blad: unknown) => {
      klucz = undefined;
      throw blad;
    });
    return klucz;
  }
  const skrot = async (odczyt: Odczyt) => skrotDokumentu(tekstDokumentu(odczyt), await pobierzKlucz());

  async function wyslijDane(metoda: string, sciezka: string, tresc: unknown) {
    // Przygotowanie danych mogło się skończyć dopiero po wylogowaniu.
    if (!dziala) throw new BladZadania(0, 'przerwane');
    const odpowiedz = await sesja.zadanie(metoda, sciezka, tresc);
    if (!czyZapisane(odpowiedz)) throw new BladZadania(200, 'nieznana_odpowiedz');
  }

  async function wyslij(): Promise<void> {
    if (stan.trwa || !dziala || kolejka.length === 0) return;
    ustaw({ trwa: true });
    let porazka: Omit<StanZapisu, 'trwa'> = {};
    while (dziala && kolejka[0]) {
      const element = kolejka[0];
      try {
        await element.wyslij();
        kolejka.shift();
        element.powiadom?.('zapisany');
      } catch (b) {
        const blad = b instanceof BladZadania ? b.kod : 'nieznany';
        porazka = { blad, czego: element.czego };
        if (!OSTATECZNE.includes(blad)) {
          for (const e of kolejka) e.powiadom?.('czeka');
          break;
        }
        kolejka.shift();
        element.powiadom?.('odrzucony', blad);
      }
    }
    ustaw({ trwa: false, ...porazka });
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

    /**
     * Zapis jednej listy. Zwraca jego identyfikator, do którego należą późniejsze decyzje. `grupa` łączy listy z jednego
     * „Sprawdź”, a w demo jest to `id` z jego startu (ADR-012). `stany` odczytujemy dopiero przy wysyłaniu, bo odrzucona
     * lista szczegółowa oddaje swoje punkty przeglądowi. Pustych serwer nie przyjmuje, więc ich nie wysyłamy (W-18/K4).
     */
    dodaj(
      { lista, zakres, odczyt }: Sprawdzenie, stany: () => Stany, grupa: string,
      powiadom?: (wynik: WynikZapisu, kod?: string) => void,
    ): string {
      const id = crypto.randomUUID();
      let gotowe: NoweSprawdzenieWersji2 | undefined;
      kolejka.push({
        czego: 'sprawdzenie',
        async wyslij() {
          if (Object.keys(stany()).length === 0) return;
          gotowe ??= {
            id, grupa, lista: lista.id, wersja: lista.wersja, zakres, skrot: await skrot(odczyt), wyniki: stany(),
          };
          await wyslijDane('POST', SCIEZKA_SPRAWDZEN, gotowe);
        },
        ...(powiadom && { powiadom }),
      });
      void wyslij();
      return id;
    },

    /** `odczyt`: dokument po zmianie zrobionej przez Redactę, gdy zmienił się jego skrót (ADR-006). */
    decyzja(
      sprawdzenie: string, punkt: string, tresc: Pick<ZapisDecyzji, 'decyzja' | 'powod'>, odczyt: Odczyt | undefined,
      powiadom: (wynik: WynikZapisu) => void,
    ) {
      numer += 1;
      const dane: ZapisDecyzji = { numer, ...tresc };
      kolejka.push({
        czego: 'decyzja',
        async wyslij() {
          if (odczyt) dane.skrot ??= await skrot(odczyt);
          await wyslijDane('PUT', sciezkaDecyzji(sprawdzenie, punkt), dane);
        },
        powiadom,
      });
      void wyslij();
    },

    /** Ostatnie zapisane sprawdzenie tego samego dokumentu, ze wszystkimi listami (W-08/K4, W-18/K6). Bez połączenia: `undefined`. */
    async poprzednie(odczyt: Odczyt): Promise<SprawdzenieZHistoriiWersji2[] | undefined> {
      try {
        const historia = await sesja.zadanie('GET', SCIEZKA_SPRAWDZEN_WERSJI_2);
        if (!czyHistoriaWersji2(historia) || historia.length === 0) return undefined;
        const szukany = await skrot(odczyt);
        const ostatni = historia.find((h) => h.zakres === 'dokument' && h.skrot === szukany);
        return ostatni && historia.filter((h) => h === ostatni || (ostatni.grupa && h.grupa === ostatni.grupa));
      } catch (blad) {
        if (blad instanceof BladZadania) return undefined;
        throw blad;
      }
    },
  };
}
export type Zapis = ReturnType<typeof utworzZapis>;
