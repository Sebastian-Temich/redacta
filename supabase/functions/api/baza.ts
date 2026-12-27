import postgres from 'postgres';
import { zBazy } from './bledy.ts';

/** Pola tokenu, które widzi baza. Token musi być wcześniej sprawdzony przez Supabase Auth. */
export interface Tozsamosc {
  sub: string;
  session_id: string;
  aal: string;
}

export type Zapytanie = <W = Record<string, unknown>>(sql: string, parametry?: unknown[]) => Promise<W[]>;

/** Transakcja w wybranej roli. Rola połączenia nigdy nie wykonuje zapytań sama (ADR-003). */
export interface Baza {
  /** Rola `authenticated` z tożsamością osoby, więc działa RLS. */
  jakoOsoba<W>(kto: Tozsamosc, praca: (zapytaj: Zapytanie) => Promise<W>): Promise<W>;
  /** Operacje przed zalogowaniem: rola `service_role` ma tylko wybrane funkcje, bez tabel. */
  jakoSystem<W>(praca: (zapytaj: Zapytanie) => Promise<W>): Promise<W>;
}

/** Sterownik uruchamia pracę w jednej transakcji; w testach zastępuje go Postgres w procesie. */
export type Transakcja = <W>(praca: (zapytaj: Zapytanie) => Promise<W>) => Promise<W>;

export function utworzBaze(transakcja: Transakcja): Baza {
  const wRoli = async <W>(rola: string, pola: object, praca: (zapytaj: Zapytanie) => Promise<W>): Promise<W> => {
    try {
      return await transakcja(async (zapytaj) => {
        await zapytaj("select set_config('request.jwt.claims', $1, true), set_config('role', $2, true)", [
          JSON.stringify(pola),
          rola,
        ]);
        return praca(zapytaj);
      });
    } catch (blad) {
      throw zBazy(blad);
    }
  };
  return {
    jakoOsoba: ({ sub, session_id, aal }, praca) =>
      wRoli('authenticated', { sub, session_id, aal, role: 'authenticated' }, praca),
    jakoSystem: (praca) => wRoli('service_role', { role: 'service_role' }, praca),
  };
}

/**
 * Lokalnie CLI podaje nazwę kontenera `supabase_db_PROJEKT`, a Edge Runtime nie rozwiązuje nazw z podkreśleniem
 * (ENOTFOUND, github.com/supabase/cli/issues/4048). Ten sam kontener ma w sieci Dockera alias `db`.
 */
export const adresBazy = (adres: string) => adres.replace(/@supabase_db_[^:/@]+(?=[:/])/, '@db');

export function polaczZBaza(adres: string): Baza {
  const sql = postgres(adresBazy(adres), { max: 4, idle_timeout: 20, connect_timeout: 10, onnotice: () => {} });
  return utworzBaze(
    (praca) =>
      sql.begin((tx) =>
        praca(async <W>(tresc: string, parametry: unknown[] = []) => [
          ...((await tx.unsafe(tresc, parametry as never[])) as unknown as W[]),
        ]),
      ) as Promise<never>,
  );
}
