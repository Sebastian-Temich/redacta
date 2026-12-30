import type { OrganizacjaNaLiscie, StanLicencji } from '@redacta/kontrakt';
import { dzisWWarszawie, liczba, STANY_LICENCJI } from '../komunikaty.ts';

export interface Filtr {
  nazwa: string;
  /** Pusty: wszystkie stany. */
  stan: StanLicencji | '';
}

/** Filtr zapisany w adresie strony. Nieznany stan jest pomijany. */
export function filtrZAdresu(parametry: URLSearchParams): Filtr {
  const stan = parametry.get('stan') ?? '';
  return { nazwa: parametry.get('szukaj') ?? '', stan: Object.hasOwn(STANY_LICENCJI, stan) ? (stan as StanLicencji) : '' };
}

export const filtrDoAdresu = ({ nazwa, stan }: Filtr) => ({
  ...(nazwa ? { szukaj: nazwa } : {}),
  ...(stan ? { stan } : {}),
});

export function filtruj(lista: OrganizacjaNaLiscie[], { nazwa, stan }: Filtr) {
  const szukana = nazwa.trim().toLocaleLowerCase('pl');
  return lista.filter((o) => (!stan || o.stan === stan) && o.nazwa.toLocaleLowerCase('pl').includes(szukana));
}

const DZIEN_MS = 86_400_000;
const OSTRZEZENIE_DNI = 30;

/** „Kończy się za N dni” od 30 dni przed końcem działającej licencji; w ostatnim dniu N to 0. */
export function koniecLicencji({ stan, wazna_do }: Pick<OrganizacjaNaLiscie, 'stan' | 'wazna_do'>, teraz = new Date()) {
  if (!wazna_do || (stan !== 'aktywna' && stan !== 'probna')) return undefined;
  // Obie daty bez godzin, więc zmiana czasu nie przesuwa wyniku.
  const dni = Math.round((Date.parse(wazna_do) - Date.parse(dzisWWarszawie(teraz))) / DZIEN_MS);
  return dni >= 0 && dni <= OSTRZEZENIE_DNI ? `Kończy się za ${liczba(dni, 'dzień', 'dni', 'dni')}` : undefined;
}
