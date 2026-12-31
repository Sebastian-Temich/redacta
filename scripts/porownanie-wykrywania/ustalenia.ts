/**
 * Próg i łączenie ustalone na zestawach 1–5 (strojenie.ts) i zapisane w commicie PRZED pierwszym pomiarem
 * na umowach. Po tym pomiarze niczego tu nie zmieniamy: zmiana wymaga nowych, nieoglądanych umów.
 *
 * Próg 0,05: przy tym samym łączeniu daje tyle samo fałszywych alarmów co 0,1 (6), a zostawia mniej osób
 * (10 z 492 wobec 13). Przy 0,02 osób zostaje 7, ale alarmów jest 16 i ginie więcej miejsc NIE.
 */
import type { UstawieniaLaczenia } from './warianty.ts';

export const USTALENIA: Readonly<UstawieniaLaczenia> = {
  progOsoby: 0.05,
  numery: true,
  filtr: true,
  propagacja: true,
};
