import { sprawdzHaslo } from '@redacta/kontrakt';
import { KOMUNIKATY } from './komunikaty.ts';

/** Komunikat i nazwy błędnych pól; pierwsze dostaje fokus. */
export interface BladFormularza {
  komunikat: string;
  pola: string[];
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function emailPoprawny(email: string): boolean {
  const e = email.trim();
  return e.length <= 254 && EMAIL.test(e);
}

export function bladHasla(haslo: string): BladFormularza | undefined {
  const blad = sprawdzHaslo(haslo);
  if (!blad) return undefined;
  const komunikat = blad === 'haslo_za_krotkie' ? KOMUNIKATY.hasloZaKrotkie : KOMUNIKATY.hasloZaDlugie;
  return { komunikat, pola: ['haslo'] };
}

export function bladRejestracji(p: {
  imie: string;
  email: string;
  haslo: string;
  regulamin: boolean;
}): BladFormularza | undefined {
  const imie = p.imie.trim();
  const pola = [
    ...(imie.length < 2 || imie.length > 120 ? ['imie'] : []),
    ...(emailPoprawny(p.email) ? [] : ['email']),
    ...(p.haslo ? [] : ['haslo']),
  ];
  if (pola.length) return { komunikat: KOMUNIKATY.dane, pola };
  const haslo = bladHasla(p.haslo);
  if (haslo) return haslo;
  return p.regulamin ? undefined : { komunikat: KOMUNIKATY.regulamin, pola: ['regulamin'] };
}

export function bladLogowania(email: string, haslo: string): BladFormularza | undefined {
  const pola = [...(emailPoprawny(email) ? [] : ['email']), ...(haslo ? [] : ['haslo'])];
  return pola.length ? { komunikat: KOMUNIKATY.logowanie, pola } : undefined;
}

export const bladKodu = (kod: string): BladFormularza | undefined =>
  /^\d{6}$/.test(kod.replace(/\s/g, '')) ? undefined : { komunikat: KOMUNIKATY.kod, pola: ['kod'] };
