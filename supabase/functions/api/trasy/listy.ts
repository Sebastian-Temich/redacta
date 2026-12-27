import { Hono } from 'hono';
import type { ListaPanelu, PaczkaList, PowodOdmowy, TrescListy, Uprawnienia } from '../../../../packages/kontrakt/src/index.ts';
import { regulyListy } from '../../../../packages/kontrakt/src/index.ts';
import { BladApi } from '../bledy.ts';
import { zapiszLog } from '../log.ts';
import { skrot } from '../proby.ts';
import { wymagajSesji, wymagajUrzadzenia } from '../sesja.ts';
import type { Srodowisko, Zaleznosci } from '../srodowisko.ts';

/** Listy z licencji z regułami obowiązującej wersji. Wybór wersji i dostęp liczy baza (redacta.listy_panelu). */
export function trasyList(z: Zaleznosci) {
  const trasy = new Hono<Srodowisko>();

  trasy.get('/', wymagajSesji(z), wymagajUrzadzenia, async (c) => {
    const [w] = await z.baza.jakoOsoba(c.get('sesja').kto, (q) =>
      q<{ stan: Uprawnienia['stan'] | PowodOdmowy; listy: ListaPanelu[] }>(
        "select redacta.moj_dostep() ->> 'stan' as stan, redacta.listy_panelu() as listy",
      ),
    );
    if (!w) throw new Error('brak wyniku listy_panelu');
    if (w.stan === 'cofniety' || w.stan === 'zablokowana') {
      zapiszLog(c, 'dostep.odmowa', w.stan);
      throw new BladApi(403, 'brak_dostepu', { powod: w.stan });
    }
    if (w.stan === 'czeka') {
      zapiszLog(c, 'dostep.odmowa', w.stan);
      throw new BladApi(403, 'brak_dostepu');
    }

    // Drugi raz wybieramy pola wprost, żeby nowe pole punktu nie wyszło z serwera samo (W-06/K8).
    const listy = w.listy.map(({ id, nazwa, wersja, reguly, od }): ListaPanelu => ({
      id, nazwa, wersja, reguly: reguly && regulyListy(reguly as TrescListy), od,
    }));
    const znacznik = await skrot(JSON.stringify(listy));
    for (const l of listy) if (l.wersja) zapiszLog(c, 'lista.pobrana', l.wersja, l.id);
    c.header('etag', `"${znacznik}"`);
    // Pośrednik, który kompresuje odpowiedzi, może zmienić znacznik na słaby (W/).
    if (c.req.header('if-none-match')?.replace(/^W\//, '') === `"${znacznik}"`) return c.body(null, 304);
    return c.json({ znacznik, listy } satisfies PaczkaList);
  });

  return trasy;
}
