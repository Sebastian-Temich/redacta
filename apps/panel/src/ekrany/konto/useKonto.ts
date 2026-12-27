import type { Uprawnienia } from '@redacta/kontrakt';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BladZadania } from '../../sesja/klient.ts';
import { useSesja } from '../../sesja/kontekst.ts';
import type { DaneKontaPanelu } from '../../sesja/sesja.ts';

/**
 * Dane „Mojego konta” i zmiany list, wspólne dla ekranu konta (W-13) i startu (W-08/R6). Każde sprawdzenie
 * dostępu, np. po powrocie do panelu, pobiera je od nowa.
 */
export function useKonto(uprawnienia: Uprawnienia) {
  const { sesja } = useSesja();
  const [stan, ustawStan] = useState<{ dane?: DaneKontaPanelu; blad?: boolean }>({});
  const ostatnie = useRef(0);
  const pobierz = useCallback(async () => {
    const moje = (ostatnie.current += 1);
    let nowy: typeof stan;
    try {
      nowy = { dane: await sesja.konto() };
    } catch (blad) {
      if (!(blad instanceof BladZadania)) throw blad;
      nowy = { blad: true };
    }
    if (moje === ostatnie.current) ustawStan(nowy);
  }, [sesja]);
  useEffect(() => {
    void pobierz();
  }, [pobierz, uprawnienia]);
  return { ...stan, pobierz };
}
