import { sprawdzHaslo, ZGODY_DEMO } from '@redacta/kontrakt';
import { KOMUNIKATY, KOMUNIKATY_DOSTEPU } from './komunikaty.ts';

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

/** Zgody demo (W-22). Fokus dostaje pierwsza niezaznaczona. */
export function bladZgod(zaznaczone: readonly string[]): BladFormularza | undefined {
  const pola = ZGODY_DEMO.filter((z) => !zaznaczone.includes(z));
  return pola.length ? { komunikat: KOMUNIKATY_DOSTEPU.zgody, pola } : undefined;
}

export const oczyscNip = (nip: string) => nip.replace(/[\s-]/g, '');

const WAGI_NIP = [6, 5, 7, 2, 3, 4, 5, 6, 7];

/** Ta sama reguła co redacta.nip_poprawny w bazie. */
export function nipPoprawny(nip: string): boolean {
  if (!/^\d{10}$/.test(nip) || nip === '0000000000') return false;
  return WAGI_NIP.reduce((suma, waga, i) => suma + waga * Number(nip[i]), 0) % 11 === Number(nip[9]);
}

/** Prośba o dostęp (W-22). Każde pole ma własny komunikat, więc pokazujemy pierwszy błąd. */
export function bladProsby(p: { organizacja: string; rodzaj: string; nip: string }): BladFormularza | undefined {
  const znaki = [...p.organizacja.trim()].length;
  if (znaki < 2 || znaki > 200) return { komunikat: KOMUNIKATY_DOSTEPU.organizacja, pola: ['organizacja'] };
  if (p.rodzaj !== 'samorzad' && p.rodzaj !== 'firma') return { komunikat: KOMUNIKATY_DOSTEPU.rodzaj, pola: ['rodzaj'] };
  const nip = oczyscNip(p.nip);
  return nip && !nipPoprawny(nip) ? { komunikat: KOMUNIKATY_DOSTEPU.nip, pola: ['nip'] } : undefined;
}

export const bladKodu =(kod: string): BladFormularza | undefined =>
  /^\d{6}$/.test(kod.replace(/\s/g, '')) ? undefined : { komunikat: KOMUNIKATY.kod, pola: ['kod'] };
