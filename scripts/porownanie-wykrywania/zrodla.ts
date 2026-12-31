/** Teksty do pomiaru z katalogu tego narzędzia. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { wczytajDokument, wczytajZestaw } from './format.ts';
import type { Dokument } from './typy.ts';

export const NUMERY_ZESTAWOW = [1, 2, 3, 4, 5];
export const KATALOG_UMOW = path.join(import.meta.dirname, 'umowy');

export const wczytajZestawNr = (nr: number): Dokument[] =>
  wczytajZestaw(readFileSync(path.join(import.meta.dirname, `let-it-be/ewaluacja/zestaw_ukryty_${nr}.txt`), 'utf8'));

export const wczytajZestawy = () => NUMERY_ZESTAWOW.flatMap(wczytajZestawNr);

export function wczytajUmowy(katalog = KATALOG_UMOW): { nazwa: string; dokument: Dokument }[] {
  const pliki = existsSync(katalog) ? readdirSync(katalog).filter((p) => p.endsWith('.txt')).sort() : [];
  if (pliki.length === 0) throw new Error(`Brak umów (*.txt) w ${katalog}. Same zestawy policzysz z --tylko-zestawy.`);
  return pliki.map((nazwa) => {
    try {
      return { nazwa, dokument: wczytajDokument(readFileSync(path.join(katalog, nazwa), 'utf8')) };
    } catch (e) {
      throw new Error(`${nazwa}: ${(e as Error).message}`, { cause: e });
    }
  });
}
