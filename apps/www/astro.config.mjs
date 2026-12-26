import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  // Adresy z planu są bez ukośnika na końcu: /rejestracja, /logowanie, /konto.
  trailingSlash: 'never',
  build: { format: 'file' },
  devToolbar: { enabled: false },
});
