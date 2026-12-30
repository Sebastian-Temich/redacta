/**
 * Odnośniki do poradników. Poradnik istnieje, gdy w `src/poradniki/` jest plik o nazwie z jego adresu, np.
 * `src/poradniki/umowa-powierzenia-rodo.ts`. Menu, stopka, strona główna i 404 pokazują tylko istniejące.
 */
interface NazwyPoradnika {
  /** Pozycja w menu na stronach poradników. */
  menu: string;
  stopka: string;
  /** Odnośnik w treści strony głównej. */
  tresc: string;
  /** Pozycja na stronie 404. Bez niej poradnika tam nie ma. */
  nieMaStrony?: string;
}

const PORADNIKI = {
  'anonimizacja-dokumentow-bip': {
    menu: 'Anonimizacja BIP',
    stopka: 'Anonimizacja w BIP',
    tresc: 'Co ukryć przed publikacją w BIP',
    nieMaStrony: 'Anonimizacja dokumentów w BIP',
  },
  'sprawdzenie-dokumentu-rodo-ai-act': {
    menu: 'Dokument a RODO i AI',
    stopka: 'Dokument a RODO i AI Act',
    tresc: 'Na co patrzeć w dokumencie',
    nieMaStrony: 'Dokument pod kątem RODO i AI Act',
  },
  'umowa-powierzenia-rodo': {
    menu: 'Umowa powierzenia',
    stopka: 'Umowa powierzenia RODO',
    tresc: 'Co musi zawierać umowa powierzenia',
  },
  'klauzula-informacyjna-rodo': {
    menu: 'Klauzula informacyjna',
    stopka: 'Klauzula informacyjna',
    tresc: 'Co musi zawierać klauzula informacyjna',
  },
  'polityka-korzystania-z-ai': {
    menu: 'Polityka AI',
    stopka: 'Polityka korzystania z AI',
    tresc: 'Co powinna zawierać polityka AI',
  },
} satisfies Record<string, NazwyPoradnika>;

export type NazwaPoradnika = keyof typeof PORADNIKI;
export type Poradnik = NazwyPoradnika & { nazwa: NazwaPoradnika; adres: string };

/** Poradniki w kolejności z planszy, których plik jest na liście. */
export function poradnikiZPlikow(pliki: string[]): Poradnik[] {
  const nazwy = new Set(pliki.map((p) => p.replace(/^.*\//, '').replace(/\.\w+$/, '')));
  return (Object.keys(PORADNIKI) as NazwaPoradnika[])
    .filter((nazwa) => nazwy.has(nazwa))
    .map((nazwa) => ({ ...PORADNIKI[nazwa], nazwa, adres: `/${nazwa}` }));
}

export const istniejacePoradniki = poradnikiZPlikow(Object.keys(import.meta.glob('../poradniki/*')));
