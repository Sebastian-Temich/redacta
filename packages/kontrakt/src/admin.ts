/** Panel ISKT: umowa między API a apps/iskt (W-05). Wszystkie trasy wymagają roli administratora i kodu TOTP. */
import type { PostepDemo, RolaIskt } from './dostep.ts';
import type { TypKlienta } from './oczekujace.ts';

export type TypOrganizacji = 'samorzad' | 'firma';
export type RodzajLicencji = 'szkic' | 'pokazowa' | 'aktywna';
/** Stan licencji liczony przez bazę (redacta.licz_stan). */
export type StanLicencji = 'szkic' | 'probna' | 'aktywna' | 'zalegla_platnosc' | 'wygasla' | 'zablokowana';
export type RolaOsoby = 'uzytkownik' | 'iod';
export type StanOsoby = 'zaproszona' | 'aktywna' | 'cofnieta';

/** GET /api/admin/organizacje */
export interface OrganizacjaNaLiscie {
  id: string;
  /** Klient indywidualny ma tu imię i nazwisko osoby. */
  nazwa: string;
  typ: TypKlienta;
  jednostki: number;
  stanowiska: number;
  /** Osoby zajmujące stanowiska: zaproszone i aktywne. */
  osoby: number;
  stan: StanLicencji;
  /** RRRR-MM-DD */
  wazna_do: string | null;
  /** Sprawdzenia w demo; tylko u osoby indywidualnej. */
  demo: PostepDemo | null;
}

export interface JednostkaDane {
  /** Bez identyfikatora: nowa jednostka. */
  id?: string;
  nazwa: string;
  stanowiska: number;
}

/** POST /api/admin/organizacje, a z `wersja` PUT /api/admin/organizacje/:id. */
export interface OrganizacjaDane {
  nazwa: string;
  nip: string;
  typ: TypOrganizacji;
  kontakt_nazwa: string | null;
  kontakt_email: string | null;
  informatyk_nazwa: string | null;
  informatyk_email: string | null;
  jednostki: JednostkaDane[];
}

/** PUT /api/admin/organizacje/:id/licencja */
export interface LicencjaDane {
  /** Wersja, którą widział administrator. Inna w bazie daje 409 `konflikt_wersji`. */
  wersja: number;
  rodzaj: RodzajLicencji;
  wazna_od: string | null;
  wazna_do: string | null;
  umowa_data: string | null;
  listy: string[];
}

export interface OsobaNaLiscie {
  id: string;
  imie_nazwisko: string;
  email: string;
  jednostka_id: string;
  rola: RolaOsoby;
  stan: StanOsoby;
  /** Tylko dla osoby zaproszonej. */
  zaproszenie: { wysylka: 'czeka' | 'wyslane' | 'blad'; wazne_do: string } | null;
}

/** GET /api/admin/organizacje/:id */
export interface OrganizacjaSzczegoly extends Omit<OrganizacjaDane, 'jednostki' | 'typ' | 'nip'> {
  id: string;
  typ: TypKlienta;
  /** `null` u osoby indywidualnej. */
  nip: string | null;
  demo: PostepDemo | null;
  wersja: number;
  jednostki: { id: string; nazwa: string; stanowiska: number; zajete: number }[];
  licencja: Omit<LicencjaDane, 'rodzaj'> & {
    /** `demo`: licencja osoby indywidualnej, której nie zmienia się w panelu. */
    rodzaj: RodzajLicencji | 'demo';
    stan: StanLicencji;
    /** Pierwszy dzień dostępu pokazowego; od niego liczy się 30 dni. */
    pokaz_od: string | null;
  };
  blokada: { powod: string; od: string } | null;
  osoby: OsobaNaLiscie[];
}

/** POST /api/admin/osoby */
export interface OsobaDane {
  jednostka_id: string;
  imie_nazwisko: string;
  email: string;
  rola: RolaOsoby;
}

/** Dodanie osoby i ponowne zaproszenie. `null`: osoba ma już konto, więc dostęp działa bez zaproszenia. */
export interface WynikZaproszenia {
  zaproszenie: 'wyslane' | 'blad' | null;
}

/** GET /api/admin/konta */
export interface KontoIskt {
  id: string;
  imie_nazwisko: string;
  /** `null`, gdy konta nie ma już w Supabase Auth. */
  email: string | null;
  role: RolaIskt[];
  /** Osoba ustawiła hasło z zaproszenia. */
  potwierdzone: boolean;
}

/** POST /api/admin/konta */
export interface KontoIsktDane {
  email: string;
  imie_nazwisko: string;
  role: RolaIskt[];
}

export interface WpisDziennika {
  id: string;
  kiedy: string;
  /** Autor; `null` po usunięciu konta. */
  kto: string | null;
  zdarzenie: string;
  organizacja: string | null;
  /** Nazwa osoby, jednostki albo konta, którego dotyczy wpis. */
  obiekt: string | null;
  przed: Record<string, unknown> | null;
  po: Record<string, unknown> | null;
}

/** GET /api/admin/dziennik?organizacja=ID&przed=ID_WPISU */
export interface StronaDziennika {
  wpisy: WpisDziennika[];
  /** Wartość `przed` dla starszych wpisów; `null` na końcu dziennika. */
  dalej: string | null;
}
