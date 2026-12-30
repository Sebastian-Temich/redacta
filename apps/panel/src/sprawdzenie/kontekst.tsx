import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { SprawdzenieZHistorii } from '@redacta/kontrakt';
import { komentarzeRedacty, useDecyzje, type Czynnosci, type Decyzje } from '../decyzje/useDecyzje.ts';
import type { Odczyt } from '../odczyt/dokument.ts';
import { odczytaj, type Sprawdzenie } from '../odczyt/sprawdzenie.ts';
import { useSesja } from '../sesja/kontekst.ts';
import { useWord } from '../word/kontekst.ts';
import { bezKomentarzy, policz, porownaj, type PunktWyniku } from './wynik.ts';
import { utworzZapis, type StanZapisu } from './zapis.ts';

export type Filtr = 'wszystkie' | 'brak' | 'jest';

export interface Biezace {
  sprawdzenie: Sprawdzenie;
  /** Chwila sprawdzenia, do raportu. */
  kiedy: Date;
  punkty: PunktWyniku[];
  /** Punkty z innym tekstem niż przy sprawdzeniu; pusty zbiór: dokument zmienił się w innym miejscu. */
  zmienione?: ReadonlySet<string>;
  /** Identyfikator zapisu na serwerze. Po wygaśnięciu licencji go nie ma, a wtedy nie ma też decyzji (W-04 R5). */
  id?: string;
  decyzje: Decyzje;
}

interface Kontekst {
  czynnosci: Czynnosci;
  /** Ostatnie zapisane sprawdzenie tego samego dokumentu (W-08/K4). */
  znajdzPoprzednie(odczyt: Odczyt): Promise<SprawdzenieZHistorii | undefined>;
  biezace: Biezace | undefined;
  filtr: Filtr;
  ustawFiltr(filtr: Filtr): void;
  /** Zgłasza sprawdzenie w demo przed `zacznij`. Wyjątek `BladZadania`: sprawdzać nie wolno (W-22). */
  zglosStart(lista: string): Promise<void>;
  /** Liczy wynik i zapisuje statusy. */
  zacznij(sprawdzenie: Sprawdzenie): void;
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
  const [biezace, ustawBiezace] = useState<Biezace>();
  const [filtr, ustawFiltr] = useState<Filtr>('wszystkie');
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
    (sprawdzenie: Sprawdzenie) => {
      const punkty = policz(sprawdzenie.punkty, sprawdzenie.odczyt);
      // Po wygaśnięciu zostają same braki na komputerze (W-04 R5).
      const id = wygasla ? undefined : kolejka.dodaj(sprawdzenie, punkty, zgloszone.current);
      zgloszone.current = undefined;
      ustawBiezace({ sprawdzenie, kiedy: new Date(), punkty, decyzje: {}, ...(id === undefined ? {} : { id }) });
      ustawFiltr('wszystkie');
    },
    [kolejka, wygasla],
  );
  const wyczysc = useCallback(() => ustawBiezace(undefined), []);

  // Nowe uprawnienia oznaczają powrót do panelu albo połączenia: ponawiamy zapis i patrzymy, czy tekst się zmienił.
  const sprawdzone = useRef(uprawnienia);
  const ostatnie = useRef<Biezace>(undefined);
  useEffect(() => {
    ostatnie.current = biezace;
  }, [biezace]);
  useEffect(() => {
    if (sprawdzone.current === uprawnienia) return;
    sprawdzone.current = uprawnienia;
    void kolejka.ponow();
    const b = ostatnie.current;
    // Na ekranie startowym plik czyta ekran startowy, a Word oddaje go jednemu odczytowi naraz.
    if (!b || b.sprawdzenie.zakres !== 'dokument' || !/^#\/(wyniki|szczegol|raport)/.test(window.location.hash)) return;
    void odczytaj(word).then((nowy) => {
      if (!nowy) return;
      ustawBiezace((teraz) => {
        // Decyzja w trakcie odczytu: nie wiadomo, czy plik jest sprzed niej, więc porówna go następny powrót.
        if (teraz?.sprawdzenie !== b.sprawdzenie || teraz.decyzje !== b.decyzje) return teraz;
        const po = { ...teraz };
        delete po.zmienione;
        const zmienione = porownaj(b.punkty, b.sprawdzenie.odczyt, bezKomentarzy(nowy, komentarzeRedacty(b.decyzje)));
        return zmienione ? { ...po, zmienione } : po;
      });
    });
  }, [uprawnienia, kolejka, word]);
  const czynnosci = useDecyzje(word, kolejka, ostatnie, ustawBiezace);

  const wartosc = useMemo(
    () => ({
      biezace, filtr, ustawFiltr, zglosStart, zacznij, wyczysc, czynnosci, znajdzPoprzednie: kolejka.poprzednie,
      zapis: { ...zapis, mozna: kolejka.czeka(), ponow: () => void kolejka.ponow() },
    }),
    [biezace, filtr, zglosStart, zacznij, wyczysc, czynnosci, zapis, kolejka],
  );
  return <KontekstSprawdzenia value={wartosc}>{children}</KontekstSprawdzenia>;
}

/** Ekran, który potrzebuje wyniku. Bez niego, np. po ponownym otwarciu panelu, wraca do wyboru listy. */
export function ZWynikiem({ children }: { children: (biezace: Biezace) => ReactNode }) {
  const { biezace } = useSprawdzenie();
  useEffect(() => {
    if (!biezace) window.location.hash = '/';
  }, [biezace]);
  return biezace ? children(biezace) : null;
}
