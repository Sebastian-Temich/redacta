-- Klienci, konta, licencje i dziennik (W-02–W-05, W-14, ADR-002, ADR-003).
-- Schemat nie jest wystawiony przez REST. Każda tabela ma RLS, a zapis idzie wyłącznie przez funkcje.

create extension if not exists pgcrypto with schema extensions;

create schema redacta;
revoke all on schema redacta from public;
grant usage on schema redacta to authenticated, service_role;

-- Sprawdzenia pól -------------------------------------------------------------------------------

create function redacta.nip_poprawny(p_nip text) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when p_nip is null or p_nip !~ '^[0-9]{10}$' or p_nip = '0000000000' then false
    else (
      select sum(waga * substr(p_nip, nr::int, 1)::int) % 11
      from unnest(array[6, 5, 7, 2, 3, 4, 5, 6, 7]) with ordinality as w (waga, nr)
    ) = substr(p_nip, 10, 1)::int
  end;
$$;

-- Dla NULL zwraca NULL, więc ograniczenie nie dotyczy pustej kolumny.
create function redacta.email_poprawny(p_email text) returns boolean
language sql immutable set search_path = '' as $$
  select p_email = lower(p_email) and char_length(p_email) <= 254 and p_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$';
$$;

-- Identyfikatory list; same listy dojdą w osobnych tabelach.
create function redacta.listy_poprawne(p_listy text[]) returns boolean
language sql immutable set search_path = '' as $$
  select p_listy is not null
    and not exists (select 1 from unnest(p_listy) as l (id) where l.id is null or l.id !~ '^[a-z][a-z0-9_]{1,59}$')
    and cardinality(p_listy) = (select count(distinct l.id) from unnest(p_listy) as l (id));
$$;

-- Tabele ----------------------------------------------------------------------------------------

create table redacta.organizacje (
  id uuid primary key default gen_random_uuid(),
  nazwa text not null check (nazwa = btrim(nazwa) and char_length(nazwa) between 2 and 200),
  nip text not null constraint organizacje_nip_unikalny unique check (redacta.nip_poprawny(nip)),
  typ text not null check (typ in ('samorzad', 'firma')),
  kontakt_nazwa text check (char_length(kontakt_nazwa) between 2 and 120),
  kontakt_email text check (redacta.email_poprawny(kontakt_email)),
  informatyk_nazwa text check (char_length(informatyk_nazwa) between 2 and 120),
  informatyk_email text check (redacta.email_poprawny(informatyk_email)),
  wersja integer not null default 1,
  utworzono timestamptz not null default now()
);

create table redacta.jednostki (
  id uuid primary key default gen_random_uuid(),
  organizacja_id uuid not null references redacta.organizacje (id),
  nazwa text not null check (nazwa = btrim(nazwa) and char_length(nazwa) between 2 and 200),
  stanowiska integer not null default 3 check (stanowiska between 1 and 10000),
  utworzono timestamptz not null default now(),
  unique (id, organizacja_id)
);
create unique index jednostki_nazwa_unikalna on redacta.jednostki (organizacja_id, lower(nazwa));

-- Stan licencji wylicza redacta.licz_stan z rodzaju, dat i blokady. Tu nie ma kolumny ze stanem.
create table redacta.licencje (
  organizacja_id uuid primary key references redacta.organizacje (id),
  rodzaj text not null default 'szkic' check (rodzaj in ('szkic', 'pokazowa', 'aktywna')),
  wazna_od date,
  wazna_do date,
  umowa_data date,
  -- Pierwsze włączenie dostępu pokazowego. Nie zeruje się, więc kolejny zapis nie wydłuża 30 dni.
  pokaz_od date,
  listy text[] not null default '{}' check (redacta.listy_poprawne(listy)),
  wersja integer not null default 1,
  constraint licencje_daty check (wazna_do > wazna_od),
  constraint licencje_aktywna_ma_umowe check (rodzaj <> 'aktywna' or umowa_data is not null),
  constraint licencje_dostep_ma_daty_i_listy check (
    rodzaj = 'szkic' or (wazna_od is not null and wazna_do is not null and cardinality(listy) > 0)
  ),
  constraint licencje_pokaz_do_30_dni check (
    rodzaj <> 'pokazowa' or (pokaz_od is not null and umowa_data is null and wazna_do <= pokaz_od + 30)
  )
);

-- Osobna tabela, bo powód widzi tylko ISKT (W-05 R7), a licencję także osoby organizacji.
create table redacta.blokady (
  organizacja_id uuid primary key references redacta.organizacje (id),
  powod text not null check (powod = btrim(powod) and char_length(powod) between 3 and 500),
  od timestamptz not null default now()
);

create table redacta.osoby (
  id uuid primary key default gen_random_uuid(),
  organizacja_id uuid not null references redacta.organizacje (id),
  jednostka_id uuid not null,
  user_id uuid constraint osoby_konto_unikalne unique references auth.users (id) on delete set null,
  imie_nazwisko text check (imie_nazwisko = btrim(imie_nazwisko) and char_length(imie_nazwisko) between 2 and 120),
  email text constraint osoby_email_unikalny unique check (redacta.email_poprawny(email)),
  rola text not null check (rola in ('uzytkownik', 'iod')),
  stan text not null check (stan in ('zaproszona', 'aktywna', 'cofnieta', 'usunieta')),
  cofnieto timestamptz,
  utworzono timestamptz not null default now(),
  foreign key (jednostka_id, organizacja_id) references redacta.jednostki (id, organizacja_id),
  -- Po usunięciu konta zostaje wiersz do statystyk, bez danych osoby (W-02 R6).
  constraint osoby_usunieta_bez_danych check (
    case when stan = 'usunieta' then num_nonnulls(imie_nazwisko, email, user_id) = 0
    else num_nulls(imie_nazwisko, email) = 0 end
  )
);
create index osoby_jednostka_idx on redacta.osoby (jednostka_id, organizacja_id);
create index osoby_organizacja_idx on redacta.osoby (organizacja_id);

create table redacta.zaproszenia (
  id uuid primary key default gen_random_uuid(),
  osoba_id uuid not null references redacta.osoby (id) on delete cascade,
  token_skrot text not null unique check (token_skrot ~ '^[0-9a-f]{64}$'),
  wazne_do timestamptz not null default now() + interval '7 days',
  wysylka text not null default 'czeka' check (wysylka in ('czeka', 'wyslane', 'blad')),
  utworzono timestamptz not null default now()
);
create index zaproszenia_osoba_idx on redacta.zaproszenia (osoba_id);

create table redacta.konta (
  user_id uuid primary key references auth.users (id) on delete cascade,
  imie_nazwisko text not null
    check (imie_nazwisko = btrim(imie_nazwisko) and char_length(imie_nazwisko) between 2 and 120),
  utworzono timestamptz not null default now()
);

create table redacta.akceptacje_regulaminu (
  user_id uuid not null references auth.users (id) on delete cascade,
  wersja text not null check (char_length(wersja) between 1 and 50),
  zaakceptowano timestamptz not null default now(),
  primary key (user_id, wersja)
);

create table redacta.role_iskt (
  user_id uuid not null references auth.users (id) on delete cascade,
  rola text not null check (rola in ('administrator', 'ekspert', 'zatwierdzajacy')),
  nadano timestamptz not null default now(),
  primary key (user_id, rola)
);

create table redacta.urzadzenia (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  znacznik_skrot text not null check (znacznik_skrot ~ '^[0-9a-f]{64}$'),
  utworzono timestamptz not null default now(),
  ostatnio timestamptz not null default now(),
  potwierdzono timestamptz,
  kod_skrot text,
  kod_wazny_do timestamptz,
  unique (user_id, znacznik_skrot)
);

-- Licznik dla skrótu adresu, więc działa tak samo dla adresu bez konta (W-02 R5).
create table redacta.proby_logowania (
  adres_skrot text not null check (adres_skrot ~ '^[0-9a-f]{64}$'),
  rodzaj text not null check (rodzaj in ('haslo', 'kod')),
  bledne integer not null,
  ostatnia timestamptz not null default now(),
  wstrzymane_do timestamptz,
  primary key (adres_skrot, rodzaj)
);
create index proby_logowania_ostatnia_idx on redacta.proby_logowania (ostatnia);

create table redacta.dziennik (
  id bigint generated always as identity primary key,
  kiedy timestamptz not null default now(),
  kto uuid references auth.users (id) on delete set null,
  zdarzenie text not null,
  organizacja_id uuid references redacta.organizacje (id),
  obiekt_id uuid,
  przed jsonb,
  po jsonb
);
create index dziennik_organizacja_idx on redacta.dziennik (organizacja_id, kiedy desc);
create index dziennik_kiedy_idx on redacta.dziennik (kiedy desc);
create index dziennik_kto_idx on redacta.dziennik (kto);

-- Tożsamość -------------------------------------------------------------------------------------

-- Sesja musi istnieć w bazie, więc wylogowanie i zmiana hasła działają mimo ważnego tokenu (ADR-002).
create function redacta.sesja_aktywna(p_drugi_skladnik boolean default false) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s
    where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and s.user_id = (select auth.uid())
      and s.created_at > now() - interval '30 days'
      and (s.not_after is null or s.not_after > now())
      and (not p_drugi_skladnik or (s.aal::text = 'aal2' and auth.jwt() ->> 'aal' = 'aal2'))
  );
$$;

create function redacta.ma_role_iskt(p_rola text) returns boolean
language sql stable security definer set search_path = '' as $$
  select redacta.sesja_aktywna(true) and exists (
    select 1 from redacta.role_iskt r where r.user_id = (select auth.uid()) and r.rola = p_rola
  );
$$;

create function redacta.moja_organizacja() returns uuid
language sql stable security definer set search_path = '' as $$
  select o.organizacja_id from redacta.osoby o where o.user_id = (select auth.uid()) and o.stan = 'aktywna';
$$;

create function redacta.moja_jednostka() returns uuid
language sql stable security definer set search_path = '' as $$
  select o.jednostka_id from redacta.osoby o where o.user_id = (select auth.uid()) and o.stan = 'aktywna';
$$;

-- RLS: domyślna odmowa, odczyt własnych danych albo administrator ISKT z drugim składnikiem --------

alter table redacta.organizacje enable row level security;
alter table redacta.jednostki enable row level security;
alter table redacta.licencje enable row level security;
alter table redacta.blokady enable row level security;
alter table redacta.osoby enable row level security;
alter table redacta.zaproszenia enable row level security;
alter table redacta.konta enable row level security;
alter table redacta.akceptacje_regulaminu enable row level security;
alter table redacta.role_iskt enable row level security;
alter table redacta.urzadzenia enable row level security;
alter table redacta.proby_logowania enable row level security;
alter table redacta.dziennik enable row level security;

grant select on
  redacta.organizacje, redacta.jednostki, redacta.licencje, redacta.blokady, redacta.osoby, redacta.konta,
  redacta.akceptacje_regulaminu, redacta.role_iskt, redacta.dziennik
to authenticated;
-- Bez skrótów tokenu zaproszenia i kodu urządzenia.
grant select (id, osoba_id, wazne_do, wysylka, utworzono) on redacta.zaproszenia to authenticated;
grant select (id, user_id, utworzono, ostatnio, potwierdzono) on redacta.urzadzenia to authenticated;

create policy organizacje_odczyt on redacta.organizacje for select to authenticated
  using (id = (select redacta.moja_organizacja()) or (select redacta.ma_role_iskt('administrator')));
create policy jednostki_odczyt on redacta.jednostki for select to authenticated
  using (id = (select redacta.moja_jednostka()) or (select redacta.ma_role_iskt('administrator')));
create policy licencje_odczyt on redacta.licencje for select to authenticated
  using (organizacja_id = (select redacta.moja_organizacja()) or (select redacta.ma_role_iskt('administrator')));
create policy blokady_odczyt on redacta.blokady for select to authenticated
  using ((select redacta.ma_role_iskt('administrator')));
create policy osoby_odczyt on redacta.osoby for select to authenticated
  using (user_id = (select auth.uid()) or (select redacta.ma_role_iskt('administrator')));
create policy zaproszenia_odczyt on redacta.zaproszenia for select to authenticated
  using ((select redacta.ma_role_iskt('administrator')));
create policy konta_odczyt on redacta.konta for select to authenticated
  using (user_id = (select auth.uid()) or (select redacta.ma_role_iskt('administrator')));
create policy akceptacje_odczyt on redacta.akceptacje_regulaminu for select to authenticated
  using (user_id = (select auth.uid()));
create policy role_iskt_odczyt on redacta.role_iskt for select to authenticated
  using (user_id = (select auth.uid()) or (select redacta.ma_role_iskt('administrator')));
create policy urzadzenia_odczyt on redacta.urzadzenia for select to authenticated
  using (user_id = (select auth.uid()));
create policy dziennik_odczyt on redacta.dziennik for select to authenticated
  using ((select redacta.ma_role_iskt('administrator')));

-- Stan licencji ---------------------------------------------------------------------------------

-- Jedyne miejsce, które liczy stan (ADR-003). Dzień zmienia się o północy w Warszawie, także przy zmianie czasu.
create function redacta.licz_stan(
  p_rodzaj text, p_od date, p_do date, p_zablokowana boolean, p_teraz timestamptz default now()
) returns text
language sql stable set search_path = '' as $$
  select case
    when p_zablokowana then 'zablokowana'
    when p_rodzaj = 'szkic' or d.dzis < p_od then 'szkic'
    when d.dzis <= p_do then case p_rodzaj when 'pokazowa' then 'probna' else 'aktywna' end
    when p_rodzaj = 'aktywna' and d.dzis <= p_do + 14 then 'zalegla_platnosc'
    else 'wygasla'
  end
  from (select (p_teraz at time zone 'Europe/Warsaw')::date as dzis) d;
$$;

-- Stan dowolnej organizacji, tylko dla administratora ISKT; dla innych NULL.
create function redacta.stan_licencji(p_organizacja uuid) returns text
language sql stable security definer set search_path = '' as $$
  select redacta.licz_stan(l.rodzaj, l.wazna_od, l.wazna_do, b.organizacja_id is not null)
  from redacta.licencje l
  left join redacta.blokady b on b.organizacja_id = l.organizacja_id
  where l.organizacja_id = p_organizacja and redacta.ma_role_iskt('administrator');
$$;

-- Konto w Supabase Auth ---------------------------------------------------------------------------

-- Potwierdzony adres z listy osób daje dostęp od razu (W-02 R3). Cofnięta osoba zostaje cofnięta.
create function redacta.powiaz_osobe() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update redacta.osoby
  set user_id = new.id, stan = case stan when 'zaproszona' then 'aktywna' else stan end
  where email = lower(new.email) and user_id is null;
  return null;
end;
$$;

create trigger redacta_powiaz_osobe
after insert or update of email_confirmed_at on auth.users
for each row when (new.email_confirmed_at is not null)
execute function redacta.powiaz_osobe();

-- Zmiana hasła wylogowuje ze wszystkich komputerów, niezależnie od drogi zmiany (W-02 R4).
create function redacta.zakoncz_sesje() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.sessions where user_id = new.id;
  return null;
end;
$$;

create trigger redacta_zakoncz_sesje
after update of encrypted_password on auth.users
for each row when (old.encrypted_password is distinct from new.encrypted_password)
execute function redacta.zakoncz_sesje();

-- Uprawnienia do funkcji ----------------------------------------------------------------------------

revoke execute on all functions in schema redacta from public;
grant execute on function
  redacta.sesja_aktywna(boolean), redacta.ma_role_iskt(text), redacta.moja_organizacja(),
  redacta.moja_jednostka(), redacta.stan_licencji(uuid)
to authenticated;
