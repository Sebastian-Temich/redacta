-- ADR-012 na dwóch prawdziwych połączeniach: równoczesne zapisy jednej grupy to jedno sprawdzenie i jedno użycie demo,
-- a spóźniona część dostaje skrót po decyzji. Jak w rownoczesnosc_demo.sql, test sam po sobie sprząta.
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
insert into sprzatanie values ($$
  begin;
  alter table redacta.wersje_list disable trigger wersje_list_niezmienne;
  do $do$
  declare
    v_klienci uuid[] := array(select organizacja_id from redacta.osoby where email like '%@grupy-rownoczesnie.example');
  begin
    delete from redacta.dziennik where organizacja_id = any (v_klienci) or kto::text like 'edededed-0000-4000-8000-%';
    delete from redacta.decyzje where osoba_id in (select id from redacta.osoby where organizacja_id = any (v_klienci));
    delete from redacta.wyniki_sprawdzen where osoba_id in (select id from redacta.osoby where organizacja_id = any (v_klienci));
    delete from redacta.sprawdzenia where organizacja_id = any (v_klienci);
    delete from redacta.uzycia_demo where organizacja_id = any (v_klienci);
    delete from redacta.osoby where organizacja_id = any (v_klienci);
    delete from redacta.licencje where organizacja_id = any (v_klienci);
    delete from redacta.jednostki where organizacja_id = any (v_klienci);
    delete from redacta.organizacje where id = any (v_klienci);
    delete from auth.users where id::text like 'edededed-0000-4000-8000-%';
    delete from redacta.slady_demo where adres_hmac = repeat('e', 64);
    delete from redacta.wersje_list where lista_id in ('przeglad_rownoczesny', 'lista_grup_rownoczesna');
    delete from redacta.listy where id in ('przeglad_rownoczesny', 'lista_grup_rownoczesna');
  end $do$;
  alter table redacta.wersje_list enable trigger wersje_list_niezmienne;
  commit;
$$);
-- Najpierw resztki po przerwanym przebiegu.
select extensions.dblink_exec('a', sql) from sprzatanie;
select extensions.dblink_exec('a', $$
  insert into redacta.listy (id, nazwa, rodzaj) values
    ('przeglad_rownoczesny', 'Przegląd równoczesny', 'ogolna'), ('lista_grup_rownoczesna', 'Lista grup', 'szczegolowa');
  insert into redacta.wersje_list (lista_id, numer, stan, obowiazuje_od, tresc)
    select id, '1.0', 'opublikowana', now() - interval '1 day', '{"punkty": [{"id": "audyt"}]}'
    from redacta.listy where id in ('przeglad_rownoczesny', 'lista_grup_rownoczesna');
  insert into auth.users (id, email, encrypted_password, email_confirmed_at) values
    ('edededed-0000-4000-8000-000000000001', 'osoba@grupy-rownoczesnie.example', 'x', now());
  insert into auth.sessions (id, user_id, created_at, aal)
    values ('edededed-0000-4000-8000-000000000001', 'edededed-0000-4000-8000-000000000001', now(), 'aal1');
  insert into redacta.konta (user_id, imie_nazwisko) values ('edededed-0000-4000-8000-000000000001', 'Osoba Przykładowa');
$$);

create function pg_temp.zacznij(p_polaczenie text) returns text language sql as $$
  select extensions.dblink_exec(p_polaczenie, format(
    'begin; set local role authenticated; set local request.jwt.claims = %L',
    jsonb_build_object('sub', id, 'session_id', id, 'aal', 'aal1', 'role', 'authenticated')
  )) from (select 'edededed-0000-4000-8000-000000000001' as id) k;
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
-- Zapis części o numerze p_id w grupie p_grupa; po udanym zapisie wynik „zapisane”.
create function pg_temp.zapis(p_id integer, p_grupa integer, p_lista text) returns text language sql as $$
  select format($sql$
    select 'zapisane' from redacta.sprawdzenie_zapisz_w_grupie('edededed-0000-4000-8000-%s', 'edededed-0000-4000-8000-%s', %L,
      '1.0', 'dokument', repeat('a', 64), '{"audyt": "brak"}')
  $sql$, lpad(p_id::text, 12, '0'), lpad(p_grupa::text, 12, '0'), p_lista);
$$;
create function pg_temp.wykonaj_a(p_sql text) returns text language sql as $$
  select wynik from extensions.dblink('a', p_sql) as t (wynik text);
$$;
-- Sprawdzenia na koncie i użycia demo.
create function pg_temp.liczniki() returns text language plpgsql as $$
declare
  v text;
begin
  perform pg_temp.zacznij('a');
  v := pg_temp.wykonaj_a($sql$
    select concat_ws(' ', redacta.konto_panelu() ->> 'sprawdzenia', redacta.konto_panelu() #>> '{dostep,demo,wykorzystane}')
  $sql$);
  perform extensions.dblink_exec('a', 'commit');
  return v;
end;
$$;

select pg_temp.zacznij('a');
select is(
  pg_temp.wykonaj_a($$
    select redacta.demo_wlacz('{praca_zawodowa,regulamin_demo,dokumenty_fikcyjne}', '1.0', repeat('e', 64)) ->> 'plan'
  $$), 'demo', 'demo włączone'
);
select extensions.dblink_exec('a', 'commit');

-- Dwie części naraz ---------------------------------------------------------------------------------------------------------
select pg_temp.zacznij('a'), pg_temp.zacznij('b');
select is(pg_temp.wykonaj_a(pg_temp.zapis(11, 10, 'przeglad_rownoczesny')), 'zapisane', 'pierwsza część');
select is(extensions.dblink_send_query('b', pg_temp.zapis(12, 10, 'lista_grup_rownoczesna')), 1, 'druga część wysłana');
select pg_sleep(1);
select is(extensions.dblink_is_busy('b'), 1, 'druga część czeka na pierwszą');
select extensions.dblink_exec('a', 'commit');
select is(pg_temp.wynik_b(), 'zapisane', 'druga część zapisana');
select is(pg_temp.liczniki(), '1 1', 'jedno sprawdzenie na koncie i jedno użycie demo');

-- To samo ponowione naraz -----------------------------------------------------------------------------------------------------
select pg_temp.zacznij('a'), pg_temp.zacznij('b');
select is(pg_temp.wykonaj_a(pg_temp.zapis(21, 20, 'przeglad_rownoczesny')), 'zapisane', 'zapis');
select is(extensions.dblink_send_query('b', pg_temp.zapis(21, 20, 'przeglad_rownoczesny')), 1, 'ponowienie wysłane');
select pg_sleep(1);
select is(extensions.dblink_is_busy('b'), 1, 'ponowienie czeka na zapis');
select extensions.dblink_exec('a', 'commit');
select is(pg_temp.wynik_b(), 'zapisane', 'ponowienie przyjęte');
select is(pg_temp.liczniki(), '2 2', 'ponowienie niczego nie dodaje');

-- Dwa przeglądy w jednej grupie naraz --------------------------------------------------------------------------------------------
select pg_temp.zacznij('a'), pg_temp.zacznij('b');
select is(pg_temp.wykonaj_a(pg_temp.zapis(31, 30, 'przeglad_rownoczesny')), 'zapisane', 'pierwszy przegląd');
select is(extensions.dblink_send_query('b', pg_temp.zapis(32, 30, 'przeglad_rownoczesny')), 1, 'drugi przegląd wysłany');
select pg_sleep(1);
select extensions.dblink_exec('a', 'commit');
select is(pg_temp.wynik_b(), 'RD409 operacja_uzyta', 'drugi przegląd w tej samej grupie odrzucony');

-- Decyzja zmieniająca tekst w trakcie zapisu drugiej części ------------------------------------------------------------------------
select pg_temp.zacznij('a'), pg_temp.zacznij('b');
select is(
  pg_temp.wykonaj_a($$
    select 'zapisana' from redacta.decyzja_zapisz('edededed-0000-4000-8000-000000000031', 'audyt', 1, 'wstawiono', null, repeat('b', 64))
  $$), 'zapisana', 'decyzja w pierwszej części'
);
select is(extensions.dblink_send_query('b', pg_temp.zapis(33, 30, 'lista_grup_rownoczesna')), 1, 'druga część wysłana');
select pg_sleep(1);
select is(extensions.dblink_is_busy('b'), 1, 'druga część czeka na decyzję');
select extensions.dblink_exec('a', 'commit');
select is(pg_temp.wynik_b(), 'zapisane', 'druga część zapisana po decyzji');
select is(
  pg_temp.wykonaj_a($$
    select string_agg(distinct left(dokument_skrot, 1), '') from redacta.sprawdzenia
    where grupa_id = 'edededed-0000-4000-8000-000000000030'
  $$), 'b', 'obie części mają skrót po decyzji'
);

-- Zapis bez grupy i grupa z tym samym identyfikatorem naraz, w obu kolejnościach --------------------------------------------------
create function pg_temp.zapis_bez_grupy(p_id integer) returns text language sql as $$
  select format($sql$
    select 'zapisane' from redacta.sprawdzenie_zapisz('edededed-0000-4000-8000-%s', 'lista_grup_rownoczesna',
      '1.0', 'dokument', repeat('a', 64), '{"audyt": "brak"}')
  $sql$, lpad(p_id::text, 12, '0'));
$$;
select pg_temp.zacznij('a'), pg_temp.zacznij('b');
select is(pg_temp.wykonaj_a(pg_temp.zapis_bez_grupy(40)), 'zapisane', 'zapis bez grupy');
select is(extensions.dblink_send_query('b', pg_temp.zapis(41, 40, 'przeglad_rownoczesny')), 1, 'grupa o tym samym id wysłana');
select pg_sleep(1);
select extensions.dblink_exec('a', 'commit');
select is(pg_temp.wynik_b(), 'RD409 operacja_uzyta', 'grupa o id zapisu bez grupy odrzucona');
select pg_temp.zacznij('a'), pg_temp.zacznij('b');
select is(pg_temp.wykonaj_a(pg_temp.zapis(51, 50, 'przeglad_rownoczesny')), 'zapisane', 'zapis w grupie');
select is(extensions.dblink_send_query('b', pg_temp.zapis_bez_grupy(50)), 1, 'zapis bez grupy o id grupy wysłany');
select pg_sleep(1);
select extensions.dblink_exec('a', 'commit');
select is(pg_temp.wynik_b(), 'RD409 operacja_uzyta', 'zapis bez grupy o id grupy odrzucony');
select is(pg_temp.liczniki(), '5 5', 'tyle sprawdzeń na koncie, ile użyć demo');

select extensions.dblink_disconnect('b');
select extensions.dblink_exec('a', sql) from sprzatanie;
select is(
  pg_temp.wykonaj_a($$
    select concat_ws(', ',
      case when exists (select 1 from auth.users where email like '%@grupy-rownoczesnie.example') then 'konta' end,
      case when exists (select 1 from redacta.osoby where email like '%@grupy-rownoczesnie.example') then 'osoby' end,
      case when exists (select 1 from redacta.sprawdzenia where grupa_id::text like 'edededed-0000-4000-8000-%') then 'sprawdzenia' end,
      case when exists (select 1 from redacta.slady_demo where adres_hmac = repeat('e', 64)) then 'ślady demo' end,
      case when exists (select 1 from redacta.dziennik where kto::text like 'edededed-0000-4000-8000-%') then 'dziennik' end,
      case when exists (select 1 from redacta.listy where id in ('przeglad_rownoczesny', 'lista_grup_rownoczesna')) then 'listy' end,
      case when exists (select 1 from pg_catalog.pg_trigger where tgname = 'wersje_list_niezmienne' and tgenabled <> 'O') then 'wyłączony wyzwalacz' end
    )
  $$), '', 'po teście nic nie zostaje, a ochrona wersji działa'
);
select extensions.dblink_disconnect('a');

select * from finish();
rollback;
