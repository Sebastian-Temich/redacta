import { Hono } from 'hono';
import {
  czyPrzypisanie, dajeDostep, type Oczekujacy, type Przypisanie, type StanLicencji, type WynikPrzypisania,
  type WynikWiadomosci,
} from '../../../../packages/kontrakt/src/index.ts';
import type { Zapytanie } from '../baza.ts';
import { BladApi } from '../bledy.ts';
import { pola, tekst, uuid, type Pola } from '../dane.ts';
import { zapiszLog } from '../log.ts';
import type { Kontekst, Srodowisko, Zaleznosci } from '../srodowisko.ts';
import { wiadomoscODostepie } from '../wiadomosci/oczekujace.ts';

interface Adresat {
  email: string;
  organizacja: string;
}

/** Osoba przypisana z „Oczekujących”, która ma teraz dostęp. Bez niego nie ma do kogo pisać (E-005). */
async function adresat(q: Zapytanie, konto: string): Promise<Adresat | undefined> {
  const [a] = await q<Adresat & { stan: StanLicencji }>(
    `select s.email, o.nazwa as organizacja, redacta.stan_licencji(o.id) as stan from redacta.osoby s
     join redacta.organizacje o on o.id = s.organizacja_id
     where s.user_id = $1 and s.stan = 'aktywna' and exists (
       select 1 from redacta.dziennik d where d.zdarzenie = 'oczekujace.przypisanie' and d.obiekt_id = s.id
     )`,
    [konto],
  );
  return a && dajeDostep(a.stan) ? { email: a.email, organizacja: a.organizacja } : undefined;
}

async function przypisanie(c: Kontekst): Promise<Przypisanie> {
  const p = await pola(c);
  if ((p.jednostka_id === undefined) === (p.nowa === undefined)) throw new BladApi(422, 'organizacja');
  if (typeof p.nowa === 'object' && p.nowa !== null) {
    const nowa = p.nowa as Pola;
    if (!Number.isInteger(nowa.stanowiska)) throw new BladApi(422, 'stanowiska');
    for (const pole of ['nazwa', 'typ', 'nip', 'jednostka']) tekst(nowa, pole);
  }
  tekst(p, 'rola');
  if (!czyPrzypisanie(p)) throw new BladApi(422, 'niepoprawne_dane');
  return p;
}

/**
 * Oczekujące na dostęp (W-23). Rolę i drugi składnik sprawdza trasyAdmina, bo app.ts rejestruje te trasy po niej,
 * a drugi raz każda funkcja SQL.
 */
export function trasyOczekujacych(z: Zaleznosci) {
  const wBazie = <W>(c: Kontekst, praca: (q: Zapytanie) => Promise<W>) => z.baza.jakoOsoba(c.get('sesja').kto, praca);
  const konto = (c: Kontekst) => uuid(c.req.param('konto'));

  /** Dostęp jest już zapisany, więc awaria poczty go nie cofa, tylko trafia do odpowiedzi. */
  async function wyslij(a: Adresat): Promise<boolean> {
    try {
      await z.poczta.wyslij(wiadomoscODostepie({ ...a, adresAplikacji: z.adresAplikacji }));
      return true;
    } catch {
      // Bez treści błędu: serwer poczty może w niej podać adres odbiorcy.
      return false;
    }
  }

  return new Hono<Srodowisko>()
    .get('/', async (c) => {
      const [w] = await wBazie(c, (q) => q<{ lista: Oczekujacy[] }>('select redacta.oczekujace() as lista'));
      return c.json(w!.lista);
    })
    .post('/:konto/przypisz', async (c) => {
      const id = konto(c);
      const p = await przypisanie(c);
      const { wynik, do: a } = await wBazie(c, async (q) => {
        const [w] = await q<{ wynik: Omit<WynikPrzypisania, 'wyslano'> & { osoba_id: string } }>(
          'select redacta.oczekujacy_przypisz($1, $2, $3::text::jsonb, $4) as wynik',
          [id, 'nowa' in p ? null : p.jednostka_id, 'nowa' in p ? JSON.stringify(p.nowa) : null, p.rola],
        );
        return { wynik: w!.wynik, do: await adresat(q, id) };
      });
      const { osoba_id, organizacja_id, stan, wazna_do } = wynik;
      const wyslano = a !== undefined && (await wyslij(a));
      zapiszLog(c, a && !wyslano ? 'oczekujace.poczta_blad' : 'oczekujace.przypisano', undefined, osoba_id);
      return c.json({ organizacja_id, stan, wazna_do, wyslano } satisfies WynikPrzypisania);
    })
    .post('/:konto/wiadomosc', async (c) => {
      const id = konto(c);
      const a = await wBazie(c, (q) => adresat(q, id));
      if (!a) throw new BladApi(404, 'nie_znaleziono');
      const wyslano = await wyslij(a);
      zapiszLog(c, wyslano ? 'oczekujace.wiadomosc' : 'oczekujace.poczta_blad');
      return c.json({ wyslano } satisfies WynikWiadomosci);
    })
    .post('/:konto/odrzuc', async (c) => {
      const id = konto(c);
      await wBazie(c, (q) => q('select redacta.oczekujacy_odrzuc($1)', [id]));
      zapiszLog(c, 'oczekujace.odrzucono');
      return c.body(null, 204);
    });
}
