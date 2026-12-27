import { defineConfig } from 'vitest/config';

export default defineConfig({
  // W aplikacji te wartości ustawia apps/panel/vite.config.ts.
  define: { __PROBA__: 'true', __ADRES_ISKT__: '"redacta@iskt.example"' },
  test: {
    environment: 'node',
    include: [
      'apps/**/*.test.{ts,tsx}',
      'packages/**/*.test.ts',
      'supabase/functions/**/*.test.ts',
      'scripts/**/*.test.ts',
    ],
    exclude: ['**/node_modules/**', '**/dist/**'],
  },
});
