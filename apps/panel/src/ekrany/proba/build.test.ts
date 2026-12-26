import path from 'node:path';
import { build, type Rolldown } from 'vite';
import { afterEach, expect, it, vi } from 'vitest';

const PANEL = path.resolve(import.meta.dirname, '../../..');

afterEach(() => vi.unstubAllEnvs());

async function zbuduj(proba: string): Promise<string> {
  vi.stubEnv('REDACTA_PROBA', proba);
  const wynik = (await build({
    root: PANEL,
    configFile: path.join(PANEL, 'vite.config.ts'),
    logLevel: 'error',
    build: { write: false, minify: false },
  })) as Rolldown.RolldownOutput;
  return wynik.output.map((p) => (p.type === 'chunk' ? p.code : '')).join('\n');
}

it('zwykły build nie ma ekranu Próba, a build z REDACTA_PROBA=1 go ma', { timeout: 60_000 }, async () => {
  const znaki = ['Próba możliwości Worda', '"/proba"'];
  const zwykly = await zbuduj('');
  for (const z of znaki) expect(zwykly.includes(z), z).toBe(false);
  const zProba = await zbuduj('1');
  for (const z of znaki) expect(zProba.includes(z), z).toBe(true);
});
