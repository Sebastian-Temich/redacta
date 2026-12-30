import { Hono } from 'hono';
import type {
  ListaPanelu, ListaPaneluWersji2, PaczkaList, PaczkaListWersji2, RodzajListy, TrescListy,
} from '../../../../packages/kontrakt/src/index.ts';
import { regulyListy, regulyListyWersji2 } from '../../../../packages/kontrakt/src/index.ts';
import { wymagajDostepu, type StanOsoby } from '../dostep.ts';
import { zapiszLog } from '../log.ts';
import { skrot } from '../proby.ts';
import { wymagajSesji, wymagajUrzadzenia } from '../sesja.ts';
import type { Srodowisko, Zaleznosci } from '../srodowisko.ts';

type ListaZBazy = Omit<ListaPanelu, 'reguly'> & { rodzaj: RodzajListy; reguly: TrescListy | null };

/**
 * Listy z licencji z regułami obowiązującej wersji, a z `wersja=2` także przegląd ogólny (ADR-011). Wybór wersji
 * i dostęp liczy baza (redacta.listy_panelu, redacta.listy_panelu_wersji_2).
 */
export function trasyList(z: Zaleznosci) {
  const trasy = new Hono<Srodowisko>();

  trasy.get('/', wymagajSesji(z), wymagajUrzadzenia, async (c) => {
    const wersja2 = c.req.query('wersja') === '2';
    const [w] = await z.baza.jakoOsoba(c.get('sesja').kto, (q) =>
      q<{ stan: StanOsoby; listy: ListaZBazy[] }>(
        `select redacta.moj_dostep() ->> 'stan' as stan, redacta.${wersja2 ? 'listy_panelu_wersji_2' : 'listy_panelu'}() as listy`,
      ),
    );
    if (!w) throw new Error('brak wyniku listy_panelu');
    wymagajDostepu(c, w.stan);

    // Drugi raz wybieramy pola wprost, żeby nowe pole punktu nie wyszło z serwera samo (W-06/K8).
    const listy = w.listy.map(({ id, nazwa, rodzaj, wersja, reguly, od }): ListaPanelu | ListaPaneluWersji2 =>
      wersja2
        ? { id, nazwa, rodzaj, wersja, reguly: reguly && regulyListyWersji2(reguly, rodzaj), od }
        : { id, nazwa, wersja, reguly: reguly && regulyListy(reguly), od },
    );
    const znacznik = await skrot(JSON.stringify(listy));
    for (const l of listy) if (l.wersja) zapiszLog(c, 'lista.pobrana', l.wersja, l.id);
    c.header('etag', `"${znacznik}"`);
    // Pośrednik, który kompresuje odpowiedzi, może zmienić znacznik na słaby (W/).
    if (c.req.header('if-none-match')?.replace(/^W\//, '') === `"${znacznik}"`) return c.body(null, 304);
    return c.json({ znacznik, listy } as PaczkaList | PaczkaListWersji2);
  });

  return trasy;
}
