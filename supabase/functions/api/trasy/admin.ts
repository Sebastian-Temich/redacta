import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import type {
  KontoIskt, NazwaListy, OrganizacjaNaLiscie, OrganizacjaSzczegoly, RolaIskt, StronaDziennika, UstawieniaPublikacji,
  WpisDziennika, WynikZaproszenia,
} from '../../../../packages/kontrakt/src/index.ts';
import { losoweHaslo, zaproszoneDoIskt, type KontoAuth } from '../auth-admin.ts';
import type { Zapytanie } from '../baza.ts';
import { BladApi } from '../bledy.ts';
import { data, idZeSciezki, pola, tekst, uuid, wersja, type Pola } from '../dane.ts';
import { zapiszLog } from '../log.ts';
import { zlozWiadomosc } from '../poczta.ts';
import { skrot } from '../proby.ts';
import { wymagajSesji } from '../sesja.ts';
import type { Kontekst, Srodowisko, Zaleznosci } from '../srodowisko.ts';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ROLE: readonly RolaIskt[] = ['administrator', 'ekspert', 'zatwierdzajacy'];
const WPISOW_NA_STRONIE = 50;

function jednostki(p: Pola): string {
  if (!Array.isArray(p.jednostki) || p.jednostki.length > 500) throw new BladApi(422, 'jednostka');
  return JSON.stringify(
    p.jednostki.map((j: unknown) => {
      if (typeof j !== 'object' || j === null) throw new BladApi(422, 'jednostka');
      const { id, stanowiska } = j as Pola;
      if (!Number.isInteger(stanowiska)) throw new BladApi(422, 'stanowiska');
      return { ...(id === undefined ? {} : { id: uuid(id) }), nazwa: tekst(j as Pola, 'nazwa'), stanowiska };
    }),
  );
}

function role(p: Pola): RolaIskt[] {
  if (!Array.isArray(p.role) || !p.role.every((r) => ROLE.includes(r as RolaIskt))) throw new BladApi(422, 'rola');
  return [...new Set(p.role as RolaIskt[])];
}

function imieNazwisko(p: Pola): string {
  const w = tekst(p, 'imie_nazwisko')?.trim() ?? '';
  if (w.length < 2 || w.length > 120) throw new BladApi(422, 'imie_nazwisko');
  return w;
}

// Listy i obiekty idą do bazy jako tekst JSON: sterownik postgres koduje parametr jsonb drugi raz, a PGlite nie.
const TABLICA = (nr: number) => `array(select jsonb_array_elements_text($${nr}::text::jsonb))`;

/** Jedyna osoba klienta indywidualnego `o`; jego nazwa w bazie jest techniczna (W-23 R8). */
const INDYWIDUALNA = "o.typ = 'osoba' and i.organizacja_id = o.id and i.stan <> 'usunieta'";

/**
 * Panel ISKT (W-05). Rolę i drugi składnik sprawdza tu API, a drugi raz każda funkcja SQL i RLS (ADR-003).
 * Zmiany i dziennik zapisuje baza w jednej transakcji.
 */
export function trasyAdmina(z: Zaleznosci) {
  const trasy = new Hono<Srodowisko>();
  const wBazie = <W>(c: Kontekst, praca: (q: Zapytanie) => Promise<W>) => z.baza.jakoOsoba(c.get('sesja').kto, praca);

  trasy.use(
    '*',
    wymagajSesji(z),
    createMiddleware<Srodowisko>(async (c, next) => {
      const sesja = c.get('sesja');
      const powod = !sesja.drugiSkladnik
        ? 'brak_drugiego_skladnika'
        : !sesja.role.includes('administrator')
          ? 'brak_roli'
          : undefined;
      if (powod) {
        zapiszLog(c, 'admin.odmowa', powod);
        throw new BladApi(403, powod);
      }
      await next();
      if (!(c.error instanceof BladApi)) return;
      if (c.error.status === 409) zapiszLog(c, 'admin.konflikt', c.error.tresc.kod);
      if (c.error.status === 403) zapiszLog(c, 'admin.odmowa', c.error.tresc.kod);
    }),
  );

  // Organizacje ----------------------------------------------------------------------------------------

  trasy.get('/organizacje', async (c) => {
    const lista = await wBazie(c, (q) =>
      q<OrganizacjaNaLiscie>(
        // Po końcu demo zostaje klient indywidualny bez osoby: nie ma nazwiska ani dostępu, więc nie ma go na liście.
        `select o.id, coalesce(i.imie_nazwisko, o.nazwa) as nazwa, o.typ, count(j.id)::int as jednostki,
           coalesce(sum(j.stanowiska), 0)::int as stanowiska,
           (select count(*)::int from redacta.osoby s
            where s.organizacja_id = o.id and s.stan in ('zaproszona', 'aktywna')) as osoby,
           redacta.stan_licencji(o.id) as stan, l.wazna_do::text as wazna_do, redacta.postep_demo(o.id) as demo
         from redacta.organizacje o
         join redacta.licencje l on l.organizacja_id = o.id
         left join redacta.osoby i on ${INDYWIDUALNA}
         left join redacta.jednostki j on j.organizacja_id = o.id
         where o.typ <> 'osoba' or i.id is not null
         group by o.id, l.organizacja_id, i.id order by lower(coalesce(i.imie_nazwisko, o.nazwa)), o.id`,
      ),
    );
    return c.json(lista);
  });

  trasy.get('/organizacje/:id', async (c) => {
    const id = idZeSciezki(c);
    const wynik = await wBazie(c, async (q): Promise<OrganizacjaSzczegoly> => {
      const [o] = await q<Omit<OrganizacjaSzczegoly, 'jednostki' | 'licencja' | 'blokada' | 'osoby'>>(
        `select o.id, coalesce(i.imie_nazwisko, o.nazwa) as nazwa, o.nip, o.typ, o.kontakt_nazwa, o.kontakt_email,
           o.informatyk_nazwa, o.informatyk_email, o.wersja, redacta.postep_demo(o.id) as demo
         from redacta.organizacje o left join redacta.osoby i on ${INDYWIDUALNA} where o.id = $1`,
        [id],
      );
      const [licencja] = await q<OrganizacjaSzczegoly['licencja']>(
        `select wersja, rodzaj, wazna_od::text, wazna_do::text, umowa_data::text, pokaz_od::text, to_jsonb(listy) as listy,
           redacta.stan_licencji(organizacja_id) as stan
         from redacta.licencje where organizacja_id = $1`,
        [id],
      );
      if (!o || !licencja) throw new BladApi(404, 'nie_znaleziono');
      const [blokada] = await q<{ powod: string; od: string }>(
        'select powod, od from redacta.blokady where organizacja_id = $1',
        [id],
      );
      return {
        ...o,
        licencja,
        blokada: blokada ?? null,
        jednostki: await q(
          `select j.id, j.nazwa, j.stanowiska,
             (select count(*)::int from redacta.osoby s
              where s.jednostka_id = j.id and s.stan in ('zaproszona', 'aktywna')) as zajete
           from redacta.jednostki j where j.organizacja_id = $1 order by j.utworzono, lower(j.nazwa)`,
          [id],
        ),
        osoby: await q(
          `select s.id, s.imie_nazwisko, s.email, s.jednostka_id, s.rola, s.stan,
             case when s.stan = 'zaproszona' then (
               select jsonb_build_object('wysylka', w.wysylka, 'wazne_do', w.wazne_do)
               from redacta.zaproszenia w where w.osoba_id = s.id order by w.utworzono desc limit 1
             ) end as zaproszenie
           from redacta.osoby s where s.organizacja_id = $1 and s.stan <> 'usunieta'
           order by s.stan = 'cofnieta', lower(s.imie_nazwisko), s.id`,
          [id],
        ),
      };
    });
    return c.json(wynik);
  });

  async function zapiszOrganizacje(c: Kontekst, id: string | null): Promise<string> {
    const p = await pola(c);
    const kontakt = Object.fromEntries(
      ['kontakt_nazwa', 'kontakt_email', 'informatyk_nazwa', 'informatyk_email'].map((n) => [n, tekst(p, n)]),
    );
    const parametry = [
      id, id === null ? null : wersja(p), tekst(p, 'nazwa'), tekst(p, 'nip'), tekst(p, 'typ'),
      JSON.stringify(kontakt), jednostki(p),
    ];
    const [w] = await wBazie(c, (q) =>
      q<{ id: string }>(
        'select redacta.organizacja_zapisz($1, $2, $3, $4, $5, $6::text::jsonb, $7::text::jsonb) as id',
        parametry,
      ),
    );
    zapiszLog(c, 'admin.zmiana', 'organizacja', w!.id);
    return w!.id;
  }

  trasy.post('/organizacje', async (c) => c.json({ id: await zapiszOrganizacje(c, null) }, 201));
  trasy.put('/organizacje/:id', async (c) => c.json({ id: await zapiszOrganizacje(c, idZeSciezki(c)) }));

  // Licencja -------------------------------------------------------------------------------------------

  trasy.put('/organizacje/:id/licencja', async (c) => {
    const id = idZeSciezki(c);
    const p = await pola(c);
    if (!Array.isArray(p.listy) || !p.listy.every((l) => typeof l === 'string' && l.length <= 60)) {
      throw new BladApi(422, 'listy');
    }
    const parametry = [
      id, wersja(p), tekst(p, 'rodzaj'), data(p, 'wazna_od'), data(p, 'wazna_do'), data(p, 'umowa_data'),
      JSON.stringify(p.listy),
    ];
    await wBazie(c, (q) =>
      q(
        `select redacta.licencja_zapisz($1, $2, $3, $4::text::date, $5::text::date, $6::text::date, ${TABLICA(7)})`,
        parametry,
      ),
    );
    zapiszLog(c, 'admin.zmiana', 'licencja', id);
    return c.json({ id });
  });

  trasy.post('/organizacje/:id/blokada', async (c) => {
    const id = idZeSciezki(c);
    const powod = tekst(await pola(c), 'powod');
    await wBazie(c, (q) => q('select redacta.licencja_zablokuj($1, $2)', [id, powod]));
    zapiszLog(c, 'admin.zmiana', 'blokada', id);
    return c.json({ id }, 201);
  });

  trasy.delete('/organizacje/:id/blokada', async (c) => {
    const id = idZeSciezki(c);
    await wBazie(c, (q) => q('select redacta.licencja_odblokuj($1)', [id]));
    zapiszLog(c, 'admin.zmiana', 'odblokowanie', id);
    return c.json({ id });
  });

  // Osoby ----------------------------------------------------------------------------------------------

  /** Token zna tylko wiadomość; w bazie jest jego skrót. */
  const nowyToken = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');

  /** Osoba jest już zapisana, więc awaria poczty nie cofa zmiany, tylko trafia do odpowiedzi (W-05). */
  async function wyslijZaproszenie(c: Kontekst, osoba: string, zaproszenie: string, token: string) {
    const [o] = await wBazie(c, (q) =>
      q<{ email: string; organizacja: string }>(
        `select s.email, o.nazwa as organizacja from redacta.osoby s
         join redacta.organizacje o on o.id = s.organizacja_id where s.id = $1`,
        [osoba],
      ),
    );
    let wyslane = true;
    try {
      await z.poczta.wyslij(
        zlozWiadomosc({
          do: o!.email,
          temat: 'Zaproszenie do Redacty',
          akapity: [
            `${o!.organizacja} daje Ci dostęp do Redacty.`,
            'Załóż konto z tym adresem e-mail i potwierdź go kodem. Zaproszenie jest ważne 7 dni.',
          ],
          // Token po „#” nie trafia do logów serwera, tak jak w szablonach Supabase Auth.
          odnosniki: [{ adres: `${z.adresAplikacji}/rejestracja#zaproszenie=${token}`, tekst: 'Załóż konto' }],
        }),
      );
    } catch {
      // Bez treści błędu: serwer poczty może w niej podać adres odbiorcy.
      zapiszLog(c, 'poczta.blad', 'zaproszenie');
      wyslane = false;
    }
    await wBazie(c, (q) => q('select redacta.zaproszenie_wynik($1, $2)', [zaproszenie, wyslane]));
    return wyslane ? ('wyslane' as const) : ('blad' as const);
  }

  trasy.post('/osoby', async (c) => {
    const p = await pola(c);
    const token = nowyToken();
    const parametry = [
      uuid(p.jednostka_id), tekst(p, 'imie_nazwisko'), tekst(p, 'email'), tekst(p, 'rola'), await skrot(token),
    ];
    const [w] = await wBazie(c, (q) =>
      q<{ wynik: { osoba_id: string; zaproszenie_id: string | null } }>(
        'select redacta.osoba_dodaj($1, $2, $3, $4, $5) as wynik',
        parametry,
      ),
    );
    const { osoba_id, zaproszenie_id } = w!.wynik;
    zapiszLog(c, 'admin.zmiana', 'osoba', osoba_id);
    const zaproszenie = zaproszenie_id ? await wyslijZaproszenie(c, osoba_id, zaproszenie_id, token) : null;
    return c.json({ zaproszenie } satisfies WynikZaproszenia, zaproszenie === 'blad' ? 200 : 201);
  });

  trasy.post('/osoby/:id/zaproszenie', async (c) => {
    const id = idZeSciezki(c);
    const token = nowyToken();
    const skrotTokenu = await skrot(token);
    const [w] = await wBazie(c, (q) =>
      q<{ id: string | null }>('select redacta.zaproszenie_ponow($1, $2) as id', [id, skrotTokenu]),
    );
    zapiszLog(c, 'admin.zmiana', 'zaproszenie', id);
    const zaproszenie = w!.id ? await wyslijZaproszenie(c, id, w!.id, token) : null;
    return c.json({ zaproszenie } satisfies WynikZaproszenia);
  });

  trasy.put('/osoby/:id', async (c) => {
    const id = idZeSciezki(c);
    const p = await pola(c);
    const parametry = [id, uuid(p.jednostka_id), tekst(p, 'rola')];
    await wBazie(c, (q) => q('select redacta.osoba_zmien($1, $2, $3)', parametry));
    zapiszLog(c, 'admin.zmiana', 'osoba', id);
    return c.json({ id });
  });

  for (const czynnosc of ['cofnij', 'przywroc'] as const) {
    trasy.post(`/osoby/:id/${czynnosc}`, async (c) => {
      const id = idZeSciezki(c);
      await wBazie(c, (q) => q(`select redacta.osoba_${czynnosc}($1)`, [id]));
      zapiszLog(c, 'admin.zmiana', `osoba_${czynnosc}`, id);
      return c.json({ id });
    });
  }

  // Konta ISKT -----------------------------------------------------------------------------------------

  trasy.get('/konta', async (c) => {
    const konta = await wBazie(c, (q) =>
      q<{ id: string; imie_nazwisko: string; role: RolaIskt[] }>(
        `select r.user_id as id, coalesce(k.imie_nazwisko, '') as imie_nazwisko, jsonb_agg(r.rola order by r.rola) as role
         from redacta.role_iskt r left join redacta.konta k on k.user_id = r.user_id
         group by r.user_id, k.imie_nazwisko order by lower(k.imie_nazwisko), r.user_id`,
      ),
    );
    const lista: KontoIskt[] = await Promise.all(
      konta.map(async (k) => {
        const konto = await z.authAdmin.konto(k.id);
        return { ...k, email: konto?.email ?? null, potwierdzone: Boolean(konto?.email_confirmed_at) };
      }),
    );
    return c.json(lista);
  });

  const ustawRole = (c: Kontekst, konto: string, nazwisko: string, noweRole: RolaIskt[]) =>
    wBazie(c, (q) =>
      q(`select redacta.iskt_ustaw_role($1, $2, ${TABLICA(3)})`, [konto, nazwisko, JSON.stringify(noweRole)]),
    );

  const ZAPROSZONE = { user_metadata: { zaproszenie_iskt: true } } as const;

  /**
   * Niepotwierdzone konto mógł założyć w rejestracji ktoś obcy, z własnym hasłem i na cudzy adres. Losowe hasło
   * i znacznik zapisuje jedno zapytanie, więc rejestracja nie ustawi już swojego. Musi być przed zaproszeniem,
   * bo zmiana hasła unieważnia link.
   */
  async function odbierzHaslo(id: string): Promise<KontoAuth> {
    const w = await z.authAdmin.zmien(id, { password: losoweHaslo(), ...ZAPROSZONE });
    if (!w.ok) throw new BladApi(503, 'auth_niedostepne');
    return w.dane;
  }

  /** Konto z potwierdzonym adresem albo takie, do którego nikt jeszcze nie zna hasła. */
  async function kontoDoZaproszenia(email: string): Promise<KontoAuth> {
    let konto = await z.authAdmin.znajdz(email);
    if (!konto) {
      const nowe = await z.authAdmin.utworz({ email, password: losoweHaslo(), ...ZAPROSZONE });
      if (nowe.ok) return nowe.dane;
      // Ktoś założył je między odczytem a zapisem.
      if (nowe.kod === 'email_exists') konto = await z.authAdmin.znajdz(email);
    }
    if (!konto) throw new BladApi(503, 'auth_niedostepne');
    return konto.email_confirmed_at ? konto : odbierzHaslo(konto.id);
  }

  async function zaprosDoIskt(konto: KontoAuth) {
    const w = await z.authAdmin.zapros(konto.email).catch(() => undefined);
    if (w?.ok) return;
    // Bez zaproszenia właściciel adresu ma móc się zwyczajnie zarejestrować.
    await z.authAdmin.zmien(konto.id, { user_metadata: { zaproszenie_iskt: null } });
    throw new BladApi(503, 'auth_niedostepne');
  }

  /** Nowe konto dostaje link do ustawienia hasła, a istniejące same role. */
  trasy.post('/konta', async (c) => {
    const p = await pola(c);
    const email = (tekst(p, 'email') ?? '').trim().toLowerCase();
    if (email.length > 254 || !EMAIL.test(email)) throw new BladApi(422, 'email');
    const nazwisko = imieNazwisko(p);
    const noweRole = role(p);
    if (noweRole.length === 0) throw new BladApi(422, 'rola');

    const konto = await kontoDoZaproszenia(email);
    const zaproszone = !konto.email_confirmed_at;
    if (zaproszone) {
      await zaprosDoIskt(konto);
    } else {
      const [ma] = await wBazie(c, (q) => q('select 1 from redacta.role_iskt where user_id = $1 limit 1', [konto.id]));
      if (ma) throw new BladApi(409, 'osoba_istnieje');
    }
    await ustawRole(c, konto.id, nazwisko, noweRole);
    zapiszLog(c, 'admin.zmiana', 'konto', konto.id);
    return c.json({ zaproszenie: zaproszone ? 'wyslane' : null } satisfies WynikZaproszenia, 201);
  });

  /** Pusta lista ról odbiera dostęp do panelu. */
  trasy.put('/konta/:id', async (c) => {
    const id = idZeSciezki(c);
    const p = await pola(c);
    const nazwisko = imieNazwisko(p);
    const noweRole = role(p);
    const konto = noweRole.length ? await z.authAdmin.konto(id) : undefined;
    // Zaproszone ma już losowe hasło, a kolejna zmiana unieważniłaby link.
    if (konto && !konto.email_confirmed_at && !zaproszoneDoIskt(konto)) await odbierzHaslo(id);
    await ustawRole(c, id, nazwisko, noweRole);
    zapiszLog(c, 'admin.zmiana', 'role', id);
    return c.json({ id });
  });

  // Listy kontrolne: administrator zna tylko nazwy, a treść prowadzą trasy /api/redakcja ---------------

  trasy.get('/listy', async (c) => {
    // Przegląd ogólny nie jest częścią licencji (W-19/R1).
    const listy = await wBazie(c, (q) =>
      q<NazwaListy>("select id, nazwa from redacta.listy where rodzaj = 'szczegolowa' order by lower(nazwa), id"),
    );
    return c.json(listy);
  });

  trasy.get('/ustawienia', async (c) => {
    const [u] = await wBazie(c, (q) => q<UstawieniaPublikacji>('select wlasne_szkice from redacta.ustawienia'));
    return c.json(u!);
  });

  trasy.put('/ustawienia', async (c) => {
    const { wlasne_szkice } = await pola(c);
    if (typeof wlasne_szkice !== 'boolean') throw new BladApi(422, 'niepoprawne_dane');
    await wBazie(c, (q) => q('select redacta.ustaw_wlasne_szkice($1)', [wlasne_szkice]));
    zapiszLog(c, 'admin.zmiana', 'ustawienia');
    return c.json({ wlasne_szkice } satisfies UstawieniaPublikacji);
  });

  // Dziennik -------------------------------------------------------------------------------------------

  trasy.get('/dziennik', async (c) => {
    const organizacja = c.req.query('organizacja');
    const przed = c.req.query('przed');
    if (przed !== undefined && !/^\d{1,18}$/.test(przed)) throw new BladApi(422, 'niepoprawne_dane');
    const parametry = [organizacja ? uuid(organizacja) : null, przed ?? null, WPISOW_NA_STRONIE + 1];
    const wiersze = await wBazie(c, (q) =>
      q<WpisDziennika & { jednostka_przed: string | null; jednostka_po: string | null }>(
        `select d.id::text as id, d.kiedy, a.imie_nazwisko as kto, d.zdarzenie, o.nazwa as organizacja,
           coalesce(
             s.imie_nazwisko, j.nazwa, k.imie_nazwisko,
             -- Administrator nie czyta treści list, więc ich nazwa pochodzi z samego wpisu.
             case when d.organizacja_id is null then
               coalesce((d.po ->> 'lista') || ', wersja ' || (d.po ->> 'numer'), d.po ->> 'oznaczenie', d.po ->> 'nazwa')
             end
           ) as obiekt, d.przed, d.po,
           jp.nazwa as jednostka_przed, jn.nazwa as jednostka_po
         from redacta.dziennik d
         left join redacta.konta a on a.user_id = d.kto
         left join redacta.organizacje o on o.id = d.organizacja_id
         left join redacta.osoby s on s.id = d.obiekt_id
         left join redacta.jednostki j on j.id = d.obiekt_id
         left join redacta.konta k on k.user_id = d.obiekt_id
         left join redacta.jednostki jp on jp.id = (d.przed ->> 'jednostka_id')::uuid
         left join redacta.jednostki jn on jn.id = (d.po ->> 'jednostka_id')::uuid
         where ($1::uuid is null or d.organizacja_id = $1::uuid) and ($2::text is null or d.id < $2::text::bigint)
         order by d.id desc limit $3::int`,
        parametry,
      ),
    );
    /** Czytelna nazwa zamiast identyfikatora jednostki. */
    const zNazwa = (w: Record<string, unknown> | null, nazwa: string | null) => {
      if (!w || !('jednostka_id' in w)) return w;
      const { jednostka_id, ...reszta } = w;
      return { ...reszta, jednostka: nazwa ?? jednostka_id };
    };
    const wpisy = wiersze.slice(0, WPISOW_NA_STRONIE).map(({ jednostka_przed, jednostka_po, ...w }) => ({
      ...w,
      przed: zNazwa(w.przed, jednostka_przed),
      po: zNazwa(w.po, jednostka_po),
    }));
    const dalej = wiersze.length > WPISOW_NA_STRONIE ? wpisy.at(-1)!.id : null;
    return c.json({ wpisy, dalej } satisfies StronaDziennika);
  });

  return trasy;
}
