-- Równoczesna zmiana przepisu i publikacja listy, która go używa: treść przepisu w wydanej wersji się nie zmienia (R1, R2).
-- Dwa prawdziwe połączenia i sprzątanie po sobie, jak w rownoczesnosc.sql.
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
  delete from redacta.wyniki_testow where wersja_id in (select id from redacta.wersje_list where lista_id = 'rownoczesnosc');
  delete from redacta.umowy_testowe where lista_id = 'rownoczesnosc';
  delete from redacta.wersje_list where lista_id = 'rownoczesnosc';
  delete from redacta.listy where id = 'rownoczesnosc';
  delete from redacta.przepisy where regulacja_id = 'dddddddd-0000-4000-8000-000000000021';
  delete from redacta.regulacje where id = 'dddddddd-0000-4000-8000-000000000021';
  delete from redacta.dziennik where kto = 'dddddddd-0000-4000-8000-000000000029';
  delete from auth.users where id = 'dddddddd-0000-4000-8000-000000000029';
  alter table redacta.wersje_list enable trigger wersje_list_niezmienne;
  commit;
$$);
-- Najpierw resztki po przerwanym przebiegu.
select extensions.dblink_exec('a', sql) from sprzatanie;
-- Autorem szkicu jest ktoś inny, więc publikacja nie wymaga uzasadnienia.
select extensions.dblink_exec('a', $$
  insert into auth.users (id, email, encrypted_password, email_confirmed_at)
    values ('dddddddd-0000-4000-8000-000000000029', 'rownoczesnosc-listy@iskt.example', 'x', now());
  insert into auth.sessions (id, user_id, created_at, aal)
    values ('dddddddd-0000-4000-8000-000000000029', 'dddddddd-0000-4000-8000-000000000029', now(), 'aal2');
  insert into redacta.role_iskt (user_id, rola) values
    ('dddddddd-0000-4000-8000-000000000029', 'ekspert'), ('dddddddd-0000-4000-8000-000000000029', 'zatwierdzajacy');
  insert into redacta.regulacje (id, nazwa, numer, zrodlo)
    values ('dddddddd-0000-4000-8000-000000000021', 'Równoczesność', '1', 'https://prawo.example');
  insert into redacta.przepisy (id, regulacja_id, oznaczenie, tresc, od) values
    ('dddddddd-0000-4000-8000-000000000022', 'dddddddd-0000-4000-8000-000000000021', 'art. 1', 'Treść', '2026-01-01');
  insert into redacta.listy (id, nazwa) values ('rownoczesnosc', 'Równoczesność');
  insert into redacta.wersje_list (id, lista_id, numer, autorzy, tresc) values (
    'dddddddd-0000-4000-8000-000000000023', 'rownoczesnosc', '1.0', '{dddddddd-0000-4000-8000-000000000028}',
    '{"punkty":[{"id":"audyt","waga":"krytyczny","przepisy":["dddddddd-0000-4000-8000-000000000022"]}]}'
  );
  insert into redacta.umowy_testowe (id, lista_id, nazwa, fikcyjna, tekst, oczekiwane) values
    ('dddddddd-0000-4000-8000-000000000024', 'rownoczesnosc', 'Umowa przykładowa', true, 'Tekst', '{"audyt":"jest"}');
  insert into redacta.wyniki_testow (wersja_id, umowa_id, tresc_skrot, tekst_skrot, wyniki)
    select w.id, u.id, w.skrot, u.tekst_skrot, '{"audyt":"jest"}'
    from redacta.wersje_list w join redacta.umowy_testowe u on u.lista_id = w.lista_id where w.lista_id = 'rownoczesnosc';
$$);

create function pg_temp.rozpocznij() returns setof text language sql as $$
  select extensions.dblink_exec(polaczenie, $sql$
    begin;
    set local role authenticated;
    set local request.jwt.claims = '{"sub":"dddddddd-0000-4000-8000-000000000029","session_id":"dddddddd-0000-4000-8000-000000000029","aal":"aal2","role":"authenticated"}';
  $sql$) from (values ('a'), ('b')) as t (polaczenie);
$$;
create function pg_temp.wynik_b() returns text language plpgsql as $$
declare
  v text;
begin
  select w into v from extensions.dblink_get_result('b') as t (w text);
  return v;
exception when others then
  return sqlstate || ' ' || sqlerrm;
end;
$$;

-- Zmiana przepisu trwa, więc publikacja czeka na jej koniec (tu wycofanie, żeby drugi scenariusz miał te same dane).
select pg_temp.rozpocznij();
select is(id, 'dddddddd-0000-4000-8000-000000000022', 'zmiana przepisu ze szkicu') from extensions.dblink('a', $$
  select redacta.przepis_zapisz('dddddddd-0000-4000-8000-000000000022', 1, null, 'art. 1', 'Zmiana przed publikacją', '2026-01-01', null)
$$) as t (id uuid);
select is(extensions.dblink_send_query('b', $$
  select case when redacta.wersja_opublikuj('rownoczesnosc', '1.0', 1, null, null) is not null then 'opublikowana' end
$$), 1, 'publikacja wysłana');
select pg_sleep(1);
select is(extensions.dblink_is_busy('b'), 1, 'publikacja czeka na zmianę przepisu');
select extensions.dblink_exec('a', 'rollback');
select is(pg_temp.wynik_b(), 'opublikowana', 'publikacja udaje się po zakończeniu zmiany');
-- Wynik asynchroniczny czyta się do końca, zanim połączenie przyjmie następne polecenie.
select * from extensions.dblink_get_result('b', false) as t (w text);
select extensions.dblink_exec('b', 'rollback');

-- Publikacja trwa, więc zmiana przepisu czeka, a potem widzi wydaną wersję i dostaje odmowę.
select pg_temp.rozpocznij();
select is(w, 'opublikowana', 'publikacja bez zatwierdzenia') from extensions.dblink('a', $$
  select case when redacta.wersja_opublikuj('rownoczesnosc', '1.0', 1, null, null) is not null then 'opublikowana' end
$$) as t (w text);
select is(extensions.dblink_send_query('b', $$
  select redacta.przepis_zapisz('dddddddd-0000-4000-8000-000000000022', 1, null, 'art. 1', 'Zmiana po publikacji', '2026-01-01', null)::text
$$), 1, 'zmiana przepisu wysłana');
select pg_sleep(1);
select is(extensions.dblink_is_busy('b'), 1, 'zmiana przepisu czeka na publikację');
select extensions.dblink_exec('a', 'commit');
select is(pg_temp.wynik_b(), 'RD409 przepis_uzyty', 'zmiana przepisu z wydanej wersji dostaje odmowę');
select * from extensions.dblink_get_result('b', false) as t (w text);
select extensions.dblink_exec('b', 'rollback');
select results_eq(
  $$select stan, tresc from extensions.dblink('a', $sql$
    select w.stan, p.tresc from redacta.wersje_list w cross join redacta.przepisy p
    where w.lista_id = 'rownoczesnosc' and p.id = 'dddddddd-0000-4000-8000-000000000022'
  $sql$) as t (stan text, tresc text)$$,
  $$values ('opublikowana'::text, 'Treść'::text)$$, 'wydana wersja ma przepis bez zmian'
);

select extensions.dblink_disconnect('b');
select extensions.dblink_exec('a', sql) from sprzatanie;
select extensions.dblink_disconnect('a');

select * from finish();
rollback;
