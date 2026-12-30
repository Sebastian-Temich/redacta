-- Osoba indywidualna i licencja demo z limitem sprawdzeń (W-22, ADR-008).
-- Ograniczenia są tylko poszerzane, a nowe kolumny opcjonalne, więc poprzednia wersja aplikacji działa bez zmian.

-- Typ klienta i rodzaj licencji -------------------------------------------------------------------

alter table redacta.organizacje
  alter column nip drop not null,
  drop constraint organizacje_nip_check,
  drop constraint organizacje_typ_check,
  add constraint organizacje_nip_check check (nip is null or redacta.nip_poprawny(nip)),
  add constraint organizacje_typ_check check (typ in ('samorzad', 'firma', 'osoba')),
  add constraint organizacje_nip_wymagany check (typ = 'osoba' or nip is not null);

alter table redacta.licencje
  add column limit_sprawdzen integer,
  drop constraint licencje_rodzaj_check,
  drop constraint licencje_dostep_ma_daty_i_listy,
  add constraint licencje_rodzaj_check check (rodzaj in ('szkic', 'pokazowa', 'aktywna', 'demo')),
  add constraint licencje_dostep_ma_daty_i_listy check (
    rodzaj in ('szkic', 'demo') or (wazna_od is not null and wazna_do is not null and cardinality(listy) > 0)
  ),
  -- Demo nie ma dat, a jego listy liczy na bieżąco redacta.opublikowane_listy.
  add constraint licencje_demo_ma_limit check (
    case when rodzaj = 'demo'
      then limit_sprawdzen is not null and limit_sprawdzen > 0 and listy = '{}'
        and num_nonnulls(wazna_od, wazna_do, umowa_data, pokaz_od) = 0
      else limit_sprawdzen is null end
  );

-- Klient indywidualny powstaje sam i nie zamienia się w organizację ani w płatny plan (W-22 R3, W-23 R8).
create function redacta.pilnuj_osoby_indywidualnej() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform redacta.odmow('RD409', 'osoba_indywidualna');
  return null;
end;
$$;
create trigger organizacje_osoba_indywidualna before update of typ on redacta.organizacje
for each row when (old.typ is distinct from new.typ and 'osoba' in (old.typ, new.typ))
execute function redacta.pilnuj_osoby_indywidualnej();
create trigger licencje_osoba_indywidualna before update of rodzaj on redacta.licencje
for each row when (old.rodzaj is distinct from new.rodzaj and 'demo' in (old.rodzaj, new.rodzaj))
execute function redacta.pilnuj_osoby_indywidualnej();

-- Tabele demo -------------------------------------------------------------------------------------

create table redacta.uzycia_demo (
  organizacja_id uuid not null references redacta.licencje (organizacja_id),
  -- Identyfikator z panelu: powtórka niczego nie dodaje (W-22/K4).
  sprawdzenie_id uuid not null,
  kiedy timestamptz not null default now(),
  primary key (organizacja_id, sprawdzenie_id)
);

create table redacta.zgody_demo (
  user_id uuid not null references auth.users (id) on delete cascade,
  zgoda text not null check (zgoda in ('praca_zawodowa', 'regulamin_demo', 'dokumenty_fikcyjne')),
  wersja text not null check (char_length(wersja) between 1 and 50),
  wyrazono timestamptz not null default now(),
  primary key (user_id, zgoda, wersja)
);

-- HMAC adresu z kluczem serwera, liczony przez API. Powstaje przy włączeniu demo, a usunięcie konta każdą drogą
-- odłącza go od osoby i zaczyna 12 miesięcy (W-22 R7).
create table redacta.slady_demo (
  adres_hmac text primary key check (adres_hmac ~ '^[0-9a-f]{64}$'),
  user_id uuid constraint slady_demo_konto_unikalne unique references auth.users (id) on delete set null,
  usunieto timestamptz,
  constraint slady_demo_po_usunieciu check ((user_id is null) = (usunieto is not null))
);
create index slady_demo_usunieto_idx on redacta.slady_demo (usunieto);

create function redacta.odlacz_slad_demo() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.usunieto := now();
  return new;
end;
$$;
create trigger slady_demo_odlacz before update of user_id on redacta.slady_demo
for each row when (old.user_id is not null and new.user_id is null)
execute function redacta.odlacz_slad_demo();

-- Bez uprawnień i polityk: działają na nich tylko funkcje.
alter table redacta.uzycia_demo enable row level security;
alter table redacta.zgody_demo enable row level security;
alter table redacta.slady_demo enable row level security;

-- Stan i dostęp -----------------------------------------------------------------------------------

-- Demo nie wygasa: wykorzystany limit to osobna informacja, bo ostatni wynik i wzory działają dalej (W-22 R1, R6).
create or replace function redacta.licz_stan(
  p_rodzaj text, p_od date, p_do date, p_zablokowana boolean, p_teraz timestamptz default now()
) returns text
language sql stable set search_path = '' as $$
  select case
    when p_zablokowana then 'zablokowana'
    when p_rodzaj = 'demo' then 'probna'
    when p_rodzaj = 'szkic' or d.dzis < p_od then 'szkic'
    when d.dzis <= p_do then case p_rodzaj when 'pokazowa' then 'probna' else 'aktywna' end
    when p_rodzaj = 'aktywna' and d.dzis <= p_do + 14 then 'zalegla_platnosc'
    else 'wygasla'
  end
  from (select (p_teraz at time zone 'Europe/Warsaw')::date as dzis) d;
$$;

create function redacta.opublikowane_listy() returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(l.id order by lower(l.nazwa), l.id), '{}')
  from redacta.listy l where redacta.wersja_obowiazujaca(l.id) is not null;
$$;

create function redacta.stan_demo(p_organizacja uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'wykorzystane', (select count(*) from redacta.uzycia_demo u where u.organizacja_id = l.organizacja_id),
    'limit', l.limit_sprawdzen
  )
  from redacta.licencje l where l.organizacja_id = p_organizacja and l.rodzaj = 'demo';
$$;

-- Postęp demo klienta, tylko dla administratora ISKT (W-23/K5); dla innych i dla organizacji NULL.
create function redacta.postep_demo(p_organizacja uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select redacta.stan_demo(p_organizacja) where redacta.ma_role_iskt('administrator');
$$;

-- Jak dotąd, a w demo: plan „demo”, listy na bieżąco, licznik i bez nazwy technicznej organizacji.
create or replace function redacta.moj_dostep() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_konto constant uuid := redacta.wymagaj_sesji();
  v_wynik jsonb;
begin
  select case
    when o.stan = 'cofnieta' then jsonb_build_object('stan', 'cofniety')
    when s.stan = 'zablokowana' then jsonb_build_object('stan', 'zablokowana')
    when s.stan = 'szkic' then null
    when l.rodzaj = 'demo' then jsonb_build_object(
      'stan', s.stan, 'plan', 'demo', 'listy', redacta.opublikowane_listy(), 'demo', redacta.stan_demo(l.organizacja_id)
    )
    else jsonb_build_object(
      'stan', s.stan,
      'plan', case l.rodzaj when 'pokazowa' then 'pokazowy' else 'organizacja' end,
      'listy', l.listy,
      'wazna_do', l.wazna_do,
      'pelny_dostep_do', case l.rodzaj when 'pokazowa' then l.wazna_do else l.wazna_do + 14 end,
      'organizacja', org.nazwa,
      'jednostka', j.nazwa
    )
  end into v_wynik
  from redacta.osoby o
  join redacta.organizacje org on org.id = o.organizacja_id
  join redacta.jednostki j on j.id = o.jednostka_id
  join redacta.licencje l on l.organizacja_id = o.organizacja_id
  left join redacta.blokady b on b.organizacja_id = o.organizacja_id
  cross join lateral (
    select redacta.licz_stan(l.rodzaj, l.wazna_od, l.wazna_do, b.organizacja_id is not null) as stan
  ) s
  where o.user_id = v_konto;

  return jsonb_build_object(
    'plan', null, 'listy', '[]'::jsonb, 'wazna_do', null, 'pelny_dostep_do', null, 'organizacja', null, 'jednostka', null
  ) || coalesce(v_wynik, jsonb_build_object('stan', 'czeka'));
end;
$$;

-- Włączenie demo ---------------------------------------------------------------------------------

-- Decyzje o dostępie jednego konta idą po kolei. Zwraca jego adres; NULL: konta nie ma albo jest niepotwierdzone.
-- NO KEY UPDATE, żeby nie wstrzymywać zapisów, które tylko wskazują konto kluczem obcym.
create function redacta.zablokuj_konto(p_konto uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
begin
  select lower(email) into v_email from auth.users
  where id = p_konto and email_confirmed_at is not null for no key update;
  return v_email;
end;
$$;

-- Czy adres albo konto jest na liście osób organizacji, także cofnięte. Klient indywidualny się nie liczy.
create function redacta.w_organizacji(p_konto uuid, p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from redacta.osoby o join redacta.organizacje org on org.id = o.organizacja_id
    where (o.user_id = p_konto or o.email = p_email) and org.typ <> 'osoba'
  );
$$;

-- Typ, limit i organizację ustala baza. p_slad: HMAC adresu z sesji, liczony przez API kluczem serwera.
-- Zwraca dostęp jak moj_dostep; ponowienie niczego nie zmienia.
create function redacta.demo_wlacz(p_zgody text[], p_wersja text, p_slad text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_konto constant uuid := redacta.wymagaj_sesji();
  v_email constant text := redacta.zablokuj_konto(v_konto);
  v_imie constant text := (select imie_nazwisko from redacta.konta where user_id = v_konto);
  v_organizacja uuid;
  v_jednostka uuid;
  v_osoba redacta.osoby;
begin
  if v_email is null then
    perform redacta.odmow('RD403', 'brak_dostepu');
  end if;
  if redacta.w_organizacji(v_konto, v_email) then
    perform redacta.odmow('RD409', 'dostep_organizacji');
  end if;
  if exists (select 1 from redacta.osoby where user_id = v_konto) then
    return redacta.moj_dostep();
  end if;
  if p_zgody is null or not p_zgody @> array['praca_zawodowa', 'regulamin_demo', 'dokumenty_fikcyjne'] then
    perform redacta.odmow('RD422', 'zgody');
  end if;
  if v_imie is null then
    perform redacta.odmow('RD422', 'imie_nazwisko');
  end if;
  if p_slad is null then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
  end if;

  delete from redacta.slady_demo where adres_hmac = p_slad and usunieto <= now() - interval '12 months';
  if exists (select 1 from redacta.slady_demo where adres_hmac = p_slad or user_id = v_konto) then
    perform redacta.odmow('RD409', 'demo_wykorzystane');
  end if;

  -- Nazwa bez danych osoby: wiersz zostaje po usunięciu konta i po przejściu do organizacji.
  insert into redacta.organizacje (nazwa, typ) values ('Osoba indywidualna', 'osoba') returning id into v_organizacja;
  insert into redacta.jednostki (organizacja_id, nazwa, stanowiska)
  values (v_organizacja, 'Osoba indywidualna', 1) returning id into v_jednostka;
  insert into redacta.licencje (organizacja_id, rodzaj, limit_sprawdzen) values (v_organizacja, 'demo', 5);
  insert into redacta.osoby (organizacja_id, jednostka_id, user_id, imie_nazwisko, email, rola, stan)
  values (v_organizacja, v_jednostka, v_konto, v_imie, v_email, 'uzytkownik', 'aktywna') returning * into v_osoba;
  insert into redacta.zgody_demo (user_id, zgoda, wersja)
  select v_konto, z.zgoda, p_wersja from unnest(array['praca_zawodowa', 'regulamin_demo', 'dokumenty_fikcyjne']) as z (zgoda)
  on conflict do nothing;
  insert into redacta.slady_demo (adres_hmac, user_id) values (p_slad, v_konto);
  perform redacta.dopisz_dziennik('demo.wlaczenie', v_organizacja, v_osoba.id, null, jsonb_build_object('limit', 5));
  return redacta.moj_dostep();
exception
  -- Równoczesne dodanie tego adresu do organizacji przez ISKT.
  when unique_violation then
    perform redacta.odmow('RD409', 'dostep_organizacji');
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
end;
$$;

-- Dostęp organizacji zastępuje demo (W-22 R5). Zostaje wiersz bez danych osoby i liczba sprawdzeń.
create function redacta.demo_zakoncz(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_przed redacta.osoby;
  v_po redacta.osoby;
begin
  select o.* into v_przed from redacta.osoby o join redacta.organizacje org on org.id = o.organizacja_id
  where o.email = p_email and org.typ = 'osoba' for update of o;
  if not found then
    return;
  end if;
  update redacta.osoby set stan = 'usunieta', imie_nazwisko = null, email = null, user_id = null
  where id = v_przed.id returning * into v_po;
  perform redacta.dopisz_dziennik(
    'demo.koniec', v_po.organizacja_id, v_po.id, redacta.opis_osoby(v_przed), redacta.opis_osoby(v_po)
  );
end;
$$;

-- Limit sprawdzeń ----------------------------------------------------------------------------------

-- Blokada wiersza licencji ustawia równoczesne starty w kolejce, więc ostatnie wolne sprawdzenie dostaje jeden.
-- Zwraca licznik po użyciu; NULL: licencja bez limitu.
create function redacta.uzyj_demo(p_sprawdzenie uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_licencja redacta.licencje;
begin
  select * into v_licencja from redacta.licencje
  where organizacja_id = redacta.moja_organizacja() and rodzaj = 'demo' for update;
  if not found then
    return null;
  end if;
  if not exists (
    select 1 from redacta.uzycia_demo
    where organizacja_id = v_licencja.organizacja_id and sprawdzenie_id = p_sprawdzenie
  ) then
    if (select count(*) from redacta.uzycia_demo where organizacja_id = v_licencja.organizacja_id)
      >= v_licencja.limit_sprawdzen
    then
      perform redacta.odmow('RD403', 'limit_demo');
    end if;
    insert into redacta.uzycia_demo (organizacja_id, sprawdzenie_id) values (v_licencja.organizacja_id, p_sprawdzenie);
  end if;
  return redacta.stan_demo(v_licencja.organizacja_id);
end;
$$;

-- Wołane przez panel przed szukaniem fraz. {"demo": {"wykorzystane", "limit"}}, a dla organizacji {"demo": null}.
create function redacta.sprawdzenie_start(p_id uuid, p_lista text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform redacta.wymagaj_listy(p_lista);
  if p_id is null then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
  end if;
  return jsonb_build_object('demo', redacta.uzyj_demo(p_id));
end;
$$;

-- Jak dotąd, a w demo zapis bez startu sam zużywa sprawdzenie, więc starszy panel też ma limit.
create or replace function redacta.sprawdzenie_zapisz(
  p_id uuid, p_lista text, p_wersja text, p_zakres text, p_skrot text, p_wyniki jsonb
) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_osoba constant uuid := redacta.moja_osoba();
  v_wersja redacta.wersje_list;
  v_zapis redacta.sprawdzenia;
begin
  perform redacta.wymagaj_listy(p_lista);
  select * into v_wersja from redacta.wersje_list
  where lista_id = p_lista and numer = p_wersja and stan <> 'szkic' and obowiazuje_od <= now();
  -- Identyfikatory tylko z tej wersji, więc pod nazwą punktu nie da się zapisać tekstu.
  if v_wersja.id is null or p_id is null or jsonb_typeof(p_wyniki) is distinct from 'object' or p_wyniki = '{}'
    or exists (
      select 1 from jsonb_object_keys(p_wyniki) as w (punkt)
      where not v_wersja.tresc -> 'punkty' @> jsonb_build_array(jsonb_build_object('id', w.punkt))
    )
  then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
  end if;
  perform redacta.uzyj_demo(p_id);

  insert into redacta.sprawdzenia (osoba_id, id, organizacja_id, jednostka_id, wersja_id, zakres, dokument_skrot)
  select o.id, p_id, o.organizacja_id, o.jednostka_id, v_wersja.id, p_zakres, p_skrot
  from redacta.osoby o where o.id = v_osoba
  on conflict (osoba_id, id) do nothing returning * into v_zapis;
  if not found then
    select * into v_zapis from redacta.sprawdzenia where osoba_id = v_osoba and id = p_id;
    if (v_zapis.wersja_id, v_zapis.zakres, v_zapis.dokument_skrot) is distinct from (v_wersja.id, p_zakres, p_skrot)
      or p_wyniki is distinct from (
        select jsonb_object_agg(punkt_id, stan) from redacta.wyniki_sprawdzen
        where osoba_id = v_osoba and sprawdzenie_id = p_id
      )
    then
      perform redacta.odmow('RD409', 'operacja_uzyta');
    end if;
    return v_zapis.kiedy;
  end if;
  insert into redacta.wyniki_sprawdzen (osoba_id, sprawdzenie_id, punkt_id, stan)
  select v_osoba, p_id, w.punkt, w.stan from jsonb_each_text(p_wyniki) as w (punkt, stan);
  return v_zapis.kiedy;
exception
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
end;
$$;

-- Usunięcie konta ------------------------------------------------------------------------------------

-- Jak dotąd, a wiersz konta jest blokowany od razu, tak jak w demo_wlacz i przypisaniu: osoba nie powstanie
-- w trakcie usuwania konta, a obie operacje się nie zakleszczą. Ślad demo odłącza klucz obcy.
create or replace function redacta.konto_usun() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_konto constant uuid := redacta.wymagaj_sesji();
  v_email text;
  v_osoba redacta.osoby;
begin
  lock table redacta.role_iskt in share row exclusive mode;
  if redacta.ostatni_administrator(v_konto) then
    perform redacta.odmow('RD409', 'ostatni_administrator');
  end if;
  select email into v_email from auth.users where id = v_konto for update;

  select * into v_osoba from redacta.osoby where user_id = v_konto for update;
  if found then
    delete from redacta.zaproszenia where osoba_id = v_osoba.id;
    update redacta.osoby set stan = 'usunieta', imie_nazwisko = null, email = null, user_id = null
    where id = v_osoba.id;
  end if;
  perform redacta.dopisz_dziennik(
    'konto.usuniecie', v_osoba.organizacja_id, v_osoba.id, null, jsonb_build_object('stan', 'usunieta'), null
  );
  delete from redacta.proby_logowania where adres_skrot = redacta.skrot_adresu(v_email);
  -- Dziennik Supabase Auth zapisuje adres przy każdym logowaniu.
  delete from auth.audit_log_entries where payload ->> 'actor_id' = v_konto::text;
  delete from auth.users where id = v_konto;
end;
$$;

-- Uprawnienia ------------------------------------------------------------------------------------------

revoke execute on all functions in schema redacta from public;
grant execute on function
  redacta.postep_demo(uuid),
  redacta.demo_wlacz(text[], text, text),
  redacta.sprawdzenie_start(uuid, text)
to authenticated;
