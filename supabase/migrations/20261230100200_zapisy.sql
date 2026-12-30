-- Zapisy na start (W-24, ADR-009) i czyszczenie danych po terminie (W-22 R7, W-23 R9, W-24 R5).

-- Bez powiązania z kontem: usunięcie konta nie usuwa zapisu, a zapis nie daje dostępu.
create table redacta.zapisy_na_start (
  -- Token wypisania to HMAC tego identyfikatora z kluczem serwera; liczy go i sprawdza API, a baza go nie zna.
  id uuid primary key default gen_random_uuid(),
  email text not null constraint zapisy_email_unikalny unique check (redacta.email_poprawny(email)),
  organizacja text check (organizacja = btrim(organizacja) and char_length(organizacja) between 1 and 200),
  miejsce text not null check (miejsce in ('urzad', 'firma', 'iod', 'samodzielnie')),
  prezentacja boolean not null default false,
  -- Skąd przyszedł zapis: ścieżka strony, konto albo panel Worda.
  strona text not null check (char_length(strona) <= 100 and strona ~ '^(/[a-z0-9-]*|konto|word)$'),
  zgoda_wersja text not null check (char_length(zgoda_wersja) between 1 and 50),
  zgoda_kiedy timestamptz not null default now(),
  -- Skrót tokenu z wiadomości. NULL: adres potwierdzony przez konto.
  token_skrot text unique check (token_skrot ~ '^[0-9a-f]{64}$'),
  utworzono timestamptz not null default now(),
  potwierdzono timestamptz,
  constraint zapisy_potwierdzenie check (potwierdzono is not null or token_skrot is not null)
);
create index zapisy_niepotwierdzone_idx on redacta.zapisy_na_start (utworzono) where potwierdzono is null;
create index zapisy_potwierdzone_idx on redacta.zapisy_na_start (potwierdzono);

alter table redacta.zapisy_na_start enable row level security;

-- Czyszczenie ---------------------------------------------------------------------------------------

-- Kont nie usuwa. Wynik to same liczby.
create function redacta.wyczysc_przeterminowane() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_prosby integer;
  v_zapisy integer;
  v_slady integer;
begin
  delete from redacta.prosby_o_dostep where coalesce(rozpatrzono, zlozono) <= now() - interval '90 days';
  get diagnostics v_prosby = row_count;
  delete from redacta.zapisy_na_start
  where (potwierdzono is null and utworzono <= now() - interval '7 days') or potwierdzono <= now() - interval '12 months';
  get diagnostics v_zapisy = row_count;
  delete from redacta.slady_demo where usunieto <= now() - interval '12 months';
  get diagnostics v_slady = row_count;
  return jsonb_build_object('prosby', v_prosby, 'zapisy', v_zapisy, 'slady_demo', v_slady);
end;
$$;

-- Gość (API w roli systemowej) ------------------------------------------------------------------------

-- Potwierdzony adres zostaje bez zmian, a niepotwierdzony dostaje nowe dane i token, więc stary link przestaje
-- działać. Wynik „potwierdzony” służy tylko do wyboru wiadomości: odpowiedź API nie może od niego zależeć (R2).
create function redacta.zapis_przyjmij(
  p_email text, p_organizacja text, p_miejsce text, p_prezentacja boolean, p_strona text, p_zgoda_wersja text,
  p_token_skrot text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_email constant text := lower(btrim(p_email));
  v_organizacja constant text := nullif(btrim(p_organizacja), '');
  v_id uuid;
begin
  if v_email is null or not redacta.email_poprawny(v_email) then
    perform redacta.odmow('RD422', 'email');
  end if;
  if char_length(v_organizacja) > 200 then
    perform redacta.odmow('RD422', 'organizacja');
  end if;
  if p_miejsce is null or p_miejsce not in ('urzad', 'firma', 'iod', 'samodzielnie') then
    perform redacta.odmow('RD422', 'miejsce');
  end if;
  if p_token_skrot is null then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
  end if;
  perform redacta.wyczysc_przeterminowane();

  insert into redacta.zapisy_na_start as z (email, organizacja, miejsce, prezentacja, strona, zgoda_wersja, token_skrot)
  values (v_email, v_organizacja, p_miejsce, coalesce(p_prezentacja, false), p_strona, p_zgoda_wersja, p_token_skrot)
  on conflict (email) do update set
    organizacja = excluded.organizacja, miejsce = excluded.miejsce, prezentacja = excluded.prezentacja,
    strona = excluded.strona, zgoda_wersja = excluded.zgoda_wersja, zgoda_kiedy = now(),
    token_skrot = excluded.token_skrot, utworzono = now()
  where z.potwierdzono is null
  returning z.id into v_id;
  if v_id is not null then
    return jsonb_build_object('id', v_id, 'potwierdzony', false);
  end if;
  select id into v_id from redacta.zapisy_na_start where email = v_email;
  return jsonb_build_object('id', v_id, 'potwierdzony', true);
exception
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
end;
$$;

-- Zwraca identyfikator zapisu; NULL: token zły albo starszy niż 7 dni. Drugie kliknięcie daje ten sam wynik.
create function redacta.zapis_potwierdz(p_token_skrot text) returns uuid
language sql security definer set search_path = '' as $$
  update redacta.zapisy_na_start set potwierdzono = coalesce(potwierdzono, now())
  where token_skrot = p_token_skrot and utworzono > now() - interval '7 days'
  returning id;
$$;

-- API woła to dopiero po sprawdzeniu tokenu wypisania z wiadomości.
create function redacta.zapis_wypisz(p_id uuid) returns boolean
language sql security definer set search_path = '' as $$
  with usuniete as (delete from redacta.zapisy_na_start where id = p_id returning 1)
  select exists (select 1 from usuniete);
$$;

-- Osoba zalogowana: adres wyłącznie z sesji -------------------------------------------------------------

create function redacta.moj_adres() returns text
language sql stable security definer set search_path = '' as $$
  select lower(email) from auth.users where id = redacta.wymagaj_sesji() and email_confirmed_at is not null;
$$;

create function redacta.zapis_moj() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from redacta.zapisy_na_start
    where email = redacta.moj_adres() and potwierdzono > now() - interval '12 months'
  );
$$;

-- „Powiadom mnie” w demo: adres jest już potwierdzony (W-24, krok 5). „nowy” mówi, czy wysłać wiadomość.
create function redacta.zapis_moj_dodaj(p_strona text, p_zgoda_wersja text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_email constant text := redacta.moj_adres();
  v_id uuid;
begin
  if v_email is null or redacta.moj_dostep() ->> 'plan' is distinct from 'demo' then
    perform redacta.odmow('RD403', 'brak_dostepu');
  end if;
  perform redacta.wyczysc_przeterminowane();
  insert into redacta.zapisy_na_start as z (email, miejsce, strona, zgoda_wersja, potwierdzono)
  values (v_email, 'samodzielnie', p_strona, p_zgoda_wersja, now())
  on conflict (email) do update set
    strona = excluded.strona, zgoda_wersja = excluded.zgoda_wersja, zgoda_kiedy = now(), token_skrot = null,
    potwierdzono = now()
  where z.potwierdzono is null
  returning z.id into v_id;
  if v_id is not null then
    return jsonb_build_object('id', v_id, 'nowy', true);
  end if;
  select id into v_id from redacta.zapisy_na_start where email = v_email;
  return jsonb_build_object('id', v_id, 'nowy', false);
exception
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
end;
$$;

-- Działa dla każdej sesji, bo zapis z demo zostaje po przejściu do organizacji.
create function redacta.zapis_moj_usun() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  -- Nie w warunku: planista wykonałby tam moj_adres() już przy planowaniu, więc odmowę bez sesji zgłaszałby też lint.
  v_email constant text := redacta.moj_adres();
begin
  delete from redacta.zapisy_na_start where email = v_email;
  return found;
end;
$$;

-- Administrator ISKT -------------------------------------------------------------------------------------

-- Tylko potwierdzone: zapis liczy się dopiero po potwierdzeniu (R1).
create function redacta.zapisy_lista() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform redacta.wymagaj_administratora();
  perform redacta.wyczysc_przeterminowane();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', z.id, 'email', z.email, 'organizacja', z.organizacja, 'miejsce', z.miejsce, 'prezentacja', z.prezentacja,
      'strona', z.strona, 'zgoda_wersja', z.zgoda_wersja, 'zgoda_kiedy', z.zgoda_kiedy, 'potwierdzono', z.potwierdzono
    ) order by z.potwierdzono desc, z.id), '[]')
    from redacta.zapisy_na_start z where z.potwierdzono is not null
  );
end;
$$;

-- Lista do pliku; w dzienniku jest liczba zapisów, bez adresów (R6).
create function redacta.zapisy_pobierz() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_lista constant jsonb := redacta.zapisy_lista();
begin
  perform redacta.dopisz_dziennik('zapisy.pobranie', null, null, null, jsonb_build_object('liczba', jsonb_array_length(v_lista)));
  return v_lista;
end;
$$;

create function redacta.zapis_usun(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform redacta.wymagaj_administratora();
  delete from redacta.zapisy_na_start where id = p_id;
  if not found then
    perform redacta.odmow('RD404', 'nie_znaleziono');
  end if;
  perform redacta.dopisz_dziennik('zapisy.usuniecie', null, null, null, jsonb_build_object('liczba', 1));
end;
$$;

-- Uprawnienia ------------------------------------------------------------------------------------------------

revoke execute on all functions in schema redacta from public;
grant execute on function
  redacta.zapis_moj(),
  redacta.zapis_moj_dodaj(text, text),
  redacta.zapis_moj_usun(),
  redacta.zapisy_lista(),
  redacta.zapisy_pobierz(),
  redacta.zapis_usun(uuid)
to authenticated;
grant execute on function
  redacta.zapis_przyjmij(text, text, text, boolean, text, text, text),
  redacta.zapis_potwierdz(text),
  redacta.zapis_wypisz(uuid)
to service_role;

-- Raz na dobę (ADR-009) -----------------------------------------------------------------------------------------

-- Bez pg_cron, albo gdy nie da się go włączyć, dane czyszczą odczyty list w panelu ISKT i nowe zapisy. Dlatego błąd
-- tu nie zatrzymuje migracji. Ponowne cron.schedule z tą samą nazwą podmienia zadanie.
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('redacta-czyszczenie', '17 2 * * *', 'select redacta.wyczysc_przeterminowane()');
  end if;
exception
  when others then
    raise warning 'pg_cron niedostępny (%), czyszczenie działa przy odczycie list i nowym zapisie', sqlstate;
end;
$$;
