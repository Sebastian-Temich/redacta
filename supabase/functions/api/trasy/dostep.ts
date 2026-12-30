import { Hono } from 'hono';
import type { ProsbaODostep, StanProsby, Uprawnienia, ZgodaDemo } from '../../../../packages/kontrakt/src/index.ts';
import { BladApi } from '../bledy.ts';
import { zapiszLog } from '../log.ts';
import { wymagajSesji } from '../sesja.ts';
import type { Srodowisko, Zaleznosci } from '../srodowisko.ts';
import { polaZadania } from './sesja.ts';

/** Zapisywana przy każdej zgodzie. Zmienić razem z tekstem zgód albo z punktem „Tryb demo” na stronie /regulamin. */
const WERSJA_ZGOD = 'robocza-2';

/** Zgody z packages/kontrakt (ZGODY_DEMO); test włącza demo tamtą listą. */
const ZGODY: readonly ZgodaDemo[] = ['praca_zawodowa', 'regulamin_demo', 'dokumenty_fikcyjne'];

const niepoprawne = () => new BladApi(422, 'niepoprawne_dane');

/** Nieznane pole to błąd, żeby nikt nie próbował podać limitu, typu klienta ani cudzego konta. */
function tylkoPola(pola: Record<string, unknown>, znane: readonly string[]) {
  if (Object.keys(pola).some((p) => !znane.includes(p))) throw niepoprawne();
}

function zgodyZadania(pola: Record<string, unknown>): ZgodaDemo[] {
  tylkoPola(pola, ['zgody']);
  const { zgody } = pola;
  if (!Array.isArray(zgody) || !zgody.every((z) => (ZGODY as readonly unknown[]).includes(z))) throw niepoprawne();
  return zgody as ZgodaDemo[];
}

/** Tylko kształt. Wartości sprawdza baza, a jej kod wskazuje pole. */
function prosbaZadania(pola: Record<string, unknown>): Record<keyof ProsbaODostep, string | null> {
  tylkoPola(pola, ['organizacja', 'rodzaj', 'nip']);
  const { organizacja, rodzaj, nip } = pola;
  if (typeof organizacja !== 'string' || typeof rodzaj !== 'string' || (nip !== null && typeof nip !== 'string')) {
    throw niepoprawne();
  }
  return { organizacja: organizacja.trim(), rodzaj, nip };
}

/** HMAC adresu (ADR-008). Przedrostek oddziela go od tokenów wypisania liczonych tym samym kluczem. */
async function sladAdresu(klucz: string, email: string): Promise<string> {
  const bajty = Uint8Array.from(klucz.match(/../g) ?? [], (b) => parseInt(b, 16));
  const hmac = await crypto.subtle.importKey('raw', bajty, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const podpis = await crypto.subtle.sign('HMAC', hmac, new TextEncoder().encode(`demo:${email.trim().toLowerCase()}`));
  return Array.from(new Uint8Array(podpis), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Włączenie demo i prośba o dostęp (W-22). Wystarcza sesja: nowy komputer nie chroni tu żadnych cudzych danych. */
export function trasyDostepu(z: Zaleznosci) {
  const { baza } = z;
  const trasy = new Hono<Srodowisko>();

  trasy.use('*', async (c, next) => {
    await next();
    if (c.res.status >= 500) zapiszLog(c, 'dostep.blad');
    else if (c.error instanceof BladApi && [403, 409].includes(c.error.status)) {
      zapiszLog(c, 'dostep.odmowa', c.error.tresc.kod);
    }
  });
  trasy.use('*', wymagajSesji(z));

  trasy.post('/demo', async (c) => {
    const zgody = zgodyZadania(await polaZadania(c));
    const { kto, uzytkownik } = c.get('sesja');
    // Bez klucza nie da się pilnować 12 miesięcy bez nowego demo, więc demo się nie włącza.
    if (!z.kluczHmac) throw new Error('brak klucza HMAC');
    const slad = await sladAdresu(z.kluczHmac, uzytkownik.email);
    const [w] = await baza.jakoOsoba(kto, (q) =>
      q<{ dostep: Uprawnienia }>(
        'select redacta.demo_wlacz(array(select jsonb_array_elements_text($1::text::jsonb)), $2, $3) as dostep',
        [JSON.stringify(zgody), WERSJA_ZGOD, slad],
      ),
    );
    if (!w) throw new Error('demo_wlacz bez wyniku');
    zapiszLog(c, 'dostep.demo');
    return c.json(w.dostep);
  });

  trasy.post('/prosba', async (c) => {
    const { organizacja, rodzaj, nip } = prosbaZadania(await polaZadania(c));
    const [w] = await baza.jakoOsoba(c.get('sesja').kto, async (q) => {
      await q('select redacta.prosba_zloz($1, $2, $3)', [organizacja, rodzaj, nip]);
      return q<{ prosba: StanProsby | null }>('select redacta.moja_prosba() as prosba');
    });
    if (!w?.prosba) throw new Error('moja_prosba bez wyniku');
    zapiszLog(c, 'dostep.prosba');
    return c.json(w.prosba);
  });

  return trasy;
}
