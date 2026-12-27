/** `pnpm dane:eksport`: zapisuje przepisy, listy i umowy testowe do nowego pliku w REDACTA_DANE_DIR. */
import { wczytajEnvLocal } from '../dev/ustawienia.ts';
import { eksportuj, katalogDanych, podsumowanie, uruchom, wLokalnejBazie, zapiszPlik } from './dane.ts';

uruchom(async () => {
  wczytajEnvLocal();
  const katalog = katalogDanych(process.env.REDACTA_DANE_DIR);
  const dane = await wLokalnejBazie(eksportuj);
  console.log(`Zapisano ${zapiszPlik(katalog, dane)} (${podsumowanie(dane)})`);
});
