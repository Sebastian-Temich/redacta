import type { PostepDemo } from '@redacta/kontrakt';
import { wykorzystano } from '../../teksty.ts';

/** Ekran końca demo z kart W-22 i W-24 oraz `word-PanelKoniecDemo.png`, bez funkcji, których nie ma. */
export const TEKSTY_KONCA = {
  tytul: (demo: PostepDemo) => `${wykorzystano(demo)} sprawdzeń`,
  opis: 'To był ostatni dokument w trybie demo. Zapisane raporty zostają u Ciebie.',
  coDalej: 'Co dalej?',
  wPrzygotowaniu: 'Dostęp dla osób pracujących samodzielnie jest w przygotowaniu. Napiszemy, gdy będzie gotowy.',
  powiadom: 'Powiadom mnie',
  zapisujemy: 'Zapisujemy…',
  napiszemy: (email: string) => `Napiszemy na ${email}`,
  wyniki: 'Wszystkie wyniki',
  start: 'Start',
} as const;
