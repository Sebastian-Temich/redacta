/** Buduje serwis do katalogu tymczasowego. Tylko dla testów zbudowanych stron. */
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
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
  const katalog = mkdtempSync(path.join(tmpdir(), 'redacta-www-'));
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
