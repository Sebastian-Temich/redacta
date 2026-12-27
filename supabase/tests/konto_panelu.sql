-- W-13/K1, K2, K4 w bazie: „Moje konto” oddaje liczby własnej jednostki, bez osób i bez danych innych jednostek.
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

insert into redacta.listy (id, nazwa) values ('lista_kont', 'Lista konta');
insert into redacta.wersje_list (id, lista_id, numer, stan, obowiazuje_od, tresc) values
  ('dddddddd-0000-4000-8000-0000000000b1', 'lista_kont', '1.0', 'opublikowana', now() - interval '2 days',
    '{"punkty": [{"id": "audyt", "waga": "istotny"}, {"id": "forma"}, {"id": "czas"}]}');
insert into redacta.organizacje (id, nazwa, nip, typ) values
  ('dddddddd-0000-4000-8000-000000000001', 'Gmina Kont A', '3333333333', 'samorzad'),
  ('dddddddd-0000-4000-8000-000000000002', 'Gmina Kont B', '4444444444', 'samorzad');
insert into redacta.jednostki (id, organizacja_id, nazwa) values
  ('dddddddd-0000-4000-8000-000000000001', 'dddddddd-0000-4000-8000-000000000001', 'Urząd A'),
  ('dddddddd-0000-4000-8000-000000000002', 'dddddddd-0000-4000-8000-000000000002', 'Urząd B'),
  ('dddddddd-0000-4000-8000-000000000003', 'dddddddd-0000-4000-8000-000000000001', 'Szkoła A');
insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy)
  select id, 'aktywna', current_date - 100, current_date + 100, current_date - 100, array['lista_kont']
  from redacta.organizacje where nazwa like 'Gmina Kont _';
insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan)
  select j.organizacja_id, j.id, 'Osoba ' || j.nazwa, 'kont' || right(j.id::text, 1) || '@kont.example', 'uzytkownik', 'zaproszona'
  from redacta.jednostki j where j.id::text like 'dddddddd%';
insert into auth.users (id, email, encrypted_password, email_confirmed_at)
  select ('dddddddd-0000-4000-8000-0000000000a' || n)::uuid, 'kont' || n || '@kont.example', 'x', now()
  from generate_series(1, 3) as n;
insert into auth.sessions (id, user_id, created_at, aal)
  select id, id, now(), 'aal1' from auth.users where email like '%@kont.example';
-- Po tyle sprawdzeń, ile wynosi numer osoby, i jedno sprzed początku miesiąca.
insert into redacta.sprawdzenia (osoba_id, id, organizacja_id, jednostka_id, wersja_id, zakres, dokument_skrot, kiedy)
  select o.id, gen_random_uuid(), o.organizacja_id, o.jednostka_id, 'dddddddd-0000-4000-8000-0000000000b1', 'dokument',
    repeat('a', 64), case when n = 0 then now() - interval '32 days' else now() end
  from redacta.osoby o cross join generate_series(0, 3) as n
  where o.email like '%@kont.example' and n <= substring(o.email from 5 for 1)::integer;

select pg_temp.jako('kont1@kont.example');
select is(redacta.konto_panelu() -> 'sprawdzenia', '1'::jsonb, 'K1, K4: osoba widzi liczbę swojej jednostki w tym miesiącu');
select is(redacta.konto_panelu() -> 'zmiany', '[]'::jsonb, 'bez nowej wersji nie ma zmian');
select is(redacta.konto_panelu() #>> '{dostep,jednostka}', 'Urząd A', 'własna jednostka');
select unalike(redacta.konto_panelu()::text, '%Osoba%', 'K4: bez nazwisk');
select pg_temp.jako('kont3@kont.example');
select is(redacta.konto_panelu() -> 'sprawdzenia', '3'::jsonb, 'K4: druga jednostka tej samej organizacji ma własną liczbę');
select pg_temp.jako('kont2@kont.example');
select is(redacta.konto_panelu() -> 'sprawdzenia', '2'::jsonb, 'K4: inna organizacja ma własną liczbę');
reset role;

-- Zmieniony „audyt” i usunięty „czas”.
insert into redacta.wersje_list (lista_id, numer, stan, obowiazuje_od, tresc) values
  ('lista_kont', '1.1', 'opublikowana', now() - interval '1 hour',
    '{"punkty": [{"id": "forma"}, {"waga": "krytyczny", "id": "audyt"}]}');
select pg_temp.jako('kont1@kont.example');
select is(
  redacta.konto_panelu() -> 'zmiany',
  '[{"lista": "lista_kont", "nazwa": "Lista konta", "wersja": "1.0", "punkty": 2}]'::jsonb,
  'K2: nazwa listy, wersja ostatniego sprawdzenia i 2 zmienione punkty'
);
reset role;

-- Przeniesienie do innej jednostki, a potem do innej organizacji: historia zostaje przy starej jednostce.
update redacta.osoby set jednostka_id = 'dddddddd-0000-4000-8000-000000000003' where email = 'kont1@kont.example';
select pg_temp.jako('kont1@kont.example');
select is(redacta.konto_panelu() -> 'zmiany', '[]'::jsonb, 'K4: po zmianie jednostki nie ma zmian z poprzedniej');
select is(redacta.konto_panelu() -> 'sprawdzenia', '3'::jsonb, 'K4: po zmianie jednostki liczy się nowa');
reset role;
update redacta.osoby set jednostka_id = 'dddddddd-0000-4000-8000-000000000002',
  organizacja_id = 'dddddddd-0000-4000-8000-000000000002' where email = 'kont1@kont.example';
select pg_temp.jako('kont1@kont.example');
select is(redacta.konto_panelu() -> 'zmiany', '[]'::jsonb, 'K4: po zmianie organizacji nie ma zmian z poprzedniej');
select is(redacta.konto_panelu() -> 'sprawdzenia', '2'::jsonb, 'K4: po zmianie organizacji liczy się nowa');
reset role;

update redacta.osoby set stan = 'cofnieta' where email = 'kont1@kont.example';
select pg_temp.jako('kont1@kont.example');
select is(
  redacta.konto_panelu() - 'miesiac',
  '{"dostep": {"stan": "cofniety", "plan": null, "listy": [], "wazna_do": null, "pelny_dostep_do": null,
    "organizacja": null, "jednostka": null}, "sprawdzenia": 0, "zmiany": []}'::jsonb,
  'po cofnięciu dostępu nie ma jednostki, organizacji ani liczb'
);
reset role;

select * from finish();
rollback;
