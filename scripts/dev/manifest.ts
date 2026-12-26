import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO } from './ustawienia.ts';

export const ADRES_W_REPO = 'https://localhost:3443';
export const PLIK_MANIFESTU = 'redacta-manifest.xml';
export const SCIEZKA_MANIFESTU = path.join(REPO, 'apps', 'panel', 'manifest', 'redacta.xml');

/** Manifest z repo z adresem, pod którym działa serwer (localhost albo NAZWA.local). */
export async function manifestDlaAdresu(adres: string): Promise<string> {
  const { origin } = new URL(adres);
  return (await readFile(SCIEZKA_MANIFESTU, 'utf8')).replaceAll(ADRES_W_REPO, origin);
}
