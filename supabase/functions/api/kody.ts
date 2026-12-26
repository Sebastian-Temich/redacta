import type { TokenyAuth, WynikAuth } from './auth.ts';
import { BladApi } from './bledy.ts';
import { zLimitemProb } from './proby.ts';
import type { Zaleznosci } from './srodowisko.ts';

/**
 * Potwierdza adres kodem z rejestracji. Supabase Auth trzyma kod przez godzinę, tak jak link do hasła,
 * więc 15 minut z W-02 R2 sprawdzamy tutaj. Zły i wygasły kod dają tę samą odpowiedź.
 */
export async function potwierdzKodKonta({ auth, baza }: Zaleznosci, email: string, kod: string): Promise<TokenyAuth> {
  const wynik = await zLimitemProb(baza, email, 'kod', async (): Promise<WynikAuth<TokenyAuth>> => {
    const [w] = await baza.jakoSystem((q) =>
      q<{ swiezy: boolean }>('select redacta.kod_konta_swiezy($1) as swiezy', [email]),
    );
    if (!w?.swiezy) return { ok: false, status: 400, kod: 'otp_expired' };
    return auth.potwierdzRejestracje(email, kod.replace(/\s/g, ''));
  });
  if (!wynik.ok) throw new BladApi(400, 'bledny_kod');
  return wynik.dane;
}
