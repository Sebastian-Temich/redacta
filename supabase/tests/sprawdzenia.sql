-- W-04/K1, K2, K4 w bazie: sprawdzenia i wzory tylko dla osoby z ważną licencją, bez pola na treść dokumentu.
begin;
select * from no_plan();

create function pg_temp.jako(p_email text) returns void language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
      'sub', u.id, 'session_id', s.id, 'aal', 'aal1', 'role', 'authenticated')::text, true)
  from auth.users u join auth.sessions s on s.user_id = u.id where u.email = p_email;
  perform set_config('role', 'authenticated', true);
end;
$$;

-- Nowa kolumna wymaga dopisania tutaj, więc pole na tekst, cytat albo nazwę pliku nie powstanie niezauważone.
select set_eq(
  $$
    select table_name || '.' || column_name from information_schema.columns
    where table_schema = 'redacta' and table_name in ('sprawdzenia', 'wyniki_sprawdzen')
  $$,
  array[
    'sprawdzenia.osoba_id', 'sprawdzenia.id', 'sprawdzenia.organizacja_id', 'sprawdzenia.jednostka_id',
    'sprawdzenia.wersja_id', 'sprawdzenia.zakres', 'sprawdzenia.dokument_skrot', 'sprawdzenia.kiedy', 'sprawdzenia.grupa_id',
    'wyniki_sprawdzen.osoba_id', 'wyniki_sprawdzen.sprawdzenie_id', 'wyniki_sprawdzen.punkt_id', 'wyniki_sprawdzen.stan'
  ],
  'tabele sprawdzeń nie mają pola na treść dokumentu'
);

insert into redacta.listy (id, nazwa) values ('lista_spr', 'Lista sprawdzeń'), ('lista_spr_obca', 'Lista obca');
insert into redacta.wersje_list (lista_id, numer, stan, obowiazuje_od, tresc)
  select l.id, '1.0', 'opublikowana', now() - interval '1 day', '{"nazwa": "Lista", "stan_prawny": "2026-01-01",
    "punkty": [{"id": "audyt", "wzor": "Tajny wzór"}, {"id": "forma"}]}'
  from (values ('lista_spr'), ('lista_spr_obca')) as l (id);
insert into redacta.organizacje (id, nazwa, nip, typ) values
  ('eeeeeeee-0000-4000-8000-000000000001', 'Gmina Sprawdzeń A', '3333333333', 'samorzad'),
  ('eeeeeeee-0000-4000-8000-000000000002', 'Gmina Sprawdzeń B', '4444444444', 'samorzad');
insert into redacta.jednostki (id, organizacja_id, nazwa)
  select id, id, 'Urząd' from redacta.organizacje where nazwa like 'Gmina Sprawdzeń _';
insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy)
  select id, 'aktywna', current_date - 100, current_date + 100, current_date - 100, array['lista_spr']
  from redacta.organizacje where nazwa like 'Gmina Sprawdzeń _';
insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan)
  select id, id, 'Osoba Przykładowa', lower(right(nazwa, 1)) || '@spr.example', 'uzytkownik', 'zaproszona'
  from redacta.organizacje where nazwa like 'Gmina Sprawdzeń _';
insert into auth.users (id, email, encrypted_password, email_confirmed_at) values
  ('eeeeeeee-0000-4000-8000-0000000000a1', 'a@spr.example', 'x', now()),
  ('eeeeeeee-0000-4000-8000-0000000000a2', 'b@spr.example', 'x', now());
insert into auth.sessions (id, user_id, created_at, aal)
  select id, id, now(), 'aal1' from auth.users where email like '%@spr.example';
select is(
  (select count(distinct klucz) from redacta.klucze_organizacji where organizacja_id::text like 'eeeeeeee%'), 2::bigint,
  'każda nowa organizacja dostaje własny klucz skrótu'
);

create temporary table zapis (tresc text);
insert into zapis values ($$select redacta.sprawdzenie_zapisz('eeeeeeee-0000-4000-8000-0000000000c1', 'lista_spr', '1.0',
  'dokument', repeat('a', 64), '{"audyt": "brak", "forma": "jest"}')$$);
grant select on zapis to authenticated;

select pg_temp.jako('b@spr.example');
select lives_ok((select tresc from zapis), 'osoba B zapisuje sprawdzenie');
select lives_ok((select tresc from zapis), 'ponowienie jest przyjęte');
select results_eq('select count(*) from redacta.sprawdzenia', array[1::bigint], 'ponowienie nie dodaje sprawdzenia');
select throws_ok(
  (select replace(tresc, '"brak"', '"jest"') from zapis), 'RD409', 'operacja_uzyta', 'inna treść pod tym samym id'
);
select throws_ok(
  (select replace(tresc, '"audyt"', '"zdanie-z-umowy"') from zapis), 'RD422', 'niepoprawne_dane', 'punkt spoza wersji listy'
);
select throws_ok(
  (select replace(tresc, 'lista_spr', 'lista_spr_obca') from zapis), 'RD403', 'lista_spoza_licencji', 'lista spoza licencji'
);
select throws_ok(
  $$insert into redacta.wyniki_sprawdzen select osoba_id, id, 'forma', 'brak' from redacta.sprawdzenia$$, '42501', null,
  'zapis tylko przez funkcję'
);
select throws_ok('select klucz from redacta.klucze_organizacji', '42501', null, 'tabela kluczy jest niedostępna');

select pg_temp.jako('a@spr.example');
select is_empty('select 1 from redacta.sprawdzenia', 'K4: osoba A nie widzi sprawdzeń B');
select is_empty('select 1 from redacta.wyniki_sprawdzen', 'K4: osoba A nie widzi wyników B');
select is(redacta.sprawdzenia_moje(), '[]'::jsonb, 'K4: historia osoby A jest pusta');
select is(redacta.wzor_punktu('lista_spr', '1.0', 'audyt'), 'Tajny wzór', 'ważna licencja daje wzór');
select is(redacta.wzor_punktu('lista_spr', '1.0', 'forma'), null, 'punkt bez wzoru');
select throws_ok($$select redacta.wzor_punktu('lista_spr', '1.0', 'nie-ma')$$, 'RD404', 'nie_znaleziono', 'nieznany punkt');
reset role;

update redacta.licencje set wazna_do = (now() at time zone 'Europe/Warsaw')::date - 14
  where organizacja_id = 'eeeeeeee-0000-4000-8000-000000000001';
select pg_temp.jako('a@spr.example');
select is(redacta.wzor_punktu('lista_spr', '1.0', 'audyt'), 'Tajny wzór', 'K1: 14 dni po terminie wzór jest');
reset role;
update redacta.licencje set wazna_do = (now() at time zone 'Europe/Warsaw')::date - 15
  where organizacja_id = 'eeeeeeee-0000-4000-8000-000000000001';
select pg_temp.jako('a@spr.example');
select throws_ok(
  $$select redacta.wzor_punktu('lista_spr', '1.0', 'audyt')$$, 'RD403', 'licencja_wygasla', 'K1, K2: 15 dni po terminie odmowa'
);
select throws_ok((select tresc from zapis), 'RD403', 'licencja_wygasla', 'R5: po wygaśnięciu nie ma zapisu');
select is(redacta.klucz_skrotu(), null, 'po wygaśnięciu nie ma klucza');
reset role;

select * from finish();
rollback;
