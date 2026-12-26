-- Dwa równoczesne zapisy na ostatnie stanowisko: udaje się jeden (ADR-003).
-- Potrzebne są dwa prawdziwe połączenia, więc test zapisuje dane przez dblink i sam po sobie sprząta.
create extension if not exists dblink with schema extensions;

begin;
select * from no_plan();

-- Adres kontenera bazy, bo połączenie dblink bez hasła (127.0.0.1) jest niedozwolone dla zwykłej roli.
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
  delete from redacta.dziennik where organizacja_id = 'dddddddd-0000-4000-8000-000000000001';
  delete from redacta.zaproszenia where osoba_id in
    (select id from redacta.osoby where organizacja_id = 'dddddddd-0000-4000-8000-000000000001');
  delete from redacta.osoby where organizacja_id = 'dddddddd-0000-4000-8000-000000000001';
  delete from redacta.jednostki where organizacja_id = 'dddddddd-0000-4000-8000-000000000001';
  delete from redacta.organizacje where id = 'dddddddd-0000-4000-8000-000000000001';
  delete from auth.users where id = 'dddddddd-0000-4000-8000-000000000009';
$$);
-- Najpierw resztki po przerwanym przebiegu.
select extensions.dblink_exec('a', sql) from sprzatanie;
select extensions.dblink_exec('a', $$
  insert into auth.users (id, email, encrypted_password, email_confirmed_at)
    values ('dddddddd-0000-4000-8000-000000000009', 'rownoczesnosc@iskt.example', 'x', now());
  insert into auth.sessions (id, user_id, created_at, aal)
    values ('dddddddd-0000-4000-8000-000000000009', 'dddddddd-0000-4000-8000-000000000009', now(), 'aal2');
  insert into redacta.role_iskt (user_id, rola) values ('dddddddd-0000-4000-8000-000000000009', 'administrator');
  insert into redacta.organizacje (id, nazwa, nip, typ)
    values ('dddddddd-0000-4000-8000-000000000001', 'Równoczesność', '5555555555', 'firma');
  insert into redacta.jednostki (id, organizacja_id, nazwa, stanowiska)
    values ('dddddddd-0000-4000-8000-000000000002', 'dddddddd-0000-4000-8000-000000000001', 'Jedno stanowisko', 1);
$$);

select extensions.dblink_exec(polaczenie, $$
  begin;
  set local role authenticated;
  set local request.jwt.claims = '{"sub":"dddddddd-0000-4000-8000-000000000009","session_id":"dddddddd-0000-4000-8000-000000000009","aal":"aal2","role":"authenticated"}';
$$) from (values ('a'), ('b')) as t (polaczenie);

-- A zajmuje ostatnie stanowisko i jeszcze nie zatwierdza, B w tym czasie próbuje tego samego.
select is(stan, 'zaproszona', 'pierwszy zapis zajmuje ostatnie stanowisko') from extensions.dblink('a', $$
  select redacta.osoba_dodaj('dddddddd-0000-4000-8000-000000000002', 'Osoba A', 'a@rownoczesnosc.example', 'iod', repeat('a', 64)) ->> 'stan'
$$) as t (stan text);
select is(extensions.dblink_send_query('b', $$
  select redacta.osoba_dodaj('dddddddd-0000-4000-8000-000000000002', 'Osoba B', 'b@rownoczesnosc.example', 'iod', repeat('b', 64)) ->> 'stan'
$$), 1, 'drugi zapis wysłany');
select pg_sleep(1);
select is(extensions.dblink_is_busy('b'), 1, 'drugi zapis czeka na pierwszy');
select extensions.dblink_exec('a', 'commit');

create function pg_temp.wynik_b() returns text language plpgsql as $$
declare
  v text;
begin
  select stan into v from extensions.dblink_get_result('b') as t (stan text);
  return v;
exception when others then
  return sqlstate || ' ' || sqlerrm;
end;
$$;
select is(pg_temp.wynik_b(), 'RD409 brak_stanowisk', 'drugi zapis dostaje brak stanowisk');
select results_eq(
  $$select email from extensions.dblink('a',
    'select email from redacta.osoby where jednostka_id = ''dddddddd-0000-4000-8000-000000000002''') as t (email text)$$,
  array['a@rownoczesnosc.example'], 'w bazie jest jedna osoba'
);

-- Wynik asynchroniczny czyta się do końca, zanim połączenie przyjmie następne polecenie.
select * from extensions.dblink_get_result('b', false) as t (stan text);
select extensions.dblink_exec('b', 'rollback');

-- Zapis organizacji i dodanie osoby biorą blokady w tej samej kolejności, więc się nie zakleszczają.
select extensions.dblink_exec(polaczenie, $$
  begin;
  set local role authenticated;
  set local request.jwt.claims = '{"sub":"dddddddd-0000-4000-8000-000000000009","session_id":"dddddddd-0000-4000-8000-000000000009","aal":"aal2","role":"authenticated"}';
$$) from (values ('a'), ('b')) as t (polaczenie);
select is(id, 'dddddddd-0000-4000-8000-000000000001', 'zapis organizacji trzyma jej blokadę') from extensions.dblink('a', $$
  select redacta.organizacja_zapisz('dddddddd-0000-4000-8000-000000000001', 1, 'Równoczesność', '5555555555', 'firma', null, null)
$$) as t (id uuid);
select is(extensions.dblink_send_query('b', $$
  select redacta.osoba_dodaj('dddddddd-0000-4000-8000-000000000002', 'Osoba C', 'c@rownoczesnosc.example', 'iod', repeat('c', 64)) ->> 'stan'
$$), 1, 'dodanie osoby wysłane');
select pg_sleep(1);
select is(extensions.dblink_is_busy('b'), 1, 'dodanie osoby czeka na organizację');
create function pg_temp.zapis_jednostki() returns text language plpgsql as $$
declare
  v uuid;
begin
  select id into v from extensions.dblink('a', $sql$
    select redacta.organizacja_zapisz('dddddddd-0000-4000-8000-000000000001', 2, 'Równoczesność', '5555555555', 'firma', null,
      '[{"id":"dddddddd-0000-4000-8000-000000000002","nazwa":"Dwa stanowiska","stanowiska":2}]')
  $sql$) as t (id uuid);
  return 'ok';
exception when others then
  return sqlstate || ' ' || sqlerrm;
end;
$$;
select is(pg_temp.zapis_jednostki(), 'ok', 'zapis jednostki w tym czasie się udaje');
select extensions.dblink_exec('a', 'commit');
select is(pg_temp.wynik_b(), 'zaproszona', 'dodanie osoby udaje się po zapisie organizacji');

select extensions.dblink_disconnect('b');
select extensions.dblink_exec('a', sql) from sprzatanie;
select extensions.dblink_disconnect('a');

select * from finish();
rollback;
