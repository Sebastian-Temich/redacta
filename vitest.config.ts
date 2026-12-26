import { defineConfig } from 'vitest/config';

export default defineConfig({
  // W aplikacji tę wartość ustawia apps/panel/vite.config.ts.
  define: { __PROBA__: 'true' },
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
