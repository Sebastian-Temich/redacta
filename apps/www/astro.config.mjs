import { defineConfig } from 'astro/config';
import { wczytajEnvLocal } from '../../scripts/dev/ustawienia.ts';
import { mapaStrony } from './src/strona/mapa.ts';
import { adresPubliczny } from './src/strona/ustawienia.ts';

// Dane ISKT i adres publiczny trafiają do stron przy budowaniu.
wczytajEnvLocal();

export default defineConfig({
  output: 'static',
  site: adresPubliczny(),
  integrations: [mapaStrony()],
  // Adresy z planu są bez ukośnika na końcu: /rejestracja, /logowanie, /konto.
  trailingSlash: 'never',
  build: { format: 'file' },
  devToolbar: { enabled: false },
});
