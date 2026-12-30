import { useState } from 'react';
import { useLocation, useNavigationType, useSearchParams } from 'react-router';

/**
 * Filtr zapisany w adresie. Pole trzyma własną kopię, bo router zmienia adres z opóźnieniem i szybko wpisywany tekst
 * by się cofał. Kopia wraca do adresu, gdy zmienił go ktoś inny, np. „Klienci” w menu.
 */
export function useFiltr<F extends object>(zAdresu: (p: URLSearchParams) => F, doAdresu: (f: F) => Record<string, string>) {
  const [parametry, ustawParametry] = useSearchParams();
  const { key, state } = useLocation() as { key: string; state: { filtr?: boolean } | null };
  const nawigacja = useNavigationType();
  const [filtr, ustaw] = useState(() => zAdresu(parametry));
  const [wpis, ustawWpis] = useState(key);
  if (wpis !== key) {
    ustawWpis(key);
    // „Wstecz” też trafia na wpisy z tym znacznikiem, ale wtedy filtr ma wrócić z adresu.
    if (nawigacja === 'POP' || !state?.filtr) ustaw(zAdresu(parametry));
  }
  const zmien = (zmiana: Partial<F>) => {
    const nowy = { ...filtr, ...zmiana };
    ustaw(nowy);
    ustawParametry(doAdresu(nowy), { replace: true, state: { filtr: true }, preventScrollReset: true });
  };
  return { filtr, zmien };
}
