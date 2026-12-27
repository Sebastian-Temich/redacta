import type { PowodOdmowy, Uprawnienia } from '../../../packages/kontrakt/src/index.ts';
import type { Zapytanie } from './baza.ts';
import { BladApi } from './bledy.ts';
import { zapiszLog } from './log.ts';
import type { Kontekst } from './srodowisko.ts';

export type StanOsoby = Uprawnienia['stan'] | PowodOdmowy;

export async function stanOsoby(q: Zapytanie): Promise<StanOsoby> {
  const [w] = await q<{ stan: StanOsoby }>("select redacta.moj_dostep() ->> 'stan' as stan");
  if (!w) throw new Error('brak wyniku moj_dostep');
  return w.stan;
}

/** Dostęp do reguł list: ma go też osoba z wygasłą licencją (W-04 R8). */
export function wymagajDostepu(c: Kontekst, stan: StanOsoby) {
  if (stan === 'cofniety' || stan === 'zablokowana') {
    zapiszLog(c, 'dostep.odmowa', stan);
    throw new BladApi(403, 'brak_dostepu', { powod: stan });
  }
  if (stan === 'czeka') {
    zapiszLog(c, 'dostep.odmowa', stan);
    throw new BladApi(403, 'brak_dostepu');
  }
}

/** Wzory, historia i zapis sprawdzeń (W-04 R5). Funkcje SQL sprawdzają to jeszcze raz. */
export function wymagajLicencji(c: Kontekst, stan: StanOsoby) {
  wymagajDostepu(c, stan);
  if (stan === 'wygasla') {
    zapiszLog(c, 'dostep.odmowa', stan);
    throw new BladApi(403, 'licencja_wygasla');
  }
}
