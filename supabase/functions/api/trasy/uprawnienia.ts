import { Hono } from 'hono';
import type { PowodOdmowy, Uprawnienia } from '../../../../packages/kontrakt/src/index.ts';
import { BladApi } from '../bledy.ts';
import { zapiszLog } from '../log.ts';
import { wymagajSesji, wymagajUrzadzenia } from '../sesja.ts';
import type { Srodowisko, Zaleznosci } from '../srodowisko.ts';

/** Stan dostępu liczy baza (redacta.moj_dostep), API tylko go przekazuje. */
export function trasyUprawnien(z: Zaleznosci) {
  const trasy = new Hono<Srodowisko>();

  trasy.get('/', wymagajSesji(z), wymagajUrzadzenia, async (c) => {
    const [w] = await z.baza.jakoOsoba(c.get('sesja').kto, (q) =>
      q<{ dostep: Uprawnienia | { stan: PowodOdmowy } }>('select redacta.moj_dostep() as dostep'),
    );
    if (!w) throw new Error('brak wyniku moj_dostep');
    const { dostep } = w;
    if (dostep.stan === 'cofniety' || dostep.stan === 'zablokowana') {
      zapiszLog(c, 'dostep.odmowa', dostep.stan);
      throw new BladApi(403, 'brak_dostepu', { powod: dostep.stan });
    }
    if (dostep.stan === 'czeka') zapiszLog(c, 'dostep.brak');
    else zapiszLog(c, 'dostep.ok');
    return c.json(dostep);
  });

  return trasy;
}
