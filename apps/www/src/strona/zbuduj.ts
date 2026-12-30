/** Buduje serwis do katalogu tymczasowego. Tylko dla testów zbudowanych stron. */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const WWW = path.resolve(import.meta.dirname, '../..');

/** Puste wartości wygrywają z .env.local, więc wynik testu nie zależy od ustawień komputera. */
const PUSTE = {
  REDACTA_ADRES_PUBLICZNY: '',
  REDACTA_ISKT_SIEDZIBA: '',
  REDACTA_ISKT_NIP: '',
  REDACTA_ISKT_EMAIL: '',
  REDACTA_ISKT_TELEFON: '',
};

export async function zbudujSerwis(zmienne: Partial<typeof PUSTE> = {}) {
  // Wewnątrz apps/www, bo dla katalogu poza projektem Astro trzyma pliki robocze we wspólnym `.astro/.prerender`
  // i buildy z równoległych testów kasują je sobie nawzajem.
  mkdirSync(path.join(WWW, '.astro'), { recursive: true });
  const katalog = mkdtempSync(path.join(WWW, '.astro/test-'));
  await promisify(execFile)(
    process.execPath,
    [path.join(WWW, 'node_modules/astro/bin/astro.mjs'), 'build', '--outDir', katalog],
    { cwd: WWW, env: { ...process.env, NODE_ENV: 'production', ASTRO_TELEMETRY_DISABLED: '1', ...PUSTE, ...zmienne } },
  );
  return {
    jest: (plik: string) => existsSync(path.join(katalog, plik)),
    czytaj: (plik: string) => readFileSync(path.join(katalog, plik), 'utf8'),
    usun: () => rmSync(katalog, { recursive: true, force: true }),
  };
}
