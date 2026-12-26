import { createMiddleware } from 'hono/factory';
import type { RolaIskt } from '../../../packages/kontrakt/src/index.ts';
import { BladApi } from './bledy.ts';
import type { Tozsamosc } from './baza.ts';
import { zapiszLog } from './log.ts';
import { skrot } from './proby.ts';
import type { Kontekst, Sesja, Srodowisko, Zaleznosci } from './srodowisko.ts';

interface WynikSprawdzenia {
  sesja: 'ok' | 'brak' | 'wygasla';
  drugi_skladnik: boolean;
  urzadzenie: boolean;
  role: RolaIskt[];
}

/** Odczytuje pola tokenu. Wołać tylko po sprawdzeniu podpisu przez Supabase Auth. */
function polaTokenu(token: string): Tozsamosc | undefined {
  try {
    const srodek = (token.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/');
    const { sub, session_id, aal } = JSON.parse(atob(srodek)) as Record<string, unknown>;
    if (typeof sub !== 'string' || typeof session_id !== 'string' || typeof aal !== 'string') return undefined;
    return { sub, session_id, aal };
  } catch {
    return undefined;
  }
}

const TOKEN = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/i;

export function tokenZadania(c: Kontekst): string | undefined {
  return TOKEN.exec(c.req.header('authorization') ?? '')?.[1];
}

/** Podpis tokenu, istnienie i wiek sesji oraz urządzenie. Zwraca powód odmowy zamiast sesji. */
export async function sprawdzSesje(
  { auth, baza }: Zaleznosci,
  token: string,
  znacznik: string | undefined,
): Promise<Sesja | 'brak' | 'wygasla'> {
  const uzytkownik = await auth.uzytkownik(token);
  if (!uzytkownik.ok) {
    if (uzytkownik.status === 429) throw new BladApi(503, 'auth_niedostepne');
    return 'brak';
  }
  const kto = polaTokenu(token);
  if (!kto || kto.sub !== uzytkownik.dane.id) return 'brak';
  const znacznikSkrot = znacznik ? await skrot(znacznik) : null;
  const [w] = await baza.jakoOsoba(kto, (q) =>
    q<{ wynik: WynikSprawdzenia }>('select redacta.sesja_sprawdz($1) as wynik', [znacznikSkrot]),
  );
  if (!w || w.wynik.sesja !== 'ok') return w?.wynik.sesja === 'wygasla' ? 'wygasla' : 'brak';
  return {
    token,
    kto,
    uzytkownik: uzytkownik.dane,
    role: w.wynik.role,
    drugiSkladnik: w.wynik.drugi_skladnik,
    urzadzeniePotwierdzone: w.wynik.urzadzenie,
  };
}

/** Nagłówek z packages/kontrakt (NAGLOWEK_URZADZENIA); test pilnuje, że nazwy są takie same. */
export const znacznikUrzadzenia = (c: Kontekst) => c.req.header('x-redacta-urzadzenie');

export const wymagajSesji = (z: Zaleznosci) =>
  createMiddleware<Srodowisko>(async (c, next) => {
    const token = tokenZadania(c);
    const sesja = token ? await sprawdzSesje(z, token, znacznikUrzadzenia(c)) : 'brak';
    if (typeof sesja === 'string') {
      zapiszLog(c, 'dostep.sesja', sesja);
      throw new BladApi(401, sesja === 'wygasla' ? 'sesja_wygasla' : 'brak_sesji');
    }
    c.set('sesja', sesja);
    await next();
  });

/** Wołać po `wymagajSesji`. Sama sesja z hasła bez potwierdzonego urządzenia nie daje dostępu (W-03/K7). */
export const wymagajUrzadzenia = createMiddleware<Srodowisko>(async (c, next) => {
  if (!c.get('sesja').urzadzeniePotwierdzone) {
    zapiszLog(c, 'sesja.kod');
    throw new BladApi(403, 'kod_wymagany');
  }
  await next();
});
