-- Plany zapytań wykonywanych często albo na tabelach, które rosną. Treść pochodzi z funkcji w bazie,
-- więc test sprawdza kod, a nie jego kopię. Plany są w logu jako NOTICE (job „baza”).
begin;
select * from no_plan();
set local client_min_messages = warning;

-- 20 000 kont, każde z sesją, osobą i 2 urządzeniami, ok. 1000 organizacji, 200 000 wpisów dziennika Auth.
insert into auth.users (id, email, encrypted_password, email_confirmed_at, confirmation_sent_at)
  select md5('u' || nr)::uuid, 'u' || nr || '@plany.example', 'x', now(), now() from generate_series(1, 20000) as nr;
insert into auth.sessions (id, user_id, created_at, aal)
  select md5('u' || nr)::uuid, md5('u' || nr)::uuid, now(), 'aal1' from generate_series(1, 20000) as nr;
insert into redacta.urzadzenia (user_id, znacznik_skrot, potwierdzono)
  select md5('u' || nr)::uuid, encode(sha256((nr || '-' || k)::bytea), 'hex'), now()
  from generate_series(1, 20000) as nr cross join generate_series(1, 2) as k;
create temporary table org as
  select row_number() over () - 1 as nr, gen_random_uuid() as id, gen_random_uuid() as jednostka_id, nip
  from (
    select n::text || c as nip from generate_series(100000000, 100001200) as n cross join generate_series(0, 9) as c
  ) t where redacta.nip_poprawny(nip);
insert into redacta.organizacje (id, nazwa, nip, typ) select id, 'Organizacja ' || nr, nip, 'firma' from org;
insert into redacta.jednostki (id, organizacja_id, nazwa, stanowiska) select jednostka_id, id, 'Jednostka', 100 from org;
insert into redacta.licencje (organizacja_id) select id from org;
insert into redacta.osoby (organizacja_id, jednostka_id, user_id, imie_nazwisko, email, rola, stan)
  select o.id, o.jednostka_id, md5('u' || nr.nr)::uuid, 'Osoba Przykładowa', 'u' || nr.nr || '@plany.example', 'iod', 'aktywna'
  from generate_series(1, 20000) as nr (nr) join org o on o.nr = nr.nr % (select count(*) from org);
insert into auth.audit_log_entries (id, payload)
  select gen_random_uuid(), json_build_object('actor_id', md5('u' || nr % 20000)::uuid, 'action', 'login')
  from generate_series(1, 200000) as nr;
-- 200 000 sprawdzeń, po 10 na osobę, każde z 3 punktami, co drugie z grupą.
insert into redacta.wersje_list (id, lista_id, numer, tresc)
  values ('ffffffff-0000-4000-8000-000000000001', 'umowa_powierzenia', '9999.1', '{"punkty": []}');
insert into redacta.sprawdzenia (osoba_id, id, organizacja_id, jednostka_id, wersja_id, zakres, dokument_skrot, kiedy, grupa_id)
  select o.id, gen_random_uuid(), o.organizacja_id, o.jednostka_id, 'ffffffff-0000-4000-8000-000000000001', 'dokument',
    repeat('a', 64), now() - n * interval '1 day', case when n % 2 = 0 then gen_random_uuid() end
  from redacta.osoby o cross join generate_series(1, 10) as n where o.email like '%@plany.example';
insert into redacta.wyniki_sprawdzen (osoba_id, sprawdzenie_id, punkt_id, stan)
  select osoba_id, id, p, 'jest' from redacta.sprawdzenia cross join unnest(array['audyt', 'czas', 'forma']) as p;
insert into redacta.decyzje (osoba_id, sprawdzenie_id, punkt_id, numer, decyzja)
  select osoba_id, sprawdzenie_id, punkt_id, 1, 'komentarz' from redacta.wyniki_sprawdzen where punkt_id <> 'forma';
analyze redacta.sprawdzenia, redacta.wyniki_sprawdzen, redacta.decyzje;
analyze redacta.organizacje, redacta.jednostki, redacta.licencje, redacta.osoby, redacta.urzadzenia;
-- Bez uprawnień do ANALYZE w schemacie auth planista szacuje liczbę wierszy z rozmiaru tabeli.
analyze auth.users, auth.sessions, auth.audit_log_entries;

select set_config('request.jwt.claims', jsonb_build_object(
  'sub', md5('u777')::uuid, 'session_id', md5('u777')::uuid, 'aal', 'aal1', 'role', 'authenticated')::text, true);

create function pg_temp.tresc(p_funkcja text, p_parametr text default null, p_wartosc text default null) returns text
language sql as $$
  select case when p_parametr is null then prosrc else replace(prosrc, p_parametr, p_wartosc) end
  from pg_catalog.pg_proc where pronamespace = 'redacta'::regnamespace and proname = p_funkcja;
$$;
create function pg_temp.plan(p_nazwa text, p_sql text) returns text language plpgsql as $$
declare
  v_wiersz text;
  v_plan text := '';
begin
  for v_wiersz in execute 'explain (analyze, timing off) ' || p_sql loop
    v_plan := v_plan || E'\n' || v_wiersz;
  end loop;
  raise notice 'PLAN %: %', p_nazwa, v_plan;
  return v_plan;
end;
$$;

create temporary table zapytania (nazwa text, tresc text);
insert into zapytania values
  ('sesja_aktywna', pg_temp.tresc('sesja_aktywna', 'p_drugi_skladnik', 'false')),
  ('sesja_sprawdz', pg_temp.tresc('sesja_sprawdz', 'p_znacznik_skrot', quote_literal(encode(sha256('777-1'), 'hex')))),
  ('moj_dostep', replace(replace(
    substring(pg_temp.tresc('moj_dostep') from 'select case.*o\.user_id = v_konto'), 'into v_wynik', ''
  ), 'v_konto', quote_literal(md5('u777')::uuid))),
  ('kod_konta_swiezy', pg_temp.tresc('kod_konta_swiezy', 'p_email', quote_literal('u777@plany.example'))),
  ('konto_potwierdzone', pg_temp.tresc('konto_potwierdzone', 'p_email', quote_literal('u777@plany.example')));

set local client_min_messages = notice;
select unalike(pg_temp.plan(nazwa, tresc), '%Seq Scan%', 'zapytanie używa indeksów: ' || nazwa) from zapytania;
-- Wersji list jest kilka, więc ich pełny odczyt jest w porządku; tabele sprawdzeń rosną.
select doesnt_match(
  pg_temp.plan(funkcja, pg_temp.tresc(funkcja)), 'Seq Scan on (sprawdzenia|wyniki_sprawdzen|decyzje)',
  'historia sprawdzeń z decyzjami używa indeksów: ' || funkcja
) from (values ('sprawdzenia_moje'), ('sprawdzenia_moje_wersji_2')) as f (funkcja);
select matches(
  pg_temp.plan('sprawdzenie_zapisz_w_grupie, odczyt grupy', replace(replace(
    substring(pg_temp.tresc('sprawdzenie_zapisz_w_grupie') from 'select dokument_skrot into[^;]*'),
    'into v_skrot', ''), 'p_grupa', quote_literal(s.grupa_id) || '::uuid')),
  'sprawdzenia_grupa_idx', 'odczyt grupy używa jej indeksu'
) from (select grupa_id from redacta.sprawdzenia where grupa_id is not null limit 1) s;
select doesnt_match(
  pg_temp.plan('sprawdzenie_zapisz_w_grupie, kontrola grupy', 'select ' || replace(replace(replace(replace(replace(
    substring(pg_temp.tresc('sprawdzenie_zapisz_w_grupie') from 'if (exists \(.*grupa_id is null\))'),
    'v_osoba.organizacja_id', quote_literal(s.organizacja_id) || '::uuid'),
    'v_osoba.jednostka_id', quote_literal(s.jednostka_id) || '::uuid'), 'v_osoba.id', quote_literal(s.osoba_id) || '::uuid'),
    'p_grupa', quote_literal(s.grupa_id) || '::uuid'), 'p_lista', '''lista''')),
  'Seq Scan on sprawdzenia', 'kontrola grupy przed zapisem używa indeksów'
) from (select * from redacta.sprawdzenia where grupa_id is not null limit 1) s;
select doesnt_match(
  pg_temp.plan('sprawdzenie_zapisz, kontrola id', 'select ' || replace(replace(
    substring(pg_temp.tresc('sprawdzenie_zapisz') from 'if (exists \(.*grupa_id is not null\))'),
    'v_osoba', quote_literal(s.osoba_id) || '::uuid'), 'p_id', quote_literal(s.id) || '::uuid')),
  'Seq Scan on sprawdzenia', 'kontrola id przed zapisem bez grupy używa indeksów'
) from (select osoba_id, id from redacta.sprawdzenia where grupa_id is null limit 1) s;
select doesnt_match(
  pg_temp.plan('decyzja_zapisz, skrót grupy', replace(replace(replace(replace(
    substring(pg_temp.tresc('decyzja_zapisz') from 'update redacta\.sprawdzenia[^;]*'),
    'p_skrot', 'repeat(''b'', 64)'), 'v_osoba', quote_literal(s.osoba_id) || '::uuid'),
    'p_sprawdzenie', quote_literal(s.id) || '::uuid'), 'v_grupa', quote_literal(s.grupa_id) || '::uuid')),
  'Seq Scan', 'zmiana skrótu grupy używa indeksów'
) from (select osoba_id, id, grupa_id from redacta.sprawdzenia where grupa_id is not null limit 1) s;
select doesnt_match(
  pg_temp.plan('decyzja_zapisz, odczyt sprawdzenia', replace(replace(replace(replace(
    substring(pg_temp.tresc('decyzja_zapisz') from 'select w\.lista_id[^;]*'),
    'into v_lista, v_stan, v_waga', ''), 'p_punkt', '''audyt'''),
    'v_osoba', quote_literal(s.osoba_id) || '::uuid'), 'p_sprawdzenie', quote_literal(s.id) || '::uuid')),
  'Seq Scan on (sprawdzenia|wyniki_sprawdzen)', 'zapis decyzji używa indeksów'
) from (select osoba_id, id from redacta.sprawdzenia limit 1) s;
-- JEDNORAZOWO do raportu T-94: skrót przy decyzji sprzed zmiany i operacje na grupie bez nowego indeksu.
do $do$ begin
  perform pg_temp.plan('PRZED decyzja_zapisz, skrót', format(
    'update redacta.sprawdzenia set dokument_skrot = repeat(''b'', 64) where osoba_id = %L and id = %L', s.osoba_id, s.id
  )) from (select osoba_id, id from redacta.sprawdzenia where grupa_id is not null limit 1) s;
end $do$;
savepoint bez_indeksu;
drop index redacta.sprawdzenia_grupa_idx;
do $do$ begin
  perform pg_temp.plan('PRZED odczyt grupy bez indeksu', format(
    'select dokument_skrot from redacta.sprawdzenia where grupa_id = %L limit 1', s.grupa_id
  )) from (select grupa_id from redacta.sprawdzenia where grupa_id is not null order by kiedy limit 1) s;
end $do$;
rollback to savepoint bez_indeksu;

-- „Moje konto” liczy sprawdzenia i porównuje listy tylko przy licencji, więc osoba dostaje aktywną, sprawdzenie z dziś
-- i nową wersję listy z 40 punktami, w której 2 są zmienione.
update redacta.wersje_list set stan = 'opublikowana', obowiazuje_od = now() - interval '1 hour', tresc = (
  select jsonb_build_object('punkty', jsonb_agg(jsonb_build_object('id', 'p' || n, 'pytanie', repeat('Treść ', 50))))
  from generate_series(1, 40) as n
) where id = 'ffffffff-0000-4000-8000-000000000001';
insert into redacta.wersje_list (lista_id, numer, stan, obowiazuje_od, tresc)
  select lista_id, '9999.2', 'opublikowana', now(),
    jsonb_set(jsonb_set(tresc, '{punkty,0,pytanie}', '"Nowa treść"'), '{punkty,1,pytanie}', '"Nowa treść"')
  from redacta.wersje_list where id = 'ffffffff-0000-4000-8000-000000000001';
update redacta.licencje l set rodzaj = 'aktywna', wazna_od = current_date - 100, wazna_do = current_date + 100,
  umowa_data = current_date - 100, listy = array['umowa_powierzenia']
  from redacta.osoby o where o.organizacja_id = l.organizacja_id and o.email = 'u777@plany.example';
insert into redacta.sprawdzenia (osoba_id, id, organizacja_id, jednostka_id, wersja_id, zakres, dokument_skrot)
  select id, gen_random_uuid(), organizacja_id, jednostka_id, 'ffffffff-0000-4000-8000-000000000001', 'dokument', repeat('a', 64)
  from redacta.osoby where email = 'u777@plany.example';
select cmp_ok((redacta.konto_panelu() ->> 'sprawdzenia')::integer, '>', 0, '„Moje konto” w pomiarze liczy sprawdzenia');
select is(
  redacta.konto_panelu() -> 'zmiany',
  '[{"lista": "umowa_powierzenia", "nazwa": "Umowa powierzenia", "wersja": "9999.1", "punkty": 2}]'::jsonb,
  '„Moje konto” w pomiarze porównuje listy'
);
create temporary table plan_konta as select pg_temp.plan('konto_panelu', pg_temp.tresc('konto_panelu')) as plan;
select doesnt_match(plan, 'Seq Scan on sprawdzenia', '„Moje konto” czyta sprawdzenia z indeksu') from plan_konta;
select matches(
  plan, 'sprawdzenia_jednostka_idx on sprawdzenia s +\(cost=[^)]*\) \(actual', '„Moje konto” liczy sprawdzenia jednostki z jej indeksu'
) from plan_konta;
select doesnt_match(plan, 'never executed', 'pomiar „Mojego konta” wykonuje wszystkie gałęzie') from plan_konta;
-- JEDNORAZOWO do raportu T-94: historia osoby z licencją, treść sprzed zmiany i po niej na tych samych danych.
do $do$ begin
  perform pg_temp.plan('PRZED historia z licencją', regexp_replace(pg_temp.tresc('sprawdzenia_moje'), 'and wersja_id <> all [^\n]*', ''));
  perform pg_temp.plan('PO historia z licencją', pg_temp.tresc('sprawdzenia_moje'));
  perform pg_temp.plan('PO historia wersji 2 z licencją', pg_temp.tresc('sprawdzenia_moje_wersji_2'));
end $do$;
-- Jedyny pełny odczyt: schemat auth należy do Supabase, a konto usuwa się raz.
select isnt(
  pg_temp.plan(
    'konto_usun, dziennik Auth',
    substring(pg_temp.tresc('konto_usun', 'v_konto::text', quote_literal(md5('u777')::uuid))
      from 'delete from auth\.audit_log_entries[^;]*')
  ), null, 'kasowanie wpisów z dziennika Supabase Auth'
);

-- Czyszczenie działa też przy każdym nowym zapisie, więc nie może czytać całych tabel. Po terminie jest co setny wiersz.
insert into redacta.prosby_o_dostep (user_id, organizacja, rodzaj, zlozono)
  select md5('u' || nr)::uuid, 'Organizacja', 'firma', now() - case when nr % 100 = 0 then 100 else nr % 80 end * interval '1 day'
  from generate_series(1, 20000) as nr;
insert into redacta.zapisy_na_start (email, miejsce, strona, zgoda_wersja, token_skrot, utworzono, potwierdzono)
  select 'z' || nr || '@plany.example', 'urzad', '/', '1.0', encode(sha256(nr::text::bytea), 'hex'),
    now() - case when nr % 100 = 0 then 400 else nr % 6 end * interval '1 day',
    case when nr % 2 = 0 then now() - case when nr % 100 = 0 then 400 else nr % 6 end * interval '1 day' end
  from generate_series(1, 20000) as nr;
insert into redacta.slady_demo (adres_hmac, usunieto)
  select encode(sha256(nr::text::bytea), 'hex'), now() - case when nr % 100 = 0 then 400 else nr % 300 end * interval '1 day'
  from generate_series(1, 20000) as nr;
analyze redacta.prosby_o_dostep, redacta.zapisy_na_start, redacta.slady_demo;
select unalike(
  pg_temp.plan('czyszczenie ' || tabela, substring(pg_temp.tresc('wyczysc_przeterminowane') from 'delete from redacta\.' || tabela || '[^;]*')),
  '%Seq Scan%', 'czyszczenie używa indeksów: ' || tabela
) from (values ('prosby_o_dostep'), ('zapisy_na_start'), ('slady_demo')) as t (tabela);

select * from finish();
rollback;
