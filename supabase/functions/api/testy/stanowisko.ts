/**
 * Stanowisko testów API: prawdziwe migracje w Postgresie działającym w procesie (PGlite) i Supabase Auth
 * udawane na poziomie HTTP. Dzięki temu testy API sprawdzają RLS i funkcje SQL bez Dockera, także w CI.
 */
import { createHash, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { NAGLOWEK_URZADZENIA, SCIEZKI_SESJI, type RolaIskt } from '../../../../packages/kontrakt/src/index.ts';
import { utworzApi } from '../app.ts';
import { utworzAuthAdmin } from '../auth-admin.ts';
import { utworzAuth } from '../auth.ts';
import { utworzBaze, type Zapytanie } from '../baza.ts';
import type { Poczta, Wiadomosc } from '../poczta.ts';
import type { Zaleznosci } from '../srodowisko.ts';

/** Limit czasu beforeAll: start Postgresa trwa kilka sekund, a na obciążonej maszynie ponad domyślne 10. */
export const CZAS_STARTU = 60_000;

export const HASLO ='przykladowe-haslo-1';
const KLUCZ_SYSTEMOWY = 'klucz-systemowy-testowy';
export const KOD_TOTP = '654321';
export const KOD_REJESTRACJI = '246802';

// Tylko to, z czego korzystają migracje; kształt jak w Supabase Auth.
const SCHEMAT_AUTH = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema extensions; grant usage on schema extensions to authenticated, service_role;
  create schema auth; grant usage on schema auth to authenticated, service_role;
  create type auth.aal_level as enum ('aal1', 'aal2', 'aal3');
  create table auth.users (
    id uuid primary key default gen_random_uuid(), email text, encrypted_password text,
    email_confirmed_at timestamptz, confirmation_token text, confirmation_sent_at timestamptz, is_sso_user boolean not null default false,
    raw_app_meta_data jsonb not null default '{}', raw_user_meta_data jsonb not null default '{}',
    invited_at timestamptz, created_at timestamptz default now()
  );
  create unique index users_email_partial_key on auth.users (email) where is_sso_user = false;
  create table auth.sessions (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
    created_at timestamptz default now(), not_after timestamptz, aal auth.aal_level default 'aal1'
  );
  create table auth.audit_log_entries (id uuid primary key default gen_random_uuid(), payload json);
  create function auth.jwt() returns jsonb language sql stable as
    $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as
    $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
`;

const SUPABASE = fileURLToPath(new URL('../../../', import.meta.url));

interface TrescAdmina {
  email?: string;
  password?: string;
  email_confirm?: boolean;
  app_metadata?: object;
  user_metadata?: object;
}

interface Skladnik {
  id: string;
  factor_type: string;
  status: string;
}

export async function utworzStanowisko() {
  const pg = await PGlite.create({ extensions: { pgcrypto } });
  await pg.exec(SCHEMAT_AUTH);
  for (const plik of readdirSync(`${SUPABASE}migrations`).sort()) {
    await pg.exec(readFileSync(`${SUPABASE}migrations/${plik}`, 'utf8'));
  }
  await pg.exec(readFileSync(`${SUPABASE}seed.sql`, 'utf8'));

  const sql = async <W = Record<string, unknown>>(tresc: string, parametry: unknown[] = []) =>
    (await pg.query<W>(tresc, parametry)).rows;
  const baza = utworzBaze((praca) =>
    pg.transaction((tx) =>
      praca((async (tresc: string, parametry: unknown[] = []) =>
        (await tx.query(tresc, parametry)).rows) as Zapytanie),
    ),
  );

  // Supabase Auth -------------------------------------------------------------------------------------
  const odnowienia = new Map<string, string>();
  const skladniki = new Map<string, Skladnik[]>();
  /** `limit`: Auth odpowiada 429. */
  const awaria = { wlaczona: false, limit: false, poczta: false };
  /** Wiadomości wysłane przez Auth (te z API są w `skrzynka`) i tokeny z linków do zmiany hasła. */
  const pocztaAuth: { rodzaj: 'kod' | 'link' | 'zaproszenie'; email: string; token?: string }[] = [];
  const linki = new Map<string, string>();
  /** Tokeny po terminie (jwt_expiry): Auth odrzuca je na każdej trasie, także przy wylogowaniu. */
  const wygasle = new Set<string>();
  let wywolania = 0;

  const token = (sub: string, sesja: string, aal: string) => {
    const czesc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    return `${czesc({ alg: 'HS256' })}.${czesc({ sub, session_id: sesja, aal, role: 'authenticated', jti: randomUUID() })}.podpis`;
  };
  const tokeny = (sub: string, sesja: string, aal: string) => {
    const refresh_token = randomUUID();
    odnowienia.set(refresh_token, sesja);
    return Response.json({ access_token: token(sub, sesja, aal), refresh_token, expires_in: 3600, token_type: 'bearer' });
  };
  const nowaSesja = async (sub: string) => {
    const [s] = await sql<{ id: string }>('insert into auth.sessions (user_id) values ($1) returning id', [sub]);
    return tokeny(sub, s!.id, 'aal1');
  };
  const odmowa = (status: number, error_code: string) => Response.json({ code: status, error_code }, { status });
  /** Auth wysyła na jeden adres najwyżej jedną wiadomość na sekundę. */
  const wyslijKod = async (email: string) => {
    const [u] = await sql(
      `update auth.users set confirmation_sent_at = now(), confirmation_token = $2 where email = $1
       and (confirmation_sent_at is null or confirmation_sent_at <= now() - interval '1 second') returning id`,
      [email, KOD_REJESTRACJI],
    );
    if (u) pocztaAuth.push({ rodzaj: 'kod', email });
    return u !== undefined;
  };

  const KONTO = `id, email, email_confirmed_at, invited_at, raw_app_meta_data as app_metadata,
    raw_user_meta_data as user_metadata`;
  /** Zaproszenia i trasy /admin/users. */
  const zKluczemSystemowym = async (trasa: string, url: URL, tresc: TrescAdmina): Promise<Response> => {
    const id = url.pathname.split('/')[5];
    if (trasa === 'POST /invite') {
      const [jest] = await sql<{ email_confirmed_at: Date | null }>('select * from auth.users where email = $1', [tresc.email]);
      if (jest?.email_confirmed_at) return odmowa(422, 'email_exists');
      if (!jest) await sql('insert into auth.users (email) values ($1)', [tresc.email]);
      const token = `zaproszenie-${randomUUID()}`;
      const [u] = await sql(
        `update auth.users set invited_at = now(), confirmation_sent_at = now(), confirmation_token = $2
         where email = $1 returning ${KONTO}`,
        [tresc.email, token],
      );
      pocztaAuth.push({ rodzaj: 'zaproszenie', email: tresc.email!, token });
      return Response.json(u);
    }
    if (tresc.password !== undefined && (tresc.password.length < 12 || Buffer.byteLength(tresc.password) > 72)) {
      return odmowa(422, 'weak_password');
    }
    if (trasa === 'POST /admin/users') {
      const [u] = await sql(
        `insert into auth.users (email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
         values ($1, $2, case when $3 then now() end, $4::jsonb, $5::jsonb) on conflict do nothing returning ${KONTO}`,
        [
          tresc.email, tresc.password, tresc.email_confirm ?? false,
          JSON.stringify(tresc.app_metadata ?? {}), JSON.stringify(tresc.user_metadata ?? {}),
        ],
      );
      return u ? Response.json(u) : odmowa(422, 'email_exists');
    }
    if (trasa === 'GET /admin/users') {
      const users = await sql(
        `select ${KONTO} from auth.users where email like '%' || $1 || '%' order by created_at desc limit $2`,
        [url.searchParams.get('filter'), Number(url.searchParams.get('per_page') ?? 50)],
      );
      return Response.json({ users, aud: 'authenticated' });
    }
    if (trasa.startsWith('DELETE ')) {
      await sql('delete from auth.users where id = $1', [id]);
      return Response.json({});
    }
    if (trasa.startsWith('PUT ')) {
      // Zmiana hasła i podanie adresu unieważniają kody i linki (supabase/auth: UpdatePassword, ClearAllPendingTokens).
      const uniewaznia = tresc.password !== undefined || tresc.email !== undefined;
      if (uniewaznia) for (const [token, konto] of linki) if (konto === id) linki.delete(token);
      await sql(
        `update auth.users set encrypted_password = coalesce($2, encrypted_password),
           raw_app_meta_data = jsonb_strip_nulls(raw_app_meta_data || $3::jsonb),
           raw_user_meta_data = jsonb_strip_nulls(raw_user_meta_data || $4::jsonb),
           confirmation_token = case when $5 then null else confirmation_token end,
           confirmation_sent_at = case when $5 then null else confirmation_sent_at end
         where id = $1`,
        [
          id, tresc.password ?? null, JSON.stringify(tresc.app_metadata ?? {}), JSON.stringify(tresc.user_metadata ?? {}),
          uniewaznia,
        ],
      );
    }
    const [u] = await sql(`select ${KONTO} from auth.users where id = $1`, [id]);
    return u ? Response.json(u) : odmowa(404, 'user_not_found');
  };

  const udawanyAuth = async (adres: string, opcje: RequestInit): Promise<Response> => {
    wywolania += 1;
    if (awaria.wlaczona) return new Response('awaria', { status: 502 });
    if (awaria.limit) return odmowa(429, 'over_request_rate_limit');
    const url = new URL(adres);
    const trasa = `${opcje.method} ${url.pathname.replace('/auth/v1', '')}`;
    const tresc = opcje.body ? (JSON.parse(opcje.body as string) as Record<string, string>) : {};

    if (trasa === 'POST /token' && url.searchParams.get('grant_type') === 'password') {
      const [u] = await sql<{ id: string; encrypted_password: string; email_confirmed_at: Date | null }>(
        'select * from auth.users where email = $1',
        [tresc.email],
      );
      if (!u || u.encrypted_password !== tresc.password) return odmowa(400, 'invalid_credentials');
      if (!u.email_confirmed_at) return odmowa(400, 'email_not_confirmed');
      return nowaSesja(u.id);
    }
    if (trasa === 'POST /token') {
      const sesja = odnowienia.get(tresc.refresh_token ?? '');
      const [s] = await sql<{ user_id: string; aal: string }>('select * from auth.sessions where id = $1', [sesja]);
      if (!sesja || !s) return odmowa(400, 'refresh_token_not_found');
      odnowienia.delete(tresc.refresh_token!);
      return tokeny(s.user_id, sesja, s.aal);
    }
    if (trasa === 'POST /resend' || trasa === 'POST /recover') {
      const [u] = await sql<{ id: string; email_confirmed_at: Date | null }>(
        'select id, email_confirmed_at from auth.users where email = $1',
        [tresc.email],
      );
      if (u && trasa === 'POST /recover') {
        const token = `link-${randomUUID()}`;
        linki.set(token, u.id);
        pocztaAuth.push({ rodzaj: 'link', email: tresc.email!, token });
      } else if (u && !u.email_confirmed_at && !(await wyslijKod(tresc.email!))) {
        return odmowa(429, 'over_email_send_rate_limit');
      }
      return Response.json({});
    }
    if (trasa === 'POST /verify' && tresc.type === 'invite') {
      const [u] = await sql<{ id: string }>(
        `update auth.users set email_confirmed_at = now(), confirmation_token = null
         where confirmation_token = $1 and invited_at is not null returning id`,
        [tresc.token_hash],
      );
      return u ? nowaSesja(u.id) : odmowa(403, 'otp_expired');
    }
    if (trasa === 'POST /verify' && tresc.token_hash) {
      const id = linki.get(tresc.token_hash);
      if (!id || tresc.type !== 'recovery') return odmowa(403, 'otp_expired');
      linki.delete(tresc.token_hash);
      await sql('update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = $1', [id]);
      return nowaSesja(id);
    }
    if (trasa === 'POST /verify') {
      const [u] = await sql<{ id: string }>(
        `update auth.users set email_confirmed_at = now(), confirmation_token = null
         where email = $1 and confirmation_token = $2 and confirmation_sent_at is not null returning id`,
        [tresc.email, tresc.token],
      );
      return u ? nowaSesja(u.id) : odmowa(403, 'otp_expired');
    }

    // Pozostałe trasy wymagają tokenu. Sesji tu nie sprawdzamy, żeby testy pokazały kontrolę po stronie API.
    const okaziciel = (new Headers(opcje.headers).get('authorization') ?? '').replace('Bearer ', '');
    if (trasa === 'POST /invite' || url.pathname.startsWith('/auth/v1/admin/')) {
      if (okaziciel !== KLUCZ_SYSTEMOWY) return odmowa(401, 'no_authorization');
      return zKluczemSystemowym(trasa, url, opcje.body ? (JSON.parse(opcje.body as string) as TrescAdmina) : {});
    }
    const [, srodek, podpis] = okaziciel.split('.');
    if (podpis !== 'podpis' || wygasle.has(okaziciel)) return odmowa(403, 'bad_jwt');
    const pola = JSON.parse(Buffer.from(srodek!, 'base64url').toString()) as { sub: string; session_id: string };
    const moje = skladniki.get(pola.sub) ?? [];

    if (trasa === 'GET /user') {
      const [u] = await sql<{ id: string; email: string }>(
        'select id, email, email_confirmed_at, raw_app_meta_data as app_metadata from auth.users where id = $1',
        [pola.sub],
      );
      return u ? Response.json({ ...u, ...(moje.length ? { factors: moje } : {}) }) : odmowa(403, 'user_not_found');
    }
    if (trasa === 'POST /logout') {
      const usuniete = await sql('delete from auth.sessions where id = $1 returning id', [pola.session_id]);
      return usuniete.length ? new Response(null, { status: 204 }) : odmowa(403, 'session_not_found');
    }
    if (trasa === 'POST /factors') {
      if (moje.length) return odmowa(422, 'mfa_factor_name_conflict');
      const nowy = { id: randomUUID(), factor_type: 'totp', status: 'unverified' };
      skladniki.set(pola.sub, [nowy]);
      return Response.json({ id: nowy.id, totp: { qr_code: '<svg></svg>', secret: 'SEKRET', uri: 'otpauth://totp/x' } });
    }
    const id = url.pathname.split('/')[4];
    const skladnik = moje.find((s) => s.id === id);
    if (!skladnik) return odmowa(404, 'mfa_factor_not_found');
    if (opcje.method === 'DELETE') {
      skladniki.set(pola.sub, moje.filter((s) => s !== skladnik));
      return Response.json({ id });
    }
    if (trasa.endsWith('/challenge')) return Response.json({ id: randomUUID() });
    if (tresc.code !== KOD_TOTP) return odmowa(422, 'mfa_verification_failed');
    skladnik.status = 'verified';
    await sql("update auth.sessions set aal = 'aal2' where id = $1", [pola.session_id]);
    return tokeny(pola.sub, pola.session_id, 'aal2');
  };

  const auth = utworzAuth('http://auth.test', 'klucz-testowy', ((adres: string, opcje: RequestInit) =>
    udawanyAuth(adres, opcje)) as typeof fetch);
  const authAdmin = utworzAuthAdmin('http://auth.test', KLUCZ_SYSTEMOWY, ((adres: string, opcje: RequestInit) =>
    udawanyAuth(adres, opcje)) as typeof fetch);
  const skrzynka: Wiadomosc[] = [];
  const poczta: Poczta = {
    async wyslij(wiadomosc) {
      if (awaria.poczta) throw new Error(`odrzucono ${wiadomosc.do}`);
      skrzynka.push(wiadomosc);
    },
  };
  const adresAplikacji = 'https://redacta.test';
  const tlo: Promise<void>[] = [];
  const zaleznosci: Zaleznosci = {
    auth, baza, authAdmin, poczta, adresAplikacji, wTle: (praca) => void tlo.push(praca), czasRejestracji: 0,
  };
  const api = utworzApi(zaleznosci);

  // Pomocnicze -----------------------------------------------------------------------------------------
  const wyslij = (
    metoda: string,
    sciezka: string,
    { tresc, token: t, urzadzenie, naglowki }: {
      tresc?: unknown; token?: string; urzadzenie?: string; naglowki?: Record<string, string>;
    } = {},
  ) =>
    api.request(sciezka, {
      method: metoda,
      headers: {
        ...naglowki,
        ...(tresc === undefined ? {} : { 'content-type': 'application/json' }),
        ...(t ? { authorization: `Bearer ${t}` } : {}),
        ...(urzadzenie ? { [NAGLOWEK_URZADZENIA]: urzadzenie } : {}),
      },
      ...(tresc === undefined ? {} : { body: JSON.stringify(tresc) }),
    });

  let numer = 0;
  /** Konto z potwierdzonym adresem, domyślnie na liście osób Gminy Przykładowej (licencja aktywna). */
  const konto = async (opcje: { jednostka?: string | null; potwierdzone?: boolean } = {}) => {
    numer += 1;
    const email = `osoba-${numer}@gmina.example`;
    const jednostka = opcje.jednostka === undefined ? JEDNOSTKA_A : opcje.jednostka;
    if (jednostka) {
      await sql('update redacta.jednostki set stanowiska = 1000 where id = $1', [jednostka]);
      await sql(
        `insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan)
         select organizacja_id, id, 'Osoba Przykładowa', $2, 'uzytkownik', 'zaproszona'
         from redacta.jednostki where id = $1`,
        [jednostka, email],
      );
    }
    const [u] = await sql<{ id: string }>(
      `insert into auth.users (email, encrypted_password, email_confirmed_at, confirmation_sent_at, confirmation_token)
       values ($1, $2, case when $3 then now() end, now(), case when not $3 then $4 end) returning id`,
      [email, HASLO, opcje.potwierdzone ?? true, KOD_REJESTRACJI],
    );
    return { id: u!.id, email };
  };

  /** Konto zalogowane na potwierdzonym urządzeniu. */
  const zalogowany = async (opcje?: Parameters<typeof konto>[0]) => {
    const k = await konto(opcje);
    const urzadzenie = randomUUID();
    await sql('insert into redacta.urzadzenia (user_id, znacznik_skrot, potwierdzono) values ($1, $2, now())', [
      k.id,
      createHash('sha256').update(urzadzenie).digest('hex'),
    ]);
    const o = await wyslij('POST', '/api/sesja/zaloguj', { tresc: { email: k.email, haslo: HASLO }, urzadzenie });
    const dane = (await o.json()) as { token: string; token_odnowienia: string };
    return { ...k, urzadzenie, token: dane.token, tokenOdnowienia: dane.token_odnowienia };
  };

  /** Konto ISKT; z `totp` sesja jest potwierdzona kodem. */
  const kontoIskt = async (role: RolaIskt[], totp = true) => {
    const k = await zalogowany({ jednostka: null });
    await sql("insert into redacta.konta (user_id, imie_nazwisko) values ($1, 'Adam Przykładny')", [k.id]);
    for (const rola of role) await sql('insert into redacta.role_iskt (user_id, rola) values ($1, $2)', [k.id, rola]);
    if (!totp) return k;
    const { id } = (await (await wyslij('POST', SCIEZKI_SESJI.totpRozpocznij, k)).json()) as { id: string };
    const o = await wyslij('POST', SCIEZKI_SESJI.totpPotwierdz, { ...k, tresc: { id, kod: KOD_TOTP } });
    return { ...k, token: ((await o.json()) as { token: string }).token };
  };

  return {
    ...zaleznosci,
    api, zaleznosci, skrzynka, pocztaAuth, sql, wyslij, konto, zalogowany, kontoIskt, awaria,
    /** Czeka na prace, które API zostawiło na po odpowiedzi. */
    poOdpowiedzi: async () => void (await Promise.all(tlo.splice(0))),
    wygas: (t: string) => void wygasle.add(t),
    wywolaniaAuth: () => wywolania,
    zamknij: () => pg.close(),
  };
}

export type Stanowisko = Awaited<ReturnType<typeof utworzStanowisko>>;

// Identyfikatory z supabase/seed.sql.
export const ORGANIZACJA_A = '00000000-0000-4000-8000-000000000001';
export const JEDNOSTKA_A = '00000000-0000-4000-8000-000000000011';
export const ORGANIZACJA_B = '00000000-0000-4000-8000-000000000002';
export const JEDNOSTKA_B = '00000000-0000-4000-8000-000000000021';
