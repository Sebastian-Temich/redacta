import { createContext, useContext } from 'react';
import type { DokumentWorda } from './interfejs.ts';
import { wordOffice } from './office.ts';

/** Otwarty dokument dla ekranów; testy podstawiają atrapę przez App. */
export const KontekstWorda = createContext<DokumentWorda>(wordOffice);
export const useWord = () => useContext(KontekstWorda);
