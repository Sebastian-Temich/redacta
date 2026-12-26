import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/panel/',
  plugins: [react()],
  // Zmienne z .env.local wczytuje scripts/dev/dev.ts; Vite dostaje tylko tę jedną wartość.
  define: { __SENTRY_DSN__: JSON.stringify(process.env.SENTRY_DSN ?? '') },
});
