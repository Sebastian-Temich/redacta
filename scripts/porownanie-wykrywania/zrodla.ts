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

/** Zamienia sprawdzoną listę „osoba: jej zapisy” na numery wystąpień. Zapis w liczbie mnogiej może należeć do kilku osób. */
export function przypiszOsoby({ tekst, zlote }: Dokument, lista: Record<string, string[]>): number[][] {
  const zapisy = zlote.filter((z) => z.kategoria === 'OSOBA').map((z) => tekst.slice(z.start, z.end));
  const znane = new Set(Object.values(lista).flat());
  const bezOsoby = zapisy.filter((z) => !znane.has(z));
  const nadmiarowe = [...znane].filter((z) => !zapisy.includes(z));
  if (bezOsoby.length > 0) throw new Error(`Wystąpienia bez przypisanej osoby: ${bezOsoby.join(', ')}`);
  if (nadmiarowe.length > 0) throw new Error(`Przypisane zapisy, których nie ma w tekście: ${nadmiarowe.join(', ')}`);
  return Object.values(lista).map((moje) => zapisy.flatMap((z, i) => (moje.includes(z) ? [i] : [])));
}

export function wczytajUmowy(katalog = KATALOG_UMOW): { nazwa: string; dokument: Dokument }[] {
  const pliki = existsSync(katalog) ? readdirSync(katalog).filter((p) => p.endsWith('.txt')).sort() : [];
  if (pliki.length === 0) throw new Error(`Brak umów (*.txt) w ${katalog}. Same zestawy policzysz z --tylko-zestawy.`);
  const listy = JSON.parse(readFileSync(path.join(import.meta.dirname, 'osoby-w-umowach.json'), 'utf8')) as Record<
    string,
    Record<string, string[]> | undefined
  >;
  return pliki.map((nazwa) => {
    try {
      const dokument = wczytajDokument(readFileSync(path.join(katalog, nazwa), 'utf8'));
      return { nazwa, dokument: { ...dokument, osoby: przypiszOsoby(dokument, listy[nazwa] ?? {}) } };
    } catch (e) {
      throw new Error(`${nazwa}: ${(e as Error).message}`, { cause: e });
    }
  });
}
