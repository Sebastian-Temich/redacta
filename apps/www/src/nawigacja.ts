import { istniejacePoradniki, type Poradnik } from './strona/poradniki.ts';
import { TEKSTY_ZAPISU } from './zapis/teksty.ts';

export interface Odnosnik {
  adres: string;
  etykieta: string;
}

/** Formularz zapisu jest na każdej stronie z pełnym menu i stopką, więc odnośnik zostaje na tej samej stronie. */
export const ZAPIS: Odnosnik = { adres: '#zapis', etykieta: TEKSTY_ZAPISU.menu };
const ZAPIS_W_STOPCE: Odnosnik = { adres: ZAPIS.adres, etykieta: TEKSTY_ZAPISU.stopka };

/** Sekcje strony głównej w menu. */
export const SEKCJE: Odnosnik[] = [
  { adres: '/#anonimizacja', etykieta: 'Anonimizacja' },
  { adres: '/#dokumenty-przeglad', etykieta: 'Sprawdzanie dokumentów' },
  { adres: '/#dane', etykieta: 'Ochrona danych' },
  { adres: '/#dla-kogo', etykieta: 'Dla kogo' },
  { adres: '/#pytania', etykieta: 'Pytania' },
];

/** Menu z plansz: na stronach poradników poradniki, na pozostałych sekcje strony głównej. */
export function menu(biezacy: string, poradniki: Poradnik[] = istniejacePoradniki): Odnosnik[] {
  if (!poradniki.some((p) => p.adres === biezacy)) return SEKCJE;
  return poradniki.map((p) => ({ adres: p.adres, etykieta: p.menu }));
}

/** Kolumny stopki. Kolumna bez odnośników znika. */
export function stopka(poradniki: Poradnik[] = istniejacePoradniki): { tytul: string; odnosniki: Odnosnik[] }[] {
  return [
    {
      tytul: 'Produkt',
      odnosniki: [
        { adres: '/#anonimizacja', etykieta: 'Anonimizacja dokumentów' },
        { adres: '/#dokumenty-przeglad', etykieta: 'Sprawdzanie dokumentów' },
        { adres: '/logowanie', etykieta: 'Logowanie do serwisu' },
        ZAPIS_W_STOPCE,
      ],
    },
    { tytul: 'Poradniki', odnosniki: poradniki.map((p) => ({ adres: p.adres, etykieta: p.stopka })) },
    {
      tytul: 'Ochrona danych',
      odnosniki: [
        { adres: '/#dane', etykieta: 'Gdzie trafiają dane' },
        ...poradniki
          .filter((p) => p.nazwa === 'umowa-powierzenia-rodo')
          .map((p) => ({ adres: p.adres, etykieta: 'Umowa powierzenia' })),
      ],
    },
    {
      tytul: 'Dokumenty',
      odnosniki: [
        { adres: '/regulamin', etykieta: 'Regulamin' },
        { adres: '/informacja-o-danych', etykieta: 'Polityka prywatności' },
      ],
    },
  ].filter((k) => k.odnosniki.length > 0);
}
