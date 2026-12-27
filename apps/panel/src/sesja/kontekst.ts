import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Etap, Sesja } from './sesja.ts';

export const KontekstSesji = createContext<Sesja | undefined>(undefined);

/** Sesja i jej bieżący etap. Działa na ekranach, które wymagają logowania. */
export function useSesja(): { sesja: Sesja; etap: Etap } {
  const sesja = useContext(KontekstSesji);
  if (!sesja) throw new Error('Ekran bez sesji: useSesja działa tylko za logowaniem.');
  return { sesja, etap: useSyncExternalStore(sesja.nasluchuj, sesja.etap) };
}
