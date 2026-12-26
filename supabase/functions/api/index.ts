import { utworzApi } from './app.ts';
import { utworzAuth } from './auth.ts';
import { polaczZBaza } from './baza.ts';

// Typy Deno nie są zainstalowane, a z całego API środowiska potrzebne są dwie funkcje.
declare const Deno: {
  serve(obsluga: (zadanie: Request) => Response | Promise<Response>): void;
  env: { get(nazwa: string): string | undefined };
};

/** Te zmienne ustawia środowisko Edge Functions, bez wpisów w .env.local. */
function zmienna(nazwa: string): string {
  const wartosc = Deno.env.get(nazwa);
  if (!wartosc) throw new Error(`Brak zmiennej ${nazwa}`);
  return wartosc;
}

const api = utworzApi({
  auth: utworzAuth(zmienna('SUPABASE_URL'), zmienna('SUPABASE_ANON_KEY'), zmienna('SUPABASE_SERVICE_ROLE_KEY')),
  baza: polaczZBaza(zmienna('SUPABASE_DB_URL')),
});
Deno.serve((zadanie) => api.fetch(zadanie));
