/**
 * `pnpm dane:import`: po `shctl db reset` wczytuje najnowszy eksport z REDACTA_DANE_DIR albo plik
 * z `--plik NAZWA`. Wszystko w jednej transakcji.
 */
import { parseArgs } from 'node:util';
import { wczytajEnvLocal } from '../dev/ustawienia.ts';
import { importuj, katalogDanych, podsumowanie, uruchom, wczytajPlik, wLokalnejBazie } from './dane.ts';

uruchom(async () => {
  const { values } = parseArgs({ options: { plik: { type: 'string' } } });
  wczytajEnvLocal();
  const { plik, dane } = wczytajPlik(katalogDanych(process.env.REDACTA_DANE_DIR), values.plik);
  await wLokalnejBazie((sql) => importuj(sql, dane));
  console.log(`Wczytano ${plik} (${podsumowanie(dane)})`);
});
