import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { ZMIENNA_PLIKU } from './scripts/dev/pomiar-api.ts';

const adresZewnetrzny = process.env.BASE_URL;
// Plik łączy serwer deweloperski z reporterem wolnych zapytań. Procesy testów dziedziczą gotową ścieżkę.
if (!adresZewnetrzny) process.env[ZMIENNA_PLIKU] ??= path.join(tmpdir(), `redacta-pomiar-api-${process.pid}.jsonl`);

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  // Jedno zapytanie do lokalnego API potrafi stać kilka sekund (#108). Test, który nie sprawdza czasu, czeka na wynik
  // także po 15 s zapytania, a w logu zostaje ostrzeżenie. Limity z kryteriów testy podają same.
  expect: { timeout: 20_000 },
  timeout: 60_000,
  // Przed limitem 12 min kroku w CI: zatrzymany przez Playwright zestaw kończy się podsumowaniem i raportem HTML.
  globalTimeout: process.env.CI && !adresZewnetrzny ? 11 * 60_000 : 0,
  reporter: [
    ['list'],
    ['./e2e/pomoc/wolne-zapytania.ts'],
    ...(process.env.CI
      ? ([['./e2e/pomoc/bledy-od-razu.ts'], ['html', { open: 'never' }]] satisfies [string, object?][])
      : []),
  ],
  use: {
    baseURL: adresZewnetrzny || 'https://localhost:3443',
    // Lokalny certyfikat nie jest zaufany na maszynie CI.
    ignoreHTTPSErrors: true,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  // Testy działają na zbudowanej aplikacji (3443), a osobny test sprawdza `pnpm dev` (3444).
  webServer: adresZewnetrzny
    ? undefined
    : [
        {
          command: 'node scripts/dev/dev.ts --zbudowane --port 3443',
          url: 'https://localhost:3443/',
          ignoreHTTPSErrors: true,
          timeout: 60_000,
        },
        {
          command: 'node scripts/dev/dev.ts --port 3444',
          url: 'https://localhost:3444/',
          ignoreHTTPSErrors: true,
          timeout: 120_000,
        },
      ],
});
