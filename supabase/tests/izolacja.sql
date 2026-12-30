-- W-14/K1: osoba widzi swoje dane, a nic z danych innej organizacji. Każda tabela schematu redacta.
begin;
select * from no_plan();

-- Konto z sesją; identyfikator sesji jest taki sam jak konta.
create function pg_temp.konto(p_email text, p_aal text default 'aal1') returns uuid language plpgsql as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, encrypted_password, email_confirmed_at) values (v_id, p_email, 'x', now());
  insert into auth.sessions (id, user_id, created_at, aal) values (v_id, v_id, now(), p_aal::auth.aal_level);
  return v_id;
end;
$$;
create function pg_temp.jako(p_email text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
      'sub', u.id, 'session_id', s.id, 'aal', s.aal, 'role', 'authenticated')::text, true),
    set_config('role', 'authenticated', true)
  from auth.users u join auth.sessions s on s.user_id = u.id where u.email = p_email;
$$;

insert into redacta.organizacje (id, nazwa, nip, typ) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Organizacja A', '3333333333', 'firma'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'Organizacja B', '4444444444', 'firma');
insert into redacta.jednostki (id, organizacja_id, nazwa) values
  ('aaaaaaaa-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'A1'),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000001', 'A2'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000001', 'B1');
insert into redacta.licencje (organizacja_id) select id from redacta.organizacje where nazwa like 'Organizacja _';
insert into redacta.blokady (organizacja_id, powod)
  select id, 'powód przykładowy' from redacta.organizacje where nazwa like 'Organizacja _';
insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002', 'Osoba A', 'a@a.example', 'iod', 'zaproszona'),
  ('aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000003', 'Osoba A2', 'a2@a.example', 'iod', 'zaproszona'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002', 'Osoba B', 'b@b.example', 'iod', 'zaproszona');
insert into redacta.zaproszenia (osoba_id, token_skrot)
  select id, encode(sha256(email::bytea), 'hex') from redacta.osoby where email like '%@_.example';

select pg_temp.konto('a@a.example');
select pg_temp.konto('a2@a.example');
select pg_temp.konto('b@b.example');
select pg_temp.konto('admin@iskt.example', 'aal2');
select pg_temp.konto('admin-bez-kodu@iskt.example', 'aal1');
select pg_temp.konto('ekspert@iskt.example', 'aal2');

insert into redacta.konta (user_id, imie_nazwisko) select id, 'Osoba Przykładowa' from auth.users where encrypted_password = 'x';
insert into redacta.akceptacje_regulaminu (user_id, wersja) select id, '1' from auth.users where encrypted_password = 'x';
insert into redacta.urzadzenia (user_id, znacznik_skrot, kod_skrot)
  select id, repeat('a', 64), 'skrot' from auth.users where encrypted_password = 'x';
insert into redacta.role_iskt (user_id, rola)
  select id, case when email like 'ekspert%' then 'ekspert' else 'administrator' end
  from auth.users where email like '%@iskt.example';
insert into redacta.proby_logowania (adres_skrot, rodzaj, bledne) values (repeat('b', 64), 'haslo', 1);
insert into redacta.dziennik (kto, zdarzenie, organizacja_id)
  select null, 'test', id from redacta.organizacje where nazwa like 'Organizacja _';

insert into redacta.regulacje (id, nazwa, numer, zrodlo)
  values ('cccccccc-0000-4000-8000-000000000001', 'Ustawa przykładowa', '1', 'https://prawo.example');
insert into redacta.przepisy (regulacja_id, oznaczenie, tresc, od)
  values ('cccccccc-0000-4000-8000-000000000001', 'art. 1', 'Treść przykładowa', '2026-01-01');
insert into redacta.listy (id, nazwa) values ('lista_izolacji', 'Lista izolacji');
insert into redacta.wersje_list (id, lista_id, numer, tresc)
  values ('cccccccc-0000-4000-8000-000000000002', 'lista_izolacji', '1.0', '{"punkty":[]}');
insert into redacta.umowy_testowe (id, lista_id, nazwa, fikcyjna, tekst, oczekiwane)
  values ('cccccccc-0000-4000-8000-000000000003', 'lista_izolacji', 'Umowa przykładowa', true, 'Tekst', '{}');
insert into redacta.wyniki_testow (wersja_id, umowa_id, tresc_skrot, tekst_skrot, wyniki)
  values ('cccccccc-0000-4000-8000-000000000002', 'cccccccc-0000-4000-8000-000000000003', 'x', 'x', '{}');
insert into redacta.sprawdzenia (osoba_id, id, organizacja_id, jednostka_id, wersja_id, zakres, dokument_skrot)
  select id, id, organizacja_id, jednostka_id, 'cccccccc-0000-4000-8000-000000000002', 'dokument', repeat('d', 64)
  from redacta.osoby where email like '%@_.example';
insert into redacta.wyniki_sprawdzen (osoba_id, sprawdzenie_id, punkt_id, stan)
  select osoba_id, id, 'audyt', 'brak' from redacta.sprawdzenia;
insert into redacta.decyzje (osoba_id, sprawdzenie_id, punkt_id, numer, decyzja)
  select osoba_id, id, 'audyt', 1, 'komentarz' from redacta.sprawdzenia;

-- Co widzi rola: liczba wierszy własnych i cudzych w każdej tabeli. Kolumna wlasny mówi, czy wiersz
-- należy do osoby A (jej organizacji, jednostki albo konta).
create temporary table wlasnosc (tabela text primary key, warunek text not null);
insert into wlasnosc values
  ('organizacje', $$id = 'aaaaaaaa-0000-4000-8000-000000000001'$$),
  ('jednostki', $$id = 'aaaaaaaa-0000-4000-8000-000000000002'$$),
  ('licencje', $$organizacja_id = 'aaaaaaaa-0000-4000-8000-000000000001'$$),
  ('blokady', 'false'),
  ('osoby', 'user_id = auth.uid()'),
  ('zaproszenia', 'false'),
  ('konta', 'user_id = auth.uid()'),
  ('akceptacje_regulaminu', 'user_id = auth.uid()'),
  ('role_iskt', 'user_id = auth.uid()'),
  ('urzadzenia', 'user_id = auth.uid()'),
  ('proby_logowania', 'false'),
  ('dziennik', 'false'),
  ('regulacje', 'false'),
  ('przepisy', 'false'),
  ('listy', 'false'),
  ('wersje_list', 'false'),
  ('umowy_testowe', 'false'),
  ('wyniki_testow', 'false'),
  ('ustawienia', 'false'),
  ('klucze_organizacji', 'false'),
  ('sprawdzenia', $$osoba_id = (select id from redacta.osoby where user_id = auth.uid())$$),
  ('wyniki_sprawdzen', $$osoba_id = (select id from redacta.osoby where user_id = auth.uid())$$),
  ('decyzje', $$osoba_id = (select id from redacta.osoby where user_id = auth.uid())$$),
  ('uzycia_demo', 'false'),
  ('zgody_demo', 'false'),
  ('slady_demo', 'false'),
  ('prosby_o_dostep', 'false'),
  ('zapisy_na_start', 'false');
-- Tabele, których nie czyta żadna rola: dane wychodzą tylko przez funkcje (ADR-009).
create temporary table bez_odczytu (tabela text primary key);
insert into bez_odczytu values
  ('proby_logowania'), ('klucze_organizacji'), ('uzycia_demo'), ('zgody_demo'), ('slady_demo'), ('prosby_o_dostep'),
  ('zapisy_na_start');
grant select on bez_odczytu to authenticated;
grant select on wlasnosc to authenticated, anon;

select set_eq(
  $$select relname::text from pg_catalog.pg_class where relnamespace = 'redacta'::regnamespace and relkind in ('r', 'p')$$,
  'select tabela from wlasnosc',
  'test izolacji obejmuje każdą tabelę: nową dopisz do listy wlasnosc'
);

-- Zlicza wiersze w bieżącej roli; NULL oznacza brak uprawnień do tabeli.
create function public.test_zlicz(p_tabela text, p_warunek text) returns bigint language plpgsql as $$
declare
  v_ile bigint;
begin
  execute format('select count(*) from redacta.%I where %s', p_tabela, p_warunek) into v_ile;
  return v_ile;
exception
  when insufficient_privilege then return null;
end;
$$;
grant execute on function public.test_zlicz(text, text) to authenticated, anon;

select pg_temp.jako('a@a.example');
select is(public.test_zlicz(tabela, 'not (' || warunek || ')'),
  case when tabela in (select tabela from bez_odczytu) then null else 0 end::bigint,
  'osoba A nie widzi cudzych danych: ' || tabela) from wlasnosc;
select is(public.test_zlicz(tabela, warunek), 1::bigint, 'osoba A widzi swoje dane: ' || tabela)
from wlasnosc where warunek <> 'false' and tabela <> 'role_iskt';
select results_eq('select imie_nazwisko from redacta.osoby', array['Osoba A'], 'osoba A nie widzi kolegi z organizacji');
select throws_ok('select token_skrot from redacta.zaproszenia', '42501', null, 'skrót zaproszenia jest niedostępny');
select throws_ok('select kod_skrot from redacta.urzadzenia', '42501', null, 'skrót kodu urządzenia jest niedostępny');
select throws_ok($$update redacta.osoby set rola = 'iod'$$, '42501', null, 'osoba nie zmienia tabel bezpośrednio');
select throws_ok(
  $$insert into redacta.role_iskt (user_id, rola) values (auth.uid(), 'administrator')$$, '42501', null,
  'osoba nie nadaje sobie roli ISKT'
);
select is(redacta.stan_licencji('bbbbbbbb-0000-4000-8000-000000000001'), null, 'osoba A nie pozna stanu licencji B');
select is(redacta.moja_organizacja(), 'aaaaaaaa-0000-4000-8000-000000000001', 'moja_organizacja osoby A');
select is(redacta.moja_jednostka(), 'aaaaaaaa-0000-4000-8000-000000000002', 'moja_jednostka osoby A');
reset role;

-- Cofnięta osoba traci też odczyt danych organizacji.
update redacta.osoby set stan = 'cofnieta' where email = 'b@b.example';
select pg_temp.jako('b@b.example');
select is_empty('select 1 from redacta.organizacje', 'cofnięta osoba nie widzi organizacji');
select is_empty('select 1 from redacta.licencje', 'cofnięta osoba nie widzi licencji');
reset role;

select pg_temp.jako('admin@iskt.example');
select cmp_ok(public.test_zlicz(tabela, 'true'), '>=', 2::bigint, 'administrator widzi wszystkich klientów: ' || tabela)
from wlasnosc where tabela not in (
  'akceptacje_regulaminu', 'urzadzenia', 'regulacje', 'przepisy', 'wersje_list', 'umowy_testowe', 'wyniki_testow',
  'ustawienia', 'sprawdzenia', 'wyniki_sprawdzen', 'decyzje'
) and tabela not in (select tabela from bez_odczytu);
select is(public.test_zlicz(tabela, 'true'), null, 'administrator też nie czyta tabeli wprost: ' || tabela) from bez_odczytu;
select is(public.test_zlicz(tabela, 'true'), 0::bigint, 'administrator nie czyta treści list ani sprawdzeń: ' || tabela)
from wlasnosc where tabela in (
  'regulacje', 'przepisy', 'wersje_list', 'umowy_testowe', 'wyniki_testow', 'sprawdzenia', 'wyniki_sprawdzen', 'decyzje'
);
select is(public.test_zlicz('ustawienia', 'true'), 1::bigint, 'administrator widzi ustawienie publikacji');
select is(public.test_zlicz(tabela, 'not (' || warunek || ')'), 0::bigint, 'administrator nie widzi cudzych: ' || tabela)
from wlasnosc where tabela in ('akceptacje_regulaminu', 'urzadzenia');
select ok(redacta.ma_role_iskt('administrator') and not redacta.ma_role_iskt('ekspert'), 'ma_role_iskt rozróżnia role');
select is(redacta.stan_licencji('bbbbbbbb-0000-4000-8000-000000000001'), 'zablokowana', 'administrator zna stan licencji');
reset role;

select pg_temp.jako('admin-bez-kodu@iskt.example');
select is_empty('select 1 from redacta.organizacje', 'administrator bez drugiego składnika nie widzi klientów');
select is_empty('select 1 from redacta.dziennik', 'administrator bez drugiego składnika nie widzi dziennika');
-- Sam wpis aal2 w tokenie nie wystarcza, liczy się sesja w bazie.
select set_config('request.jwt.claims', jsonb_set(auth.jwt(), '{aal}', '"aal2"')::text, true);
select is_empty('select 1 from redacta.organizacje', 'podmieniony poziom w tokenie nic nie daje');
reset role;

select pg_temp.jako('ekspert@iskt.example');
select is_empty('select 1 from redacta.organizacje', 'ekspert nie widzi klientów');
select is_empty('select 1 from redacta.osoby', 'ekspert nie widzi osób');
select cmp_ok(public.test_zlicz(tabela, 'true'), '>=', 1::bigint, 'ekspert czyta: ' || tabela)
from wlasnosc where tabela in (
  'regulacje', 'przepisy', 'listy', 'wersje_list', 'umowy_testowe', 'wyniki_testow', 'ustawienia'
);
reset role;

-- Bez sesji w bazie (wylogowanie) administrator traci dostęp mimo ważnego tokenu.
select pg_temp.jako('admin@iskt.example');
reset role;
delete from auth.sessions where user_id = (select id from auth.users where email = 'admin@iskt.example');
set local role authenticated;
select is_empty('select 1 from redacta.organizacje', 'wylogowany administrator nie widzi klientów');
select is(redacta.sesja_aktywna(), false, 'sesja_aktywna po wylogowaniu');
reset role;

select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select is(public.test_zlicz(tabela, 'true'), null, 'anon nie widzi nic: ' || tabela) from wlasnosc;
reset role;

select * from finish();
rollback;
