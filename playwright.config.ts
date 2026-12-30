import { defineConfig, devices } from '@playwright/test';

const adresZewnetrzny = process.env.BASE_URL;

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  // Przed limitem 12 min kroku w CI: zatrzymany przez Playwright zestaw kończy się podsumowaniem i raportem HTML.
  globalTimeout: process.env.CI && !adresZewnetrzny ? 11 * 60_000 : 0,
  reporter: process.env.CI ? [['list'], ['./e2e/pomoc/bledy-od-razu.ts'], ['html', { open: 'never' }]] : 'list',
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
