import {
  czyKontoPanelu, czyPaczkaListWersji2, czyUprawnienia, czyWynikStartu, SCIEZKA_LIST_WERSJI_2, SCIEZKA_STARTU,
  SCIEZKA_UPRAWNIEN, SCIEZKI_KONTA, SCIEZKI_SESJI, SCIEZKI_URZADZEN, type KontoPanelu, type ListaPaneluWersji2,
  type OdpowiedzSesji, type PostepDemo, type PowodOdmowy, type StartSprawdzenia, type Uprawnienia,
} from '@redacta/kontrakt';
import { BladZadania, utworzKlienta } from './klient.ts';
import type { Pamiec } from './pamiec.ts';

export interface DaneKontaPanelu {
  konto: KontoPanelu;
  /** Serwer nie odpowiada, a to dane z tej chwili (W-13, częściowy sukces). */
  zPamieci?: number;
}

/** Co panel wie o osobie i jej dostępie; każdy etap ma swój ekran (W-03). */
export type Etap =
  | { etap: 'sprawdzanie' }
  | { etap: 'logowanie' }
  /** `blad`: kod błędu z wysyłki wiadomości. */
  | { etap: 'kod'; email: string; blad?: string }
  /**
   * `zPamieci`: serwer nie odpowiada, a dostęp był potwierdzony w ostatnich 24 godzinach (W-03 R5).
   * `demo`: bieżący licznik. Po starcie zmienia się tylko on, a nie `uprawnienia`, bo ich zmiana oznacza powrót do
   * panelu i ponowny odczyt list i dokumentu.
   */
  | { etap: 'dostep'; email: string; uprawnienia: Uprawnienia; zPamieci: boolean; demo?: PostepDemo }
  | { etap: 'odmowa'; powod: PowodOdmowy }
  | { etap: 'awaria' };

/** Panel sprawdza dostęp po powrocie do niego, ale nie częściej niż co tyle. */
const ODSTEP_SPRAWDZEN_MS = 30_000;
/** Po tym czasie start sprawdzenia to awaria (karta W-22). */
const LIMIT_STARTU_MS = 10_000;

const zDostepem = (email: string, uprawnienia: Uprawnienia, zPamieci: boolean): Etap => ({
  etap: 'dostep', email, uprawnienia, zPamieci, ...(uprawnienia.demo ? { demo: uprawnienia.demo } : {}),
});

/** Sesja panelu poza Reactem, żeby każdy ekran widział ten sam stan. */
export function utworzSesje(pamiec: Pamiec) {
  const klient = utworzKlienta(pamiec);
  const sluchacze = new Set<() => void>();
  let etap: Etap = { etap: 'sprawdzanie' };
  /** Zmienia się przy logowaniu i wylogowaniu, więc spóźniona odpowiedź poprzedniej sesji nic nie zmieni. */
  let numer = 0;
  let sprawdzanie: Promise<void> | undefined;
  let ostatnie = 0;

  function ustaw(nowy: Etap) {
    etap = nowy;
    sluchacze.forEach((f) => f());
  }

  function koniec() {
    numer += 1;
    pamiec.zakoncz();
    ustaw({ etap: 'logowanie' });
  }

  async function wyslijKod(): Promise<string | undefined> {
    const email = pamiec.tokeny()?.email;
    if (!email) return undefined;
    try {
      await klient.zadanie('POST', SCIEZKI_URZADZEN.kod);
      pamiec.zapiszWyslanieKodu(email);
      return undefined;
    } catch (blad) {
      if (!(blad instanceof BladZadania)) throw blad;
      if (blad.status === 401) koniec();
      return blad.kod;
    }
  }

  /** Ekran kodu. Wiadomość wychodzi sama, chyba że poprzedni kod jest jeszcze ważny. */
  async function poprosOKod(moj: number) {
    const email = pamiec.tokeny()?.email;
    if (!email || etap.etap === 'kod') return;
    const blad = pamiec.kodWyslany(email) ? undefined : await wyslijKod();
    if (moj !== numer) return;
    if (blad === 'urzadzenie_potwierdzone') return odczytajDostep(moj);
    ustaw({ etap: 'kod', email, ...(blad ? { blad } : {}) });
  }

  /** Odmowa dotyczy całego panelu, więc obsługuje ją sesja, a nie ekran, który wysłał zapytanie. */
  async function poOdmowie(blad: BladZadania, moj: number): Promise<boolean> {
    if (moj !== numer) return true;
    if (blad.status === 401) {
      koniec();
      return true;
    }
    if (blad.kod === 'kod_wymagany') {
      await poprosOKod(moj);
      return true;
    }
    if (blad.kod === 'brak_dostepu' && blad.powod) {
      pamiec.usunUprawnienia();
      ustaw({ etap: 'odmowa', powod: blad.powod });
      return true;
    }
    return false;
  }

  async function odczytajDostep(moj: number): Promise<void> {
    const email = pamiec.tokeny()?.email ?? '';
    try {
      const uprawnienia = await klient.zadanie('GET', SCIEZKA_UPRAWNIEN);
      if (moj !== numer) return;
      if (!czyUprawnienia(uprawnienia)) throw new BladZadania(0, 'nieznana_odpowiedz');
      pamiec.zapiszUprawnienia(uprawnienia);
      ustaw(zDostepem(email, uprawnienia, false));
    } catch (blad) {
      if (!(blad instanceof BladZadania)) throw blad;
      if (await poOdmowie(blad, moj)) return;
      const zapisane = pamiec.uprawnienia();
      ustaw(zapisane ? zDostepem(email, zapisane, true) : { etap: 'awaria' });
    }
  }

  function ustawDemo(demo: PostepDemo) {
    if (etap.etap !== 'dostep' || !etap.demo) return;
    pamiec.zapiszUprawnienia({ ...etap.uprawnienia, demo });
    ustaw({ ...etap, demo });
  }

  /** Pyta serwer o dostęp. Bieżący ekran zostaje do czasu odpowiedzi. */
  function sprawdz(): Promise<void> {
    if (!pamiec.tokeny()) {
      if (etap.etap !== 'logowanie') koniec();
      return Promise.resolve();
    }
    if (sprawdzanie) return sprawdzanie;
    ostatnie = Date.now();
    const moje = odczytajDostep(numer).finally(() => {
      if (sprawdzanie === moje) sprawdzanie = undefined;
    });
    sprawdzanie = moje;
    return moje;
  }

  return {
    etap: () => etap,
    nasluchuj(f: () => void) {
      sluchacze.add(f);
      return () => void sluchacze.delete(f);
    },
    sprawdz,

    /** Sprawdza dostęp przy starcie, po powrocie do panelu i internetu oraz po zmianie sesji w drugim panelu. */
    uruchom() {
      const poPowrocie = () => {
        if (document.visibilityState === 'hidden' || !pamiec.tokeny()) return;
        if (Math.abs(Date.now() - ostatnie) >= ODSTEP_SPRAWDZEN_MS) void sprawdz();
      };
      const poInternecie = () => {
        if (etap.etap === 'awaria' || (etap.etap === 'dostep' && etap.zPamieci)) void sprawdz();
      };
      const wDrugimPanelu = (e: StorageEvent) => {
        if (e.key !== null && e.key !== pamiec.kluczSesji) return;
        const tokeny = pamiec.tokeny();
        const innaOsoba = tokeny !== undefined && 'email' in etap && etap.email !== tokeny.email;
        // Samo odnowienie tokenu w drugim panelu niczego tu nie zmienia.
        if (innaOsoba || (tokeny !== undefined) !== (etap.etap !== 'logowanie')) {
          numer += 1;
          sprawdzanie = undefined;
          void sprawdz();
        }
      };
      window.addEventListener('focus', poPowrocie);
      document.addEventListener('visibilitychange', poPowrocie);
      window.addEventListener('online', poInternecie);
      window.addEventListener('storage', wDrugimPanelu);
      void sprawdz();
      return () => {
        window.removeEventListener('focus', poPowrocie);
        document.removeEventListener('visibilitychange', poPowrocie);
        window.removeEventListener('online', poInternecie);
        window.removeEventListener('storage', wDrugimPanelu);
      };
    },

    /** Zapytanie ekranu do API. Po odmowie dostępu panel sam przechodzi na właściwy ekran. */
    async zadanie<W = unknown>(metoda: string, sciezka: string, tresc?: unknown): Promise<W> {
      const moj = numer;
      try {
        return await klient.zadanie<W>(metoda, sciezka, tresc);
      } catch (blad) {
        if (blad instanceof BladZadania) await poOdmowie(blad, moj);
        throw blad;
      }
    },

    /**
     * Zgłasza sprawdzenie w demo, zanim panel zacznie szukać zapisów (W-22). Ponowienie z tym samym `id` liczy się raz.
     * Kończy się wyjątkiem `BladZadania`, gdy sprawdzać nie wolno: `limit_demo` albo awaria.
     */
    async zacznijSprawdzenie(start: StartSprawdzenia): Promise<void> {
      const moj = numer;
      try {
        const wynik = await klient.zadanie('POST', SCIEZKA_STARTU, start, undefined, LIMIT_STARTU_MS);
        if (!czyWynikStartu(wynik)) throw new BladZadania(200, 'nieznana_odpowiedz');
        if (moj !== numer) return;
        if (wynik.demo) ustawDemo(wynik.demo);
        // ISKT przypisał osobę do organizacji, więc demo się skończyło (R5).
        else void sprawdz();
      } catch (blad) {
        if (!(blad instanceof BladZadania)) throw blad;
        if (!(await poOdmowie(blad, moj)) && blad.kod === 'limit_demo' && etap.etap === 'dostep' && etap.demo) {
          ustawDemo({ ...etap.demo, wykorzystane: etap.demo.limit });
        }
        throw blad;
      }
    },

    /**
     * Przegląd ogólny i listy z licencji w obowiązujących wersjach. Bez połączenia oddaje reguły z ostatnich 24 godzin, a bez nich
     * kończy się wyjątkiem `BladZadania`.
     */
    async listy(): Promise<ListaPaneluWersji2[]> {
      const moj = numer;
      const zapisane = pamiec.listy();
      try {
        const naglowki: Record<string, string> = zapisane ? { 'if-none-match': `"${zapisane.znacznik}"` } : {};
        // Bez treści: serwer potwierdził (304), że zapisane reguły są aktualne.
        const paczka = (await klient.zadanie('GET', SCIEZKA_LIST_WERSJI_2, undefined, naglowki)) ?? zapisane;
        if (!czyPaczkaListWersji2(paczka)) throw new BladZadania(200, 'nieznana_odpowiedz');
        if (moj === numer && pamiec.tokeny()) pamiec.zapiszListy(paczka);
        return paczka.listy;
      } catch (blad) {
        if (!(blad instanceof BladZadania)) throw blad;
        if (zapisane && moj === numer && (blad.status === 0 || blad.status >= 500)) return zapisane.listy;
        await poOdmowie(blad, moj);
        throw blad;
      }
    },

    /**
     * Dane „Mojego konta” i zmiany list (W-13). Bez połączenia oddaje zapisane w ostatnich 24 godzinach, a bez nich
     * kończy się wyjątkiem `BladZadania`.
     */
    async konto(): Promise<DaneKontaPanelu> {
      const moj = numer;
      try {
        const konto = await klient.zadanie('GET', SCIEZKI_KONTA.panel);
        if (!czyKontoPanelu(konto)) throw new BladZadania(200, 'nieznana_odpowiedz');
        if (moj === numer && pamiec.tokeny()) pamiec.zapiszKonto(konto);
        return { konto };
      } catch (blad) {
        if (!(blad instanceof BladZadania)) throw blad;
        const zapisane = moj === numer && (blad.status === 0 || blad.status >= 500) ? pamiec.konto() : undefined;
        if (zapisane) return { konto: zapisane.konto, zPamieci: zapisane.kiedy };
        await poOdmowie(blad, moj);
        throw blad;
      }
    },

    /** Kończy się wyjątkiem `BladZadania`, gdy API nie przyjęło danych. */
    async zaloguj(email: string, haslo: string): Promise<void> {
      const o = await klient.wyslij<OdpowiedzSesji>('POST', SCIEZKI_SESJI.zaloguj, { email, haslo });
      const poprzednia = pamiec.kodWyslany(email);
      pamiec.zakoncz();
      if (poprzednia) pamiec.zapiszWyslanieKodu(email);
      pamiec.zapiszTokeny({ ...o, email });
      numer += 1;
      sprawdzanie = undefined;
      if (!o.urzadzenie_potwierdzone) return poprosOKod(numer);
      ustaw({ etap: 'sprawdzanie' });
      await sprawdz();
    },

    /** Zwraca kod błędu, gdy wiadomość nie wyszła. */
    async ponowKod(): Promise<string | undefined> {
      const blad = await wyslijKod();
      if (blad === 'urzadzenie_potwierdzone') await sprawdz();
      return blad;
    },

    async potwierdzKod(kod: string): Promise<void> {
      const moj = numer;
      try {
        await klient.zadanie('POST', SCIEZKI_URZADZEN.potwierdz, { kod });
      } catch (blad) {
        if (blad instanceof BladZadania && blad.status === 401) koniec();
        throw blad;
      }
      if (moj !== numer) return;
      ustaw({ etap: 'sprawdzanie' });
      await sprawdz();
    },

    /** Przy awarii sesja działa dalej, więc nie udajemy wylogowania. 401 oznacza, że sesji już nie ma. */
    async wyloguj(): Promise<void> {
      const tokeny = pamiec.tokeny();
      try {
        await klient.wyslij('POST', SCIEZKI_SESJI.wyloguj, { token_odnowienia: tokeny?.token_odnowienia }, tokeny?.token);
      } catch (blad) {
        if (!(blad instanceof BladZadania && blad.status === 401)) throw blad;
      }
      koniec();
    },
  };
}

export type Sesja = ReturnType<typeof utworzSesje>;
