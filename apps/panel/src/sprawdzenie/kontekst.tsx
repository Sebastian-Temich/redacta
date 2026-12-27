import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { odczytaj, type Sprawdzenie } from '../odczyt/sprawdzenie.ts';
import { useSesja } from '../sesja/kontekst.ts';
import { useWord } from '../word/kontekst.ts';
import { policz, porownaj, type PunktWyniku } from './wynik.ts';
import { utworzZapis, type StanZapisu } from './zapis.ts';

export type Filtr = 'wszystkie' | 'brak' | 'jest';

export interface Biezace {
  sprawdzenie: Sprawdzenie;
  punkty: PunktWyniku[];
  /** Punkty z innym tekstem niż przy sprawdzeniu; pusty zbiór: dokument zmienił się w innym miejscu. */
  zmienione?: ReadonlySet<string>;
}

interface Kontekst {
  biezace: Biezace | undefined;
  filtr: Filtr;
  ustawFiltr(filtr: Filtr): void;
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

  const zacznij = useCallback(
    (sprawdzenie: Sprawdzenie) => {
      const punkty = policz(sprawdzenie.punkty, sprawdzenie.odczyt);
      ustawBiezace({ sprawdzenie, punkty });
      ustawFiltr('wszystkie');
      // Po wygaśnięciu zostają same braki na komputerze (W-04 R5).
      if (!wygasla) kolejka.dodaj(sprawdzenie, punkty);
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
    if (!b || b.sprawdzenie.zakres !== 'dokument' || !/^#\/(wyniki|szczegol)/.test(window.location.hash)) return;
    void odczytaj(word).then((nowy) => {
      if (!nowy) return;
      const zmienione = porownaj(b.punkty, b.sprawdzenie.odczyt, nowy);
      ustawBiezace((teraz) =>
        teraz?.sprawdzenie === b.sprawdzenie
          ? { sprawdzenie: b.sprawdzenie, punkty: b.punkty, ...(zmienione ? { zmienione } : {}) }
          : teraz,
      );
    });
  }, [uprawnienia, kolejka, word]);

  const wartosc = useMemo(
    () => ({
      biezace, filtr, ustawFiltr, zacznij, wyczysc,
      zapis: { ...zapis, mozna: kolejka.czeka(), ponow: () => void kolejka.ponow() },
    }),
    [biezace, filtr, zacznij, wyczysc, zapis, kolejka],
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
