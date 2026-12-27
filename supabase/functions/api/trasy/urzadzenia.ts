import { Hono } from 'hono';
import { BladApi } from '../bledy.ts';
import { zapiszLog } from '../log.ts';
import { zlozWiadomosc } from '../poczta.ts';
import { skrot, zLimitemWysylki } from '../proby.ts';
import { wymagajSesji, znacznikUrzadzenia } from '../sesja.ts';
import type { Kontekst, Srodowisko, Zaleznosci } from '../srodowisko.ts';
import { polaZadania, tekst } from './sesja.ts';

/** Skrót znacznika z nagłówka. Panel losuje znacznik (UUID), więc krótszy to błąd. */
async function skrotZnacznika(c: Kontekst): Promise<string> {
  const znacznik = znacznikUrzadzenia(c) ?? '';
  if (znacznik.length < 32 || znacznik.length > 100) throw new BladApi(422, 'urzadzenie');
  return skrot(znacznik);
}

/** Kod na nowym komputerze (W-03 R1). Do potwierdzenia trasy za `wymagajUrzadzenia` odpowiadają 403. */
export function trasyUrzadzen(z: Zaleznosci) {
  const { baza, poczta } = z;
  const trasy = new Hono<Srodowisko>();

  trasy.use('*', wymagajSesji(z), async (c, next) => {
    await next();
    if (c.error instanceof BladApi && c.error.status === 429) zapiszLog(c, 'sesja.limit_prob');
  });

  trasy.post('/kod', async (c) => {
    const { kto, uzytkownik } = c.get('sesja');
    const znacznik = await skrotZnacznika(c);
    await zLimitemWysylki(baza, uzytkownik.email, async () => {
      const [w] = await baza.jakoOsoba(kto, (q) =>
        q<{ kod: string }>('select redacta.urzadzenie_wydaj_kod($1) as kod', [znacznik]),
      );
      try {
        await poczta.wyslij(
          zlozWiadomosc({
            do: uzytkownik.email,
            temat: 'Kod do Redacty',
            akapity: [
              `Wpisz ten kod w panelu Redacta w Wordzie: ${w!.kod}`,
              'Kod jest ważny 15 minut. Nowy kod unieważnia poprzedni.',
              'Jeśli to nie Ty, ktoś zna Twoje hasło. Zmień je i nikomu nie podawaj kodu.',
            ],
            odnosniki: [{ adres: `${z.adresAplikacji}/haslo`, tekst: 'Zmień hasło' }],
          }),
        );
      } catch {
        // Bez treści błędu: serwer poczty może w niej podać adres odbiorcy.
        zapiszLog(c, 'poczta.blad', 'kod_urzadzenia');
        throw new BladApi(503, 'poczta_niedostepna');
      }
    });
    zapiszLog(c, 'urzadzenie.kod');
    return c.json({ stan: 'kod_wyslany' });
  });

  trasy.post('/potwierdz', async (c) => {
    const znacznik = await skrotZnacznika(c);
    const kod = tekst((await polaZadania(c)).kod, 20).replace(/\s/g, '');
    if (!/^\d{6}$/.test(kod)) throw new BladApi(422, 'niepoprawne_dane');
    const [w] = await baza.jakoOsoba(c.get('sesja').kto, (q) =>
      q<{ wynik: 'ok' | 'bledny_kod' | 'za_duzo_prob' }>('select redacta.urzadzenie_potwierdz($1, $2) as wynik', [
        znacznik,
        kod,
      ]),
    );
    if (w?.wynik === 'za_duzo_prob') throw new BladApi(429, 'za_duzo_prob');
    if (w?.wynik !== 'ok') {
      zapiszLog(c, 'sesja.odmowa', 'bledny_kod');
      throw new BladApi(400, 'bledny_kod');
    }
    zapiszLog(c, 'urzadzenie.potwierdzone');
    return c.body(null, 204);
  });

  return trasy;
}
