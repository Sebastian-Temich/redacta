import { BladApi } from './bledy.ts';
import type { Baza } from './baza.ts';

export async function skrot(tekst: string): Promise<string> {
  const bajty = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(tekst)));
  return Array.from(bajty, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Ten sam wynik co redacta.skrot_adresu w bazie. */
export const skrotAdresu = (email: string) => skrot(email.trim().toLowerCase());

/**
 * Wykonuje próbę hasła albo kodu z limitem: pięć błędnych wstrzymuje kolejne na 15 minut (ADR-002).
 * Próba liczy się z góry, więc równoległe zapytania nie ominą limitu.
 */
export async function zLimitemProb<W extends { ok: boolean }>(
  baza: Baza,
  email: string,
  rodzaj: 'haslo' | 'kod',
  proba: () => Promise<W>,
): Promise<W> {
  const adres = await skrotAdresu(email);
  const wykonaj = (funkcja: string) =>
    baza.jakoSystem((q) => q<{ wynik: boolean }>(`select redacta.${funkcja}($1, $2) as wynik`, [adres, rodzaj]));

  const [rozpoczeta] = await wykonaj('proba_rozpocznij');
  if (!rozpoczeta?.wynik) throw new BladApi(429, 'za_duzo_prob');
  let wynik: W;
  try {
    wynik = await proba();
  } catch (blad) {
    // Awaria po naszej stronie nie jest błędną próbą.
    await wykonaj('proba_cofnij');
    throw blad;
  }
  if (wynik.ok) await wykonaj('proba_udana');
  return wynik;
}
