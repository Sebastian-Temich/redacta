import type { PostepDemo } from '@redacta/kontrakt';
import { wykorzystano } from '../../teksty.ts';

/** Ekran końca demo z karty W-22 i `word-PanelKoniecDemo.png`, bez funkcji, których nie ma. „Powiadom mnie” dopisze T25. */
export const TEKSTY_KONCA = {
  tytul: (demo: PostepDemo) => `${wykorzystano(demo)} sprawdzeń`,
  opis: 'To był ostatni dokument w trybie demo. Zapisane raporty zostają u Ciebie.',
  coDalej: 'Co dalej?',
  wPrzygotowaniu: 'Dostęp dla osób pracujących samodzielnie jest w przygotowaniu.',
  wyniki: 'Wszystkie wyniki',
  start: 'Start',
} as const;
