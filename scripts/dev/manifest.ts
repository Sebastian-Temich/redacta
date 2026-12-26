import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO } from './ustawienia.ts';

export const ADRES_W_REPO = 'https://localhost:3443';
export const PLIK_MANIFESTU = 'redacta-manifest.xml';
export const SCIEZKA_MANIFESTU = path.join(REPO, 'apps', 'panel', 'manifest', 'redacta.xml');

/**
 * Manifest z repo z adresem, pod którym działa serwer (localhost albo NAZWA.local). Przycisk „Próba” zostaje
 * tylko wtedy, gdy podawana wersja ma ten ekran.
 */
export async function manifestDlaAdresu(adres: string, { proba = false } = {}): Promise<string> {
  const { origin } = new URL(adres);
  const xml = (await readFile(SCIEZKA_MANIFESTU, 'utf8')).replaceAll(ADRES_W_REPO, origin);
  return proba ? xml : xml.replace(/\s*<!-- proba:start -->[\s\S]*?<!-- proba:koniec -->/g, '');
}
