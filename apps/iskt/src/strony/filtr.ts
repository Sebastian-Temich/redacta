import type { OrganizacjaNaLiscie, StanLicencji, TypKlienta } from '@redacta/kontrakt';
import { dzisWWarszawie, konczySieZa, STANY_LICENCJI, TYPY_KLIENTOW } from '../komunikaty.ts';

export interface Filtr {
  nazwa: string;
  /** Pusty: wszystkie typy. */
  typ: TypKlienta | '';
  /** Pusty: wszystkie stany. */
  stan: StanLicencji | '';
}

/** Filtr zapisany w adresie strony. Nieznany typ i stan są pomijane. */
export function filtrZAdresu(parametry: URLSearchParams): Filtr {
  const znany = <K extends string>(nazwa: string, slownik: Record<K, string>) => {
    const w = parametry.get(nazwa) ?? '';
    return Object.hasOwn(slownik, w) ? (w as K) : '';
  };
  return { nazwa: parametry.get('szukaj') ?? '', typ: znany('typ', TYPY_KLIENTOW), stan: znany('stan', STANY_LICENCJI) };
}

export const filtrDoAdresu = ({ nazwa, typ, stan }: Filtr) => ({
  ...(nazwa ? { szukaj: nazwa } : {}),
  ...(typ ? { typ } : {}),
  ...(stan ? { stan } : {}),
});

export function filtruj(lista: OrganizacjaNaLiscie[], { nazwa, typ, stan }: Filtr) {
  const szukana = nazwa.trim().toLocaleLowerCase('pl');
  return lista.filter(
    (o) => (!typ || o.typ === typ) && (!stan || o.stan === stan) && o.nazwa.toLocaleLowerCase('pl').includes(szukana),
  );
}

const DZIEN_MS = 86_400_000;
const OSTRZEZENIE_DNI = 30;

/** „Kończy się za N dni” od 30 dni przed końcem działającej licencji; w ostatnim dniu N to 0. */
export function koniecLicencji({ stan, wazna_do }: Pick<OrganizacjaNaLiscie, 'stan' | 'wazna_do'>, teraz = new Date()) {
  if (!wazna_do || (stan !== 'aktywna' && stan !== 'probna')) return undefined;
  // Obie daty bez godzin, więc zmiana czasu nie przesuwa wyniku.
  const dni = Math.round((Date.parse(wazna_do) - Date.parse(dzisWWarszawie(teraz))) / DZIEN_MS);
  return dni >= 0 && dni <= OSTRZEZENIE_DNI ? konczySieZa(dni) : undefined;
}
