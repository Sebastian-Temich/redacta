import { utworzApi } from './app.ts';
import { utworzAuth } from './auth.ts';
import { utworzAuthAdmin } from './auth-admin.ts';
import { polaczZBaza } from './baza.ts';
import { ustawieniaPoczty, utworzPoczte } from './poczta.ts';
import { kluczHmac } from './srodowisko.ts';

// Typy Deno nie są zainstalowane, a z całego API środowiska potrzebne są trzy funkcje.
declare const Deno: {
  serve(obsluga: (zadanie: Request) => Response | Promise<Response>): void;
  env: { get(nazwa: string): string | undefined };
};
/**
 * Bez waitUntil środowisko mogłoby zatrzymać funkcję zaraz po odpowiedzi. Lokalnie i w CI ta ochrona nie działa:
 * przy policy = "oneshot" (supabase/config.toml) proces kończy się razem z odpowiedzią, więc niedokończona praca ginie.
 */
declare const EdgeRuntime: { waitUntil(praca: Promise<unknown>): void };

/** Te zmienne ustawia środowisko Edge Functions, bez wpisów w .env.local. */
function zmienna(nazwa: string): string {
  const wartosc = Deno.env.get(nazwa);
  if (!wartosc) throw new Error(`Brak zmiennej ${nazwa}`);
  return wartosc;
}

const api = utworzApi({
  auth: utworzAuth(zmienna('SUPABASE_URL'), zmienna('SUPABASE_ANON_KEY')),
  baza: polaczZBaza(zmienna('SUPABASE_DB_URL')),
  authAdmin: utworzAuthAdmin(zmienna('SUPABASE_URL'), zmienna('SUPABASE_SERVICE_ROLE_KEY')),
  poczta: utworzPoczte(ustawieniaPoczty((nazwa) => Deno.env.get(nazwa))),
  adresAplikacji: Deno.env.get('REDACTA_ADRES') || 'https://localhost:3443',
  wTle: (praca) => EdgeRuntime.waitUntil(praca),
  czasRejestracji: 1_500,
  ...kluczHmac(Deno.env.get('REDACTA_KLUCZ_HMAC')),
});
Deno.serve((zadanie) => api.fetch(zadanie));
