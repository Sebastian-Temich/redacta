import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { SprawdzenieZHistoriiWersji2 } from '@redacta/kontrakt';
import { komentarzeRedacty, useDecyzje, type Czynnosci, type Decyzje } from '../decyzje/useDecyzje.ts';
import type { Odczyt } from '../odczyt/dokument.ts';
import { odczytaj, type Przeglad, type Sprawdzenie } from '../odczyt/sprawdzenie.ts';
import { useSesja } from '../sesja/kontekst.ts';
import { useWord } from '../word/kontekst.ts';
import { bezKomentarzy, policzCzesc, zeZmianami, type PunktWyniku } from './wynik.ts';
import { utworzZapis, type StanZapisu } from './zapis.ts';

/** Jedna część wyniku: lista szczegółowa albo przegląd ogólny. */
export interface Biezace {
  sprawdzenie: Sprawdzenie;
  /** Chwila sprawdzenia, do raportu. */
  kiedy: Date;
  /** Punkty na ekran. W przeglądzie bez tych, które nie wymagają uwagi. */
  punkty: PunktWyniku[];
  /** Punkty z innym tekstem niż przy sprawdzeniu; pusty zbiór: dokument zmienił się w innym miejscu. */
  zmienione?: ReadonlySet<string>;
  /** Identyfikator zapisu na serwerze. Po wygaśnięciu licencji go nie ma, a wtedy nie ma też decyzji (W-04 R5). */
  id?: string;
  decyzje: Decyzje;
}

/** Wynik jednego „Sprawdź” (W-18). */
export interface Wynik {
  /** Najpierw lista szczegółowa, potem przegląd ogólny, z jednego odczytu dokumentu. */
  czesci: Biezace[];
  /** Nazwa wybranej listy, której nie ma w licencji, więc jest sam przegląd. */
  pozaLicencja?: string | undefined;
}

interface Kontekst {
  czynnosci: Czynnosci;
  /** Zapisy ostatniego sprawdzenia tego samego dokumentu (W-08/K4). */
  znajdzPoprzednie(odczyt: Odczyt): Promise<SprawdzenieZHistoriiWersji2[] | undefined>;
  wynik: Wynik | undefined;
  /** Rozwinięte grupy wyników; pamiętane, gdy osoba wraca z punktu. */
  rozwiniete: ReadonlySet<string>;
  przelacz(grupa: string): void;
  /** Zgłasza sprawdzenie w demo przed `zacznij`. Wyjątek `BladZadania`: sprawdzać nie wolno (W-22). */
  zglosStart(lista: string): Promise<void>;
  /** Liczy wynik i zapisuje statusy. */
  zacznij(sprawdzenia: Sprawdzenie[], pozaLicencja?: string): void;
  wyczysc(): void;
  zapis: StanZapisu & { mozna: boolean; ponow(): void };
}

const KontekstSprawdzenia = createContext<Kontekst | undefined>(undefined);

export function useSprawdzenie(): Kontekst {
  const kontekst = useContext(KontekstSprawdzenia);
  if (!kontekst) throw new Error('Ekran bez sprawdzenia: useSprawdzenie działa tylko za logowaniem.');
  return kontekst;
}

/** Bieżące sprawdzenie, tylko w pamięci panelu. Znika razem z osobą: po wylogowaniu i zmianie konta (W-07/R5). */
export function ZeSprawdzeniem({ children }: { children: ReactNode }) {
  const { sesja, etap } = useSesja();
  const word = useWord();
  const uprawnienia = etap.etap === 'dostep' ? etap.uprawnienia : undefined;
  const wygasla = uprawnienia?.stan === 'wygasla';
  const [wynik, ustawWynik] = useState<Wynik>();
  const [rozwiniete, ustawRozwiniete] = useState<ReadonlySet<string>>(new Set());
  const [kolejka] = useState(() => utworzZapis(sesja));
  const zapis = useSyncExternalStore(kolejka.nasluchuj, kolejka.stan);
  useEffect(() => kolejka.uruchom(), [kolejka]);

  /**
   * Identyfikator zgłoszonego sprawdzenia, które nie ma jeszcze wyniku. Serwer mógł je policzyć, chociaż odpowiedź
   * zginęła albo osoba wyszła z ekranu, więc następna próba idzie z tym samym (W-22/K4).
   */
  const zgloszone = useRef<string>(undefined);
  const zglosStart = useCallback(
    (lista: string) => {
      zgloszone.current ??= crypto.randomUUID();
      return sesja.zacznijSprawdzenie({ id: zgloszone.current, lista });
    },
    [sesja],
  );
  const zacznij = useCallback(
    (sprawdzenia: Sprawdzenie[], pozaLicencja?: string) => {
      const grupa = zgloszone.current ?? crypto.randomUUID();
      zgloszone.current = undefined;
      const kiedy = new Date();
      const przeglad = sprawdzenia.find((s): s is Przeglad => s.sygnaly !== undefined);
      let stanyPrzegladu: ReturnType<typeof policzCzesc>['doZapisu'] = {};

      /** Serwer odmówił listy, więc jej punkty wracają do przeglądu, a wynik ma samą część ogólną (W-18, stany ekranu). */
      const bezListy = (nazwa: string, p: Przeglad) => {
        const sprawdzenie = { ...p, zastapione: [] };
        const { punkty, doZapisu } = policzCzesc(sprawdzenie);
        stanyPrzegladu = doZapisu;
        ustawWynik((teraz) =>
          teraz?.czesci[0]?.kiedy === kiedy
            ? { pozaLicencja: nazwa, czesci: teraz.czesci.slice(1).map((c) => ({ ...c, sprawdzenie, punkty })) }
            : teraz,
        );
      };

      const czesci = sprawdzenia.map((sprawdzenie): Biezace => {
        const { punkty, doZapisu } = policzCzesc(sprawdzenie);
        const czesc = { sprawdzenie, kiedy, punkty, decyzje: {} };
        // Po wygaśnięciu zostają same braki na komputerze (W-04 R5).
        if (wygasla) return czesc;
        if (sprawdzenie === przeglad) {
          stanyPrzegladu = doZapisu;
          return { ...czesc, id: kolejka.dodaj(sprawdzenie, () => stanyPrzegladu, grupa) };
        }
        const id = kolejka.dodaj(sprawdzenie, () => doZapisu, grupa, (_, kod) => {
          if (kod === 'lista_spoza_licencji' && przeglad) bezListy(sprawdzenie.lista.nazwa, przeglad);
        });
        return { ...czesc, id };
      });
      ustawWynik({ czesci, pozaLicencja });
      ustawRozwiniete(new Set());
    },
    [kolejka, wygasla],
  );
  const wyczysc = useCallback(() => ustawWynik(undefined), []);
  const przelacz = useCallback(
    (grupa: string) =>
      ustawRozwiniete((teraz) => new Set(teraz.has(grupa) ? [...teraz].filter((g) => g !== grupa) : [...teraz, grupa])),
    [],
  );

  // Nowe uprawnienia oznaczają powrót do panelu albo połączenia: ponawiamy zapis i patrzymy, czy tekst się zmienił.
  const sprawdzone = useRef(uprawnienia);
  const ostatni = useRef<Wynik>(undefined);
  useEffect(() => {
    ostatni.current = wynik;
  }, [wynik]);
  useEffect(() => {
    if (sprawdzone.current === uprawnienia) return;
    sprawdzone.current = uprawnienia;
    void kolejka.ponow();
    const przed = ostatni.current?.czesci;
    // Na ekranie wyboru plik czyta ekran wyboru, a Word oddaje go jednemu odczytowi naraz.
    if (przed?.[0]?.sprawdzenie.zakres !== 'dokument' || !/^#\/(wyniki|szczegol|raport)/.test(window.location.hash)) return;
    void odczytaj(word).then((nowy) => {
      if (!nowy) return;
      const komentarze = przed.flatMap((c) => komentarzeRedacty(c.decyzje));
      ustawWynik((teraz) => {
        // Decyzja w trakcie odczytu: nie wiadomo, czy plik jest sprzed niej, więc porówna go następny powrót.
        const bezZmian = teraz?.czesci.length === przed.length
          && teraz.czesci.every((c, i) => c.sprawdzenie === przed[i]!.sprawdzenie && c.decyzje === przed[i]!.decyzje);
        return bezZmian ? { ...teraz, czesci: zeZmianami(teraz.czesci, bezKomentarzy(nowy, komentarze)) } : teraz;
      });
    });
  }, [uprawnienia, kolejka, word]);
  const czynnosci = useDecyzje(word, kolejka, ostatni, ustawWynik);

  const wartosc = useMemo(
    () => ({
      wynik, rozwiniete, przelacz, zglosStart, zacznij, wyczysc, czynnosci, znajdzPoprzednie: kolejka.poprzednie,
      zapis: { ...zapis, mozna: kolejka.czeka(), ponow: () => void kolejka.ponow() },
    }),
    [wynik, rozwiniete, przelacz, zglosStart, zacznij, wyczysc, czynnosci, zapis, kolejka],
  );
  return <KontekstSprawdzenia value={wartosc}>{children}</KontekstSprawdzenia>;
}

/** Ekran, który potrzebuje wyniku. Bez niego, np. po ponownym otwarciu panelu, wraca na ekran startowy. */
export function ZWynikiem({ children }: { children: (wynik: Wynik) => ReactNode }) {
  const { wynik } = useSprawdzenie();
  useEffect(() => {
    if (!wynik) window.location.hash = '/';
  }, [wynik]);
  return wynik ? children(wynik) : null;
}
