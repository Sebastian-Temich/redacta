import {
  NAGLOWEK_URZADZENIA, SCIEZKI_SESJI, type OdpowiedzBledu, type OdpowiedzSesji, type PowodOdmowy,
} from '@redacta/kontrakt';
import type { Pamiec } from './pamiec.ts';

const LIMIT_CZASU_MS = 20_000;

/** Odmowa API albo brak połączenia (`status` 0). */
export class BladZadania extends Error {
  readonly status: number;
  readonly kod: string;
  readonly powod: PowodOdmowy | undefined;

  constructor(status: number, kod: string, powod?: PowodOdmowy) {
    super(kod);
    this.name = 'BladZadania';
    this.status = status;
    this.kod = kod;
    this.powod = powod;
  }
}

/** Zapytania panelu do API ze znacznikiem komputera i odnawianiem sesji. */
export function utworzKlienta(pamiec: Pamiec) {
  async function wyslij<W>(
    metoda: string, sciezka: string, tresc?: unknown, token?: string, naglowki: Record<string, string> = {},
    limitMs = LIMIT_CZASU_MS,
  ): Promise<W> {
    let odpowiedz: Response;
    let dane: unknown;
    try {
      odpowiedz = await fetch(sciezka, {
        method: metoda,
        headers: {
          ...naglowki,
          [NAGLOWEK_URZADZENIA]: pamiec.urzadzenie(),
          ...(tresc === undefined ? {} : { 'content-type': 'application/json' }),
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        ...(tresc === undefined ? {} : { body: JSON.stringify(tresc) }),
        signal: AbortSignal.timeout(limitMs),
      });
      const tekst = await odpowiedz.text();
      dane = tekst ? JSON.parse(tekst) : undefined;
    } catch {
      throw new BladZadania(0, 'brak_polaczenia');
    }
    // 304 przychodzi tylko po własnym If-None-Match i nie ma treści.
    if (odpowiedz.ok || odpowiedz.status === 304) return dane as W;
    const { kod, powod } = (dane ?? {}) as Partial<OdpowiedzBledu>;
    throw new BladZadania(odpowiedz.status, kod ?? 'blad_serwera', powod);
  }

  let odnawianie: Promise<void> | undefined;

  /** Token odnowienia działa raz, więc równoczesne zapytania czekają na jedno odnowienie. */
  function odnow(): Promise<void> {
    odnawianie ??= (async () => {
      const stare = pamiec.tokeny();
      if (!stare) throw new BladZadania(401, 'brak_sesji');
      try {
        const nowe = await wyslij<OdpowiedzSesji>('POST', SCIEZKI_SESJI.odnow, { token_odnowienia: stare.token_odnowienia });
        // Wylogowanie w trakcie odnawiania wygrywa.
        if (pamiec.tokeny()?.token === stare.token) pamiec.zapiszTokeny({ ...nowe, email: stare.email });
      } catch (blad) {
        // Panel w drugim dokumencie mógł odnowić sesję pierwszy i zużyć ten sam token.
        const teraz = pamiec.tokeny();
        if (!teraz || teraz.token === stare.token) throw blad;
      }
    })().finally(() => (odnawianie = undefined));
    return odnawianie;
  }

  return {
    /** Zapytanie bez sesji, np. logowanie. */
    wyslij,

    /** Zapytanie zalogowanej osoby. Po wygaśnięciu tokenu (godzina) odnawia sesję i ponawia je raz. */
    async zadanie<W = unknown>(
      metoda: string, sciezka: string, tresc?: unknown, naglowki?: Record<string, string>, limitMs?: number,
    ): Promise<W> {
      const token = pamiec.tokeny()?.token;
      if (!token) throw new BladZadania(401, 'brak_sesji');
      try {
        return await wyslij<W>(metoda, sciezka, tresc, token, naglowki, limitMs);
      } catch (blad) {
        if (!(blad instanceof BladZadania) || blad.status !== 401) throw blad;
        // Inne zapytanie mogło już odnowić sesję.
        if (pamiec.tokeny()?.token === token) await odnow();
        const nowy = pamiec.tokeny()?.token;
        if (!nowy) throw blad;
        return wyslij<W>(metoda, sciezka, tresc, nowy, naglowki, limitMs);
      }
    },
  };
}
