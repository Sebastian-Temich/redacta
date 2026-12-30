-- W-22/K3 i W-23/K3 na dwóch prawdziwych połączeniach: ostatnie sprawdzenie demo dostaje jeden start, konto dostaje
-- jedno demo, a prośbę rozpatruje jeden administrator. Jak w rownoczesnosc.sql, test sam po sobie sprząta.
create extension if not exists dblink with schema extensions;

begin;
select * from no_plan();

create function pg_temp.polacz(p_nazwa text) returns void language sql as $$
  select extensions.dblink_connect(p_nazwa, format(
    'host=%s port=%s dbname=%s user=postgres password=postgres',
    host(inet_server_addr()), current_setting('port'), current_database()
  ));
$$;
select pg_temp.polacz('a');
select pg_temp.polacz('b');

create temporary table sprzatanie (sql text);
-- Wydanej wersji nie usunie nawet właściciel tabeli, więc na czas sprzątania wyzwalacz jest wyłączony.
insert into sprzatanie values ($$
  begin;
  alter table redacta.wersje_list disable trigger wersje_list_niezmienne;
  do $do$
  declare
    v_klienci uuid[] := array(select organizacja_id from redacta.osoby where email like '%@demo-rownoczesnie.example');
  begin
    delete from redacta.dziennik where organizacja_id = any (v_klienci) or kto::text like 'cccccccc-0000-4000-8000-%';
    delete from redacta.uzycia_demo where organizacja_id = any (v_klienci);
    delete from redacta.osoby where organizacja_id = any (v_klienci);
    delete from redacta.licencje where organizacja_id = any (v_klienci);
    delete from redacta.jednostki where organizacja_id = any (v_klienci);
    delete from redacta.organizacje where id = any (v_klienci);
    delete from auth.users where id::text like 'cccccccc-0000-4000-8000-%';
    delete from redacta.slady_demo where adres_hmac in (repeat('c', 64), repeat('d', 64));
    delete from redacta.wersje_list where lista_id = 'lista_rownoczesna';
    delete from redacta.listy where id = 'lista_rownoczesna';
  end $do$;
  alter table redacta.wersje_list enable trigger wersje_list_niezmienne;
  commit;
$$);
-- Najpierw resztki po przerwanym przebiegu.
select extensions.dblink_exec('a', sql) from sprzatanie;
select extensions.dblink_exec('a', $$
  insert into redacta.listy (id, nazwa) values ('lista_rownoczesna', 'Lista równoczesna');
  insert into redacta.wersje_list (lista_id, numer, stan, obowiazuje_od, tresc)
    values ('lista_rownoczesna', '1.0', 'opublikowana', now() - interval '1 day', '{"punkty": [{"id": "audyt"}]}');
  insert into auth.users (id, email, encrypted_password, email_confirmed_at) values
    ('cccccccc-0000-4000-8000-000000000001', 'pierwsza@demo-rownoczesnie.example', 'x', now()),
    ('cccccccc-0000-4000-8000-000000000002', 'druga@demo-rownoczesnie.example', 'x', now()),
    ('cccccccc-0000-4000-8000-000000000003', 'admin@demo-rownoczesnie.example', 'x', now());
  insert into auth.sessions (id, user_id, created_at, aal)
    select id, id, now(), 'aal2' from auth.users where id::text like 'cccccccc-0000-4000-8000-%';
  insert into redacta.konta (user_id, imie_nazwisko)
    select id, 'Osoba Przykładowa' from auth.users where id::text like 'cccccccc-0000-4000-8000-%';
  insert into redacta.role_iskt (user_id, rola) values ('cccccccc-0000-4000-8000-000000000003', 'administrator');
$$);

-- Zaczyna transakcję jako konto o numerze p_nr.
create function pg_temp.zacznij(p_polaczenie text, p_nr integer) returns text language sql as $$
  select extensions.dblink_exec(p_polaczenie, format(
    'begin; set local role authenticated; set local request.jwt.claims = %L',
    jsonb_build_object('sub', id, 'session_id', id, 'aal', 'aal2', 'role', 'authenticated')
  )) from (select 'cccccccc-0000-4000-8000-' || lpad(p_nr::text, 12, '0') as id) k;
$$;
-- Wynik albo odmowa zapytania wysłanego na drugim połączeniu; opróżnia je i kończy transakcję.
create function pg_temp.wynik_b() returns text language plpgsql as $$
declare
  v text;
begin
  begin
    select wynik into v from extensions.dblink_get_result('b') as t (wynik text);
  exception when others then
    v := sqlstate || ' ' || sqlerrm;
  end;
  perform * from extensions.dblink_get_result('b', false) as t (wynik text);
  perform extensions.dblink_exec('b', 'commit');
  return v;
end;
$$;
create temporary table pytania (nazwa text primary key, sql text);
insert into pytania values
  ('demo', $$select redacta.demo_wlacz('{praca_zawodowa,regulamin_demo,dokumenty_fikcyjne}', '1.0', repeat('%s', 64)) ->> 'plan'$$),
  ('start', $$select redacta.sprawdzenie_start('cccccccc-0000-4000-8000-0000000001%s', 'lista_rownoczesna') -> 'demo' ->> 'wykorzystane'$$);

-- Jedno demo na konto ---------------------------------------------------------------------------------------------------
select pg_temp.zacznij('a', 1), pg_temp.zacznij('b', 1);
select is(plan, 'demo', 'pierwsze włączenie demo')
from pytania cross join lateral extensions.dblink('a', format(sql, 'c')) as t (plan text) where nazwa = 'demo';
select is(extensions.dblink_send_query('b', format(sql, 'c')), 1, 'drugie włączenie wysłane') from pytania where nazwa = 'demo';
select pg_sleep(1);
select is(extensions.dblink_is_busy('b'), 1, 'drugie włączenie czeka na pierwsze');
select extensions.dblink_exec('a', 'commit');
select is(pg_temp.wynik_b(), 'demo', 'drugie włączenie dostaje to samo demo');
select is(ile, 1, 'konto ma jedno demo') from extensions.dblink('a', $$
  select count(*)::integer from redacta.osoby where email = 'pierwsza@demo-rownoczesnie.example'
$$) as t (ile integer);

-- Ostatnie sprawdzenie ------------------------------------------------------------------------------------------------------
select pg_temp.zacznij('a', 1);
select is(wykorzystane, nr::text, 'start ' || nr)
from pytania cross join generate_series(1, 4) as nr
  cross join lateral extensions.dblink('a', format(sql, lpad(nr::text, 2, '0'))) as t (wykorzystane text) where nazwa = 'start';
select extensions.dblink_exec('a', 'commit');

select pg_temp.zacznij('a', 1), pg_temp.zacznij('b', 1);
select is(wykorzystane, '5', 'K3: pierwszy z równoczesnych startów się udaje')
from pytania cross join lateral extensions.dblink('a', format(sql, '05')) as t (wykorzystane text) where nazwa = 'start';
select is(extensions.dblink_send_query('b', format(sql, '06')), 1, 'drugi start wysłany') from pytania where nazwa = 'start';
select pg_sleep(1);
select is(extensions.dblink_is_busy('b'), 1, 'drugi start czeka na pierwszy');
select extensions.dblink_exec('a', 'commit');
select is(pg_temp.wynik_b(), 'RD403 limit_demo', 'K3: drugi start dostaje limit_demo');
select is(ile, 5, 'K3: w bazie jest 5 sprawdzeń') from extensions.dblink('a', $$
  select count(*)::integer from redacta.uzycia_demo u join redacta.osoby o on o.organizacja_id = u.organizacja_id
  where o.email = 'pierwsza@demo-rownoczesnie.example'
$$) as t (ile integer);

-- Jedna decyzja o prośbie -----------------------------------------------------------------------------------------------------
select pg_temp.zacznij('a', 2);
select wynik from extensions.dblink('a', $$select redacta.prosba_zloz('Gmina', 'samorzad', null)::text$$) as t (wynik text);
select extensions.dblink_exec('a', 'commit');
select pg_temp.zacznij('a', 3), pg_temp.zacznij('b', 3);
select wynik from extensions.dblink('a', $$
  select redacta.oczekujacy_odrzuc('cccccccc-0000-4000-8000-000000000002')::text
$$) as t (wynik text);
select is(extensions.dblink_send_query('b', $$
  select redacta.oczekujacy_przypisz('cccccccc-0000-4000-8000-000000000002', null,
    '{"nazwa": "Gmina", "typ": "samorzad", "nip": "5555555555", "jednostka": "Urząd", "stanowiska": 3}', 'iod')::text
$$), 1, 'druga decyzja wysłana');
select pg_sleep(1);
select is(extensions.dblink_is_busy('b'), 1, 'druga decyzja czeka na pierwszą');
select extensions.dblink_exec('a', 'commit');
select is(pg_temp.wynik_b(), 'RD409 juz_rozpatrzona', 'W-23/K3: druga decyzja widzi pierwszą');

select extensions.dblink_disconnect('b');
select extensions.dblink_exec('a', sql) from sprzatanie;
-- Zatwierdzone resztki psułyby następne pliki testów, np. listę oczekujących w zapisy.sql.
select is(zostalo, '', 'po teście nic nie zostaje, a ochrona wersji działa') from extensions.dblink('a', $$
  select concat_ws(', ',
    case when exists (select 1 from auth.users where email like '%@demo-rownoczesnie.example') then 'konta' end,
    case when exists (select 1 from redacta.osoby where email like '%@demo-rownoczesnie.example') then 'osoby' end,
    case when exists (select 1 from redacta.organizacje g where g.typ = 'osoba'
      and not exists (select 1 from redacta.osoby o where o.organizacja_id = g.id)) then 'klienci' end,
    case when exists (select 1 from redacta.prosby_o_dostep where user_id::text like 'cccccccc-0000-4000-8000-%') then 'prośby' end,
    case when exists (select 1 from redacta.slady_demo where adres_hmac in (repeat('c', 64), repeat('d', 64))) then 'ślady demo' end,
    case when exists (select 1 from redacta.dziennik where kto::text like 'cccccccc-0000-4000-8000-%') then 'dziennik' end,
    case when exists (select 1 from redacta.listy where id = 'lista_rownoczesna') then 'lista' end,
    case when exists (select 1 from pg_catalog.pg_trigger where tgname = 'wersje_list_niezmienne' and tgenabled <> 'O') then 'wyłączony wyzwalacz' end
  )
$$) as t (zostalo text);
select extensions.dblink_disconnect('a');

select * from finish();
rollback;
