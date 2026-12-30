/** Twarde spacje z plansz: po „a”, „i”, „o”, „u”, „w”, „z”, po „art.”, „ust.” i „lit.” oraz w kwotach, np. „100 000 zł”. */
export const twardeSpacje = (tekst: string) =>
  tekst
    .replace(/(?<=^|[\s(„])([aiouwzAIOUWZ]|art\.|ust\.|lit\.) /g, '$1\u00a0')
    .replace(/(?<=\d) (?=\d{3}(?!\d)|zł)/g, '\u00a0');
