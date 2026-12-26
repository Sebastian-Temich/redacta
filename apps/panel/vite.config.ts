import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  base: '/panel/',
  plugins: [react()],
  define: {
    // Zmienne z .env.local wczytuje scripts/dev/dev.ts; Vite dostaje tylko te wartości.
    __SENTRY_DSN__: JSON.stringify(process.env.SENTRY_DSN ?? ''),
    // Ekran „Próba”: w `pnpm dev` zawsze, w buildzie tylko z REDACTA_PROBA=1 (pnpm proba, pnpm proba:siec).
    __PROBA__: JSON.stringify(command === 'serve' || process.env.REDACTA_PROBA === '1'),
  },
}));
