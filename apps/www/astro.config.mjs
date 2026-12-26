import { defineConfig } from 'astro/config';
import { wczytajEnvLocal } from '../../scripts/dev/ustawienia.ts';

// REDACTA_ADRES_ISKT trafia do strony /konto przy budowaniu.
wczytajEnvLocal();

export default defineConfig({
  output: 'static',
  // Adresy z planu są bez ukośnika na końcu: /rejestracja, /logowanie, /konto.
  trailingSlash: 'never',
  build: { format: 'file' },
  devToolbar: { enabled: false },
});
