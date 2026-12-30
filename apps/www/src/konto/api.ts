import { SCIEZKI_SESJI, type OdpowiedzSesji } from '@redacta/kontrakt';

export type Wynik<W> = { ok: true; dane: W } | { ok: false; status: number; kod: string };

/** Karta W-02: odpowiedź po 10 sekundach to awaria. */
const LIMIT_CZASU_MS = 10_000;

export async function wyslij<W>(
  metoda: 'GET' | 'POST' | 'DELETE',
  sciezka: string,
  { tresc, token }: { tresc?: object; token?: string } = {},
): Promise<Wynik<W>> {
  try {
    const o = await fetch(sciezka, {
      method: metoda,
      headers: {
        ...(tresc ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(tresc ? { body: JSON.stringify(tresc) } : {}),
      signal: AbortSignal.timeout(LIMIT_CZASU_MS),
    });
    const tekst = await o.text();
    const dane: unknown = tekst ? JSON.parse(tekst) : undefined;
    if (o.ok) return { ok: true, dane: dane as W };
    const kod = (dane as { kod?: unknown } | undefined)?.kod;
    return { ok: false, status: o.status, kod: typeof kod === 'string' ? kod : '' };
  } catch {
    return { ok: false, status: 0, kod: 'brak_polaczenia' };
  }
}

type Tokeny = Pick<OdpowiedzSesji, 'token' | 'token_odnowienia'>;
interface Rejestracja {
  email: string;
  klucz: string;
}

/** Pamięć karty przeglądarki: znika po jej zamknięciu, co ma znaczenie na wspólnym komputerze. */
function pamiec<W>(nazwa: string) {
  return {
    czytaj(): W | undefined {
      try {
        return (JSON.parse(sessionStorage.getItem(nazwa) ?? 'null') as W | null) ?? undefined;
      } catch {
        return undefined;
      }
    },
    zapisz: (wartosc: W) => sessionStorage.setItem(nazwa, JSON.stringify(wartosc)),
    usun: () => sessionStorage.removeItem(nazwa),
  };
}

export const pamiecSesji = pamiec<Tokeny>('redacta.sesja');
/** Adres dla ekranu kodu (przetrwa odświeżenie) i klucz, który API porównuje przy potwierdzeniu. */
export const pamiecRejestracji = pamiec<Rejestracja>('redacta.rejestracja');

export const zapiszSesje = ({ token, token_odnowienia }: Tokeny) => pamiecSesji.zapisz({ token, token_odnowienia });

const BRAK_SESJI = { ok: false, status: 401, kod: 'brak_sesji' } as const;

/** Zapytanie zalogowanej osoby. Token działa godzinę, więc przy 401 raz go odnawia. */
export async function wyslijZSesja<W>(
  metoda: 'GET' | 'POST' | 'DELETE',
  sciezka: string,
  tresc?: object,
): Promise<Wynik<W>> {
  const sesja = pamiecSesji.czytaj();
  if (!sesja) return BRAK_SESJI;
  const reszta = tresc ? { tresc } : {};
  const wynik = await wyslij<W>(metoda, sciezka, { token: sesja.token, ...reszta });
  if (wynik.ok || wynik.status !== 401) return wynik;

  const nowa = await wyslij<OdpowiedzSesji>('POST', SCIEZKI_SESJI.odnow, {
    tresc: { token_odnowienia: sesja.token_odnowienia },
  });
  if (!nowa.ok) {
    if (nowa.status === 401) pamiecSesji.usun();
    return nowa;
  }
  zapiszSesje(nowa.dane);
  return wyslij<W>(metoda, sciezka, { token: nowa.dane.token, ...reszta });
}

/** 401 oznacza, że sesji już nie ma. Przy awarii sesja zostaje, żeby dało się ponowić. */
export async function wyloguj(): Promise<Wynik<unknown>> {
  const sesja = pamiecSesji.czytaj();
  if (!sesja) return { ok: true, dane: undefined };
  const wynik = await wyslij('POST', SCIEZKI_SESJI.wyloguj, {
    token: sesja.token,
    tresc: { token_odnowienia: sesja.token_odnowienia },
  });
  if (!wynik.ok && wynik.status !== 401) return wynik;
  pamiecSesji.usun();
  return { ok: true, dane: undefined };
}
