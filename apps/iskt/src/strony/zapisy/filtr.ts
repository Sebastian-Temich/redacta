import { MIEJSCA_UZYCIA, type MiejsceUzycia, type ZapisNaStart } from '@redacta/kontrakt';

export interface Filtr {
  szukaj: string;
  /** Pusty: wszystkie miejsca. */
  miejsce: MiejsceUzycia | '';
  prezentacja: 'tak' | '';
}

/** Filtr zapisany w adresie strony. Nieznane wartości są pomijane. */
export const filtrZAdresu = (p: URLSearchParams): Filtr => ({
  szukaj: p.get('szukaj') ?? '',
  miejsce: MIEJSCA_UZYCIA.find((m) => m === p.get('miejsce')) ?? '',
  prezentacja: p.get('prezentacja') === 'tak' ? 'tak' : '',
});

export const filtrDoAdresu = (filtr: Filtr): Record<string, string> =>
  Object.fromEntries(Object.entries(filtr).filter(([, wartosc]) => wartosc));

export function filtruj(lista: ZapisNaStart[], { szukaj, miejsce, prezentacja }: Filtr) {
  const szukany = szukaj.trim().toLocaleLowerCase('pl');
  return lista.filter(
    (z) =>
      (!miejsce || z.miejsce === miejsce) && (!prezentacja || z.prezentacja) &&
      `${z.email}\n${z.organizacja ?? ''}`.toLocaleLowerCase('pl').includes(szukany),
  );
}
