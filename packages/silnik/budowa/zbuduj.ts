/**
 * Buduje silnik do jednego pliku dla Edge Functions (ADR-001). Po zmianie w packages/silnik/src uruchom
 * `pnpm --filter @redacta/silnik zbuduj`; aktualność pliku sprawdza zbuduj.test.ts.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

export const PLIK = fileURLToPath(new URL('../../../supabase/functions/_shared/silnik.js', import.meta.url));

export async function zbudujSilnik(): Promise<string> {
  const wynik = await build({
    configFile: false,
    logLevel: 'error',
    build: {
      write: false,
      minify: false,
      target: 'es2022',
      // Ścieżki w komentarzach pliku są względem tego katalogu, więc nie może zależeć od miejsca uruchomienia.
      rolldownOptions: { cwd: fileURLToPath(new URL('..', import.meta.url)) },
      lib: { entry: fileURLToPath(new URL('../src/index.ts', import.meta.url)), formats: ['es'], fileName: 'silnik' },
    },
  });
  const pliki = [wynik].flat().flatMap((w) => ('output' in w ? w.output : []));
  const [plik] = pliki;
  if (pliki.length !== 1 || plik?.type !== 'chunk') throw new Error('Silnik ma dać dokładnie jeden plik.');
  return `// Zbudowane z packages/silnik poleceniem \`pnpm --filter @redacta/silnik zbuduj\`. Nie edytuj.\n${plik.code}`;
}

if (import.meta.main) {
  writeFileSync(PLIK, await zbudujSilnik());
  console.log(`Zapisano ${PLIK}`);
}
