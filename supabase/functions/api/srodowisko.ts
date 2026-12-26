import type { Context } from 'hono';
import type { Auth, UzytkownikAuth } from './auth.ts';
import type { Baza, Tozsamosc } from './baza.ts';
import type { RolaIskt } from '../../../packages/kontrakt/src/index.ts';

export interface Zaleznosci {
  auth: Auth;
  baza: Baza;
}

export interface Sesja {
  token: string;
  kto: Tozsamosc;
  uzytkownik: UzytkownikAuth;
  role: RolaIskt[];
  drugiSkladnik: boolean;
  urzadzeniePotwierdzone: boolean;
}

/** Zmienne żądania; `sesja` jest dostępna za `wymagajSesji`. */
export interface Srodowisko {
  Variables: { id: string; sesja: Sesja };
}

export type Kontekst = Context<Srodowisko>;
