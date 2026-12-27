-- W-06/K4, K5, K8 i W-04/K7 w bazie: osoba z organizacji dostaje tylko obowiązującą wersję list ze swojej licencji.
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

insert into redacta.listy (id, nazwa) values ('lista_panelu', 'Lista panelu'), ('lista_obca', 'Lista obca');
insert into redacta.regulacje (id, nazwa, numer, zrodlo)
  values ('dddddddd-0000-4000-8000-000000000001', 'Ustawa przykładowa', '1', 'https://prawo.example');
insert into redacta.przepisy (id, regulacja_id, oznaczenie, tresc, od) values
  ('dddddddd-0000-4000-8000-000000000002', 'dddddddd-0000-4000-8000-000000000001', 'art. 1', 'Treść', '2018-05-25'),
  ('dddddddd-0000-4000-8000-000000000003', 'dddddddd-0000-4000-8000-000000000001', 'art. 2', 'Treść', '2099-01-01');
insert into redacta.wersje_list (lista_id, numer, stan, obowiazuje_od, tresc)
  select l.id, w.numer, w.stan, w.od, jsonb_build_object('nazwa', 'Lista', 'stan_prawny', '2026-01-01', 'punkty',
    jsonb_build_array(jsonb_build_object('id', 'audyt', 'pytanie', 'Pytanie', 'warunek', 'Tajny warunek', 'wzor', 'Tajny wzór',
      'przepisy', jsonb_build_array('dddddddd-0000-4000-8000-000000000002', 'dddddddd-0000-4000-8000-000000000003'))))
  from (values ('lista_panelu'), ('lista_obca')) as l (id)
  cross join (values
    ('1.0', 'opublikowana', now() - interval '2 days'), ('1.1', 'opublikowana', now() - interval '1 day'),
    ('1.2', 'opublikowana', now() + interval '1 day'), ('1.3', 'szkic', null)
  ) as w (numer, stan, od);

insert into redacta.organizacje (id, nazwa, nip, typ)
  values ('dddddddd-0000-4000-8000-000000000010', 'Gmina Panelowa', '5260001246', 'samorzad');
insert into redacta.jednostki (id, organizacja_id, nazwa)
  values ('dddddddd-0000-4000-8000-000000000011', 'dddddddd-0000-4000-8000-000000000010', 'Urząd');
insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy)
  values ('dddddddd-0000-4000-8000-000000000010', 'aktywna', current_date - 100, current_date + 100, current_date - 100,
    array['lista_panelu']);
insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan)
  values ('dddddddd-0000-4000-8000-000000000010', 'dddddddd-0000-4000-8000-000000000011', 'Ewa Próbna',
    'osoba@panel.example', 'uzytkownik', 'zaproszona');
insert into auth.users (id, email, encrypted_password, email_confirmed_at) values
  ('dddddddd-0000-4000-8000-0000000000a1', 'osoba@panel.example', 'x', now()),
  ('dddddddd-0000-4000-8000-0000000000a2', 'obcy@panel.example', 'x', now());
insert into auth.sessions (id, user_id, created_at, aal)
  select id, id, now(), 'aal1' from auth.users where email like '%@panel.example';

select pg_temp.jako('osoba@panel.example');
select is(
  redacta.listy_panelu(),
  '[{"id":"lista_panelu","nazwa":"Lista panelu","wersja":"1.1","od":{"audyt":"2099-01-01"},"reguly":
    {"nazwa":"Lista","stan_prawny":"2026-01-01","punkty":[{"id":"audyt","pytanie":"Pytanie"}]}}]'::jsonb,
  'K4, K8: obowiązująca wersja listy z licencji, bez warunku, wzoru i przepisów'
);
select is_empty('select 1 from redacta.wersje_list', 'osoba z organizacji nadal nie czyta tabeli wersji');
reset role;

update redacta.wersje_list set stan = 'wycofana' where lista_id = 'lista_panelu' and numer = '1.1';
select pg_temp.jako('osoba@panel.example');
select is(redacta.listy_panelu() -> 0 ->> 'wersja', '1.0', 'K5: po wycofaniu poprzednia opublikowana');
reset role;
update redacta.wersje_list set stan = 'wycofana' where lista_id = 'lista_panelu' and numer = '1.0';
select pg_temp.jako('osoba@panel.example');
select is(
  redacta.listy_panelu(), '[{"id":"lista_panelu","nazwa":"Lista panelu","wersja":null,"reguly":null,"od":{}}]'::jsonb,
  'po wycofaniu jedynej wersji lista zostaje bez reguł'
);

select pg_temp.jako('obcy@panel.example');
select is(redacta.listy_panelu(), '[]'::jsonb, 'konto spoza listy osób nie dostaje list');
reset role;

insert into redacta.blokady (organizacja_id, powod) values ('dddddddd-0000-4000-8000-000000000010', 'Test blokady');
select pg_temp.jako('osoba@panel.example');
select is(redacta.listy_panelu(), '[]'::jsonb, 'W-04/K7: zablokowana organizacja nie dostaje list');
reset role;
delete from redacta.blokady where organizacja_id = 'dddddddd-0000-4000-8000-000000000010';
update redacta.osoby set stan = 'cofnieta' where email = 'osoba@panel.example';
select pg_temp.jako('osoba@panel.example');
select is(redacta.listy_panelu(), '[]'::jsonb, 'W-04/K7: cofnięta osoba nie dostaje list');
reset role;

delete from auth.sessions where user_id = 'dddddddd-0000-4000-8000-0000000000a2';
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-0000000000a2","session_id":"dddddddd-0000-4000-8000-0000000000a2","aal":"aal1","role":"authenticated"}', true);
set local role authenticated;
select throws_ok('select redacta.listy_panelu()', 'RD401', null, 'bez sesji nie ma list');
reset role;

select * from finish();
rollback;
