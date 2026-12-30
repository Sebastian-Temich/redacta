import { SCIEZKA_OCZEKUJACYCH, type Oczekujacy } from '@redacta/kontrakt';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { zadanie } from '../../api.ts';
import { BLAD_ODCZYTU, trescBledu } from '../../komunikaty.ts';

interface Odczyt {
  dane?: Oczekujacy[] | undefined;
  blad?: string | undefined;
}

const Zrodlo = createContext<Odczyt & { odswiez: () => Promise<void> }>({ odswiez: async () => {} });
export const useOczekujace = () => useContext(Zrodlo);

/**
 * Jeden odczyt dla licznika w menu i dla listy, więc zawsze pokazują to samo. Odświeża się przy każdej zmianie strony
 * i po decyzji. Po nieudanym odświeżeniu poprzednie dane zostają obok `blad`.
 */
export function ZrodloOczekujacych({ aktywne, children }: {
  /** Zalogowany administrator; inni nie pytają API o te dane. */
  aktywne: boolean;
  children: ReactNode;
}) {
  const { pathname } = useLocation();
  const [stan, ustaw] = useState<Odczyt>({});
  const numer = useRef(0);
  const odswiez = useCallback(async () => {
    const moj = ++numer.current;
    try {
      const dane = await zadanie<Oczekujacy[]>('GET', SCIEZKA_OCZEKUJACYCH);
      if (moj === numer.current) ustaw({ dane });
    } catch (blad) {
      const { tekst } = trescBledu(blad, BLAD_ODCZYTU);
      if (moj === numer.current) ustaw((s) => ({ dane: s.dane, blad: tekst }));
    }
  }, []);
  useEffect(() => {
    if (aktywne) void odswiez();
  }, [aktywne, pathname, odswiez]);
  // Po wylogowaniu dane osób nie zostają w pamięci strony.
  if (!aktywne && (stan.dane || stan.blad)) ustaw({});
  const wartosc = useMemo(() => ({ ...stan, odswiez }), [stan, odswiez]);
  return <Zrodlo value={wartosc}>{children}</Zrodlo>;
}
