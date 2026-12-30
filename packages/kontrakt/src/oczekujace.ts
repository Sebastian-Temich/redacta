/** Oczekujące na dostęp w panelu ISKT (W-23). Trasy wymagają roli administratora i kodu TOTP. */
import type { RolaOsoby, StanLicencji, TypOrganizacji } from './admin.ts';
import type { ProsbaODostep } from './dostep.ts';
import { czyObiekt, czyTekst, czyTekstAlboNull, czyZPolami, jednaZ, pasuje, UUID } from './straznicy.ts';

/** GET: `Oczekujacy[]`, najdłużej czekający pierwsi. */
export const SCIEZKA_OCZEKUJACYCH = '/api/admin/oczekujace';
/** POST: `Przypisanie`; odpowiedź to `WynikPrzypisania`. */
export const sciezkaPrzypisania = (konto: string) => `${SCIEZKA_OCZEKUJACYCH}/${encodeURIComponent(konto)}/przypisz`;
/** POST bez treści; 204. */
export const sciezkaOdrzucenia = (konto: string) => `${SCIEZKA_OCZEKUJACYCH}/${encodeURIComponent(konto)}/odrzuc`;
/** POST bez treści; `WynikWiadomosci`. Ponawia samą wiadomość o dostępie i niczego nie zmienia (W-23/K2). */
export const sciezkaWiadomosci = (konto: string) => `${SCIEZKA_OCZEKUJACYCH}/${encodeURIComponent(konto)}/wiadomosc`;

/** Typ klienta razem z osobą indywidualną, która powstaje sama po włączeniu demo (W-23 R1, R8). */
export type TypKlienta = TypOrganizacji | 'osoba';

export interface Oczekujacy {
  konto: string;
  imie_nazwisko: string;
  email: string;
  /** ISO 8601. */
  od: string;
  ma_demo: boolean;
  /** `null`: konto bez wyboru. */
  prosba: (ProsbaODostep & {
    /** Klient, który ma już ten NIP. */
    organizacja_id: string | null;
  }) | null;
}

export interface NowaOrganizacja {
  nazwa: string;
  typ: TypOrganizacji;
  nip: string;
  jednostka: string;
  stanowiska: number;
}

/** Jednostka istniejącej organizacji albo dane nowej. */
export type Przypisanie = { rola: RolaOsoby } & ({ jednostka_id: string } | { nowa: NowaOrganizacja });

export interface WynikWiadomosci {
  /** `false`: wiadomość nie wyszła. Po przypisaniu powodem jest awaria poczty albo licencja bez dostępu (`dajeDostep`). */
  wyslano: boolean;
}

const STANY_Z_DOSTEPEM: readonly StanLicencji[] = ['probna', 'aktywna', 'zalegla_platnosc'];
/** Szkic, wygasła i zablokowana licencja nie dają dostępu, więc osoba nie dostaje wiadomości o nim (E-005). */
export const dajeDostep = (stan: StanLicencji) => STANY_Z_DOSTEPEM.includes(stan);

export interface WynikPrzypisania extends WynikWiadomosci {
  organizacja_id: string;
  stan: StanLicencji;
  /** RRRR-MM-DD */
  wazna_do: string | null;
}

const ADMIN = {
  401: ['brak_sesji', 'sesja_wygasla'],
  500: ['blad_serwera'],
  503: ['auth_niedostepne'],
} as const;
const ROLA = ['brak_roli', 'brak_drugiego_skladnika'] as const;

export const KONTRAKT_OCZEKUJACYCH = { sukces: [200], bledy: { ...ADMIN, 403: ROLA } } as const;
export const KONTRAKT_PRZYPISANIA = {
  sukces: [200],
  bledy: {
    ...ADMIN,
    403: ROLA,
    404: ['nie_znaleziono'],
    /** `brak_list`: nie ma opublikowanej listy, więc nowa organizacja nie dostałaby niczego. */
    409: ['juz_rozpatrzona', 'brak_stanowisk', 'nip_istnieje', 'osoba_indywidualna', 'brak_list'],
    422: ['niepoprawne_dane', 'organizacja', 'nazwa', 'typ', 'nip', 'jednostka', 'stanowiska', 'rola'],
  },
} as const;
export const KONTRAKT_ODRZUCENIA = {
  sukces: [204],
  bledy: { ...ADMIN, 403: ROLA, 404: ['nie_znaleziono'], 409: ['juz_rozpatrzona'] },
} as const;
/** 404 także wtedy, gdy osoba nie dostała dostępu z „Oczekujących” albo teraz go nie ma, także przez stan licencji. */
export const KONTRAKT_WIADOMOSCI = {
  sukces: [200],
  bledy: { ...ADMIN, 403: ROLA, 404: ['nie_znaleziono'] },
} as const;

/** Kształt żądania; wartości pól sprawdza baza. */
export function czyPrzypisanie(dane: unknown): dane is Przypisanie {
  if (!czyZPolami(dane, ['rola', 'jednostka_id', 'nowa']) || !czyTekst(dane.rola)) return false;
  if (dane.nowa === undefined) return pasuje(dane.jednostka_id, UUID);
  const { nowa } = dane;
  return (
    dane.jednostka_id === undefined && czyZPolami(nowa, ['nazwa', 'typ', 'nip', 'jednostka', 'stanowiska']) &&
    [nowa.nazwa, nowa.typ, nowa.nip, nowa.jednostka].every(czyTekst) && Number.isInteger(nowa.stanowiska)
  );
}

export const czyOczekujacy = (dane: unknown): dane is Oczekujacy[] =>
  Array.isArray(dane) &&
  dane.every(
    (o) =>
      czyObiekt(o) && [o.konto, o.imie_nazwisko, o.email, o.od].every(czyTekst) && typeof o.ma_demo === 'boolean' &&
      (o.prosba === null || (
        czyObiekt(o.prosba) && czyTekst(o.prosba.organizacja) && jednaZ(o.prosba.rodzaj, ['samorzad', 'firma']) &&
        czyTekstAlboNull(o.prosba.nip) && czyTekstAlboNull(o.prosba.organizacja_id)
      )),
  );
