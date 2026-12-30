/** Publiczne ustawienia strony ze zmiennych środowiska przy budowaniu. Pusta wartość znaczy: nie pokazuj. */
type Srodowisko = Record<string, string | undefined>;

const wartosc = (env: Srodowisko, nazwa: string) => env[nazwa]?.trim() || undefined;

export interface DaneIskt {
  siedziba?: string;
  nip?: string;
  email?: string;
  telefon?: string;
}

/** Dane kontaktowe ISKT (W-16/K3). Do czasu, aż poda je właściciel, strona ich nie pokazuje. */
export function daneIskt(env: Srodowisko = process.env): DaneIskt {
  return {
    siedziba: wartosc(env, 'REDACTA_ISKT_SIEDZIBA'),
    nip: wartosc(env, 'REDACTA_ISKT_NIP'),
    email: wartosc(env, 'REDACTA_ISKT_EMAIL'),
    telefon: wartosc(env, 'REDACTA_ISKT_TELEFON'),
  };
}

/** Adres strony w internecie. Bez niego strona ma `noindex` i nie ma mapy (W-25/K5, ADR-010). */
export const adresPubliczny = (env: Srodowisko = process.env) => wartosc(env, 'REDACTA_ADRES_PUBLICZNY');
