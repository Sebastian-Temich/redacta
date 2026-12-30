-- Prośby o dostęp i ich rozpatrzenie przez ISKT (W-22/K7, W-23, ADR-008).
begin;
select * from no_plan();

create function pg_temp.konto(p_email text, p_od interval default '0', p_aal text default 'aal1') returns uuid
language plpgsql as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, encrypted_password, email_confirmed_at) values (v_id, p_email, 'x', now() - p_od);
  insert into auth.sessions (id, user_id, created_at, aal) values (v_id, v_id, now(), p_aal::auth.aal_level);
  insert into redacta.konta (user_id, imie_nazwisko) values (v_id, 'Osoba ' || split_part(p_email, '@', 1));
  return v_id;
end;
$$;
create function pg_temp.jako(p_email text) returns void language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
      'sub', u.id, 'session_id', s.id, 'aal', s.aal, 'role', 'authenticated')::text, true)
  from auth.users u join auth.sessions s on s.user_id = u.id where u.email = p_email;
  perform set_config('role', 'authenticated', true);
end;
$$;
create function public.id_konta(p_email text) returns uuid language sql security definer as $$
  select id from auth.users where email = p_email;
$$;
create function public.demo(p_slad text) returns jsonb language sql as $$
  select redacta.demo_wlacz('{praca_zawodowa,regulamin_demo,dokumenty_fikcyjne}', '1.0', encode(sha256(p_slad::bytea), 'hex'));
$$;
create function public.nowa(p_zmiana jsonb default '{}') returns jsonb language sql as $$
  select '{"nazwa": "Nowa Gmina", "typ": "samorzad", "nip": "5555555555", "jednostka": "Urząd", "stanowiska": 3}'::jsonb || p_zmiana;
$$;
create function public.przypisz(p_email text, p_jednostka uuid, p_nowa jsonb, p_rola text default 'uzytkownik') returns jsonb
language sql as $$ select redacta.oczekujacy_przypisz(public.id_konta(p_email), p_jednostka, p_nowa, p_rola); $$;
grant execute on function public.id_konta(text), public.demo(text), public.nowa(jsonb), public.przypisz(text, uuid, jsonb, text)
  to anon, authenticated, service_role;

insert into redacta.organizacje (id, nazwa, nip, typ) values
  ('eeeeeeee-0000-4000-8000-000000000001', 'Organizacja E', '3333333333', 'firma');
insert into redacta.jednostki (id, organizacja_id, nazwa, stanowiska)
  values ('eeeeeeee-0000-4000-8000-000000000002', 'eeeeeeee-0000-4000-8000-000000000001', 'E1', 2);
insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy) values
  ('eeeeeeee-0000-4000-8000-000000000001', 'aktywna', current_date - 1, current_date + 100, current_date - 1, '{umowa_powierzenia}');
insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan) values
  ('eeeeeeee-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-000000000002', 'Osoba E', 'e@org.example', 'iod', 'zaproszona');
select pg_temp.konto(email, od::interval, aal) from (values
  ('e@org.example', '0', 'aal1'), ('prosba@osoba.example', '1 day', 'aal1'), ('demo@osoba.example', '1 day', 'aal1'),
  ('bez-wyboru@osoba.example', '5 days', 'aal1'), ('samo-demo@osoba.example', '9 days', 'aal1'),
  ('admin@iskt.example', '0', 'aal2'), ('admin-bez-kodu@iskt.example', '0', 'aal1'), ('ekspert@iskt.example', '0', 'aal2'),
  ('zatwierdzajacy@iskt.example', '0', 'aal2')
) as t (email, od, aal);
insert into redacta.role_iskt (user_id, rola)
  select id, case when email like 'admin%' then 'administrator' else split_part(email, '@', 1) end
  from auth.users where email like '%@iskt.example';

-- Złożenie prośby ---------------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok($$select redacta.prosba_zloz('Gmina', 'samorzad', null)$$, '42501', null, 'gość nie składa prośby');
reset role;
set local role service_role;
select throws_ok($$select redacta.prosba_zloz('Gmina', 'samorzad', null)$$, '42501', null, 'rola systemowa nie składa prośby');
reset role;
set local role authenticated;
select throws_ok($$select redacta.prosba_zloz('Gmina', 'samorzad', null)$$, 'RD401', 'brak_sesji', 'prośba wymaga sesji');
select pg_temp.jako('e@org.example');
select throws_ok($$select redacta.prosba_zloz('Gmina', 'samorzad', null)$$, 'RD409', 'dostep_organizacji', 'osoba organizacji nie prosi o dostęp');
select pg_temp.jako('prosba@osoba.example');
select throws_ok(sql, 'RD422', kod, 'prośba, błąd pola: ' || kod) from (values
  ($$select redacta.prosba_zloz(' x ', 'samorzad', null)$$, 'organizacja'),
  ($$select redacta.prosba_zloz(null, 'samorzad', null)$$, 'organizacja'),
  ($$select redacta.prosba_zloz(repeat('x', 201), 'samorzad', null)$$, 'organizacja'),
  ($$select redacta.prosba_zloz('Gmina', 'osoba', null)$$, 'rodzaj'),
  ($$select redacta.prosba_zloz('Gmina', null, null)$$, 'rodzaj'),
  ($$select redacta.prosba_zloz('Gmina', 'samorzad', '1234567890')$$, 'nip')
) as t (sql, kod);
select is(redacta.moja_prosba(), null, 'odmowy niczego nie zapisują');
select lives_ok($$select redacta.prosba_zloz(' Gmina Prośby ', 'samorzad', null)$$, 'prośba bez NIP');
select lives_ok($$select redacta.prosba_zloz('Organizacja E', 'firma', '333-333 33-33')$$, 'K7: poprawiona prośba');
select is(redacta.moja_prosba() - 'zlozono',
  '{"organizacja": "Organizacja E", "rodzaj": "firma", "nip": "3333333333", "stan": "czeka"}'::jsonb,
  'K7: zostaje jedna prośba z nowymi danymi, a NIP bez kresek');
select throws_ok('select 1 from redacta.prosby_o_dostep', '42501', null, 'tabela próśb jest niedostępna');
select pg_temp.jako('demo@osoba.example');
select lives_ok($$select redacta.prosba_zloz('Gmina Demo', 'samorzad', null)$$, 'druga osoba składa prośbę');
select lives_ok($$select demo('demo')$$, 'R8: czekająca osoba włącza demo');
select is(redacta.moja_prosba() ->> 'stan', 'czeka', 'R8: prośba zostaje');
select pg_temp.jako('samo-demo@osoba.example');
select lives_ok($$select demo('samo')$$, 'demo bez prośby');
reset role;
update redacta.prosby_o_dostep set zlozono = now() - interval '3 days' where user_id = id_konta('demo@osoba.example');
update redacta.prosby_o_dostep set zlozono = now() - interval '2 days' where user_id = id_konta('prosba@osoba.example');

-- Odmowy funkcji administratora ------------------------------------------------------------------------------------------
create temporary table funkcje (nazwa text, sql text);
insert into funkcje values
  ('oczekujace', 'select redacta.oczekujace()'),
  ('przypisanie', $$select redacta.oczekujacy_przypisz(id_konta('prosba@osoba.example'), 'eeeeeeee-0000-4000-8000-000000000002', null, 'uzytkownik')$$),
  ('odrzucenie', $$select redacta.oczekujacy_odrzuc(id_konta('prosba@osoba.example'))$$);
grant select on funkcje to anon, authenticated, service_role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok(sql, '42501', null, 'gość: ' || nazwa) from funkcje;
reset role;
set local role service_role;
select throws_ok(sql, '42501', null, 'rola systemowa: ' || nazwa) from funkcje;
reset role;
select pg_temp.jako('prosba@osoba.example');
select throws_ok(sql, 'RD403', 'brak_drugiego_skladnika', 'osoba z prośbą: ' || nazwa) from funkcje;
select pg_temp.jako('e@org.example');
select throws_ok(sql, 'RD403', 'brak_drugiego_skladnika', 'osoba organizacji: ' || nazwa) from funkcje;
select pg_temp.jako('admin-bez-kodu@iskt.example');
select throws_ok(sql, 'RD403', 'brak_drugiego_skladnika', 'administrator bez kodu: ' || nazwa) from funkcje;
select pg_temp.jako('ekspert@iskt.example');
select throws_ok(sql, 'RD403', 'brak_roli', 'ekspert: ' || nazwa) from funkcje;
select pg_temp.jako('zatwierdzajacy@iskt.example');
select throws_ok(sql, 'RD403', 'brak_roli', 'zatwierdzający: ' || nazwa) from funkcje;

-- Lista -----------------------------------------------------------------------------------------------------------------------
select pg_temp.jako('admin@iskt.example');
select results_eq(
  $$select w ->> 'email', (w ->> 'ma_demo')::boolean, w -> 'prosba' ->> 'organizacja_id'
    from jsonb_array_elements(redacta.oczekujace()) with ordinality as e (w, nr) order by nr$$,
  $$values ('bez-wyboru@osoba.example', false, null::text), ('demo@osoba.example', true, null),
    ('prosba@osoba.example', false, 'eeeeeeee-0000-4000-8000-000000000001')$$,
  'R2: najdłużej czekający pierwsi; samo demo i konta ISKT nie czekają, a znany NIP wskazuje klienta'
);

-- Odmowy bez śladu w bazie ---------------------------------------------------------------------------------------------------------
select throws_ok(sql, kod, tresc, 'przypisanie, odmowa: ' || opis) from (values
  ($$select przypisz('demo@osoba.example', null, null)$$, 'RD422', 'organizacja', 'bez organizacji'),
  ($$select przypisz('demo@osoba.example', 'eeeeeeee-0000-4000-8000-000000000002', nowa())$$, 'RD422', 'organizacja', 'dwie naraz'),
  ($$select przypisz('nie-ma@osoba.example', 'eeeeeeee-0000-4000-8000-000000000002', null)$$, 'RD404', 'nie_znaleziono', 'brak konta'),
  ($$select przypisz('demo@osoba.example', gen_random_uuid(), null)$$, 'RD404', 'nie_znaleziono', 'brak jednostki'),
  ($$select przypisz('e@org.example', 'eeeeeeee-0000-4000-8000-000000000002', null)$$, 'RD409', 'juz_rozpatrzona', 'ma organizację'),
  ($$select przypisz('samo-demo@osoba.example', 'eeeeeeee-0000-4000-8000-000000000002', null)$$, 'RD409', 'juz_rozpatrzona', 'nie czeka'),
  ($$select przypisz('demo@osoba.example', null, nowa())$$, 'RD409', 'brak_list', 'żadnej opublikowanej listy')
) as t (sql, kod, tresc, opis);
reset role;
insert into redacta.wersje_list (lista_id, numer, stan, obowiazuje_od, tresc) values
  ('umowa_powierzenia', '9.0', 'opublikowana', now() - interval '1 day', '{"punkty": [{"id": "audyt"}]}');
select pg_temp.jako('admin@iskt.example');
select throws_ok(sql, kod, tresc, 'nowa organizacja, odmowa: ' || opis) from (values
  ($$select przypisz('demo@osoba.example', null, nowa('{"nip": null}'))$$, 'RD422', 'nip', 'bez NIP'),
  ($$select przypisz('demo@osoba.example', null, nowa('{"nip": "3333333333"}'))$$, 'RD409', 'nip_istnieje', 'zajęty NIP'),
  ($$select przypisz('demo@osoba.example', null, nowa('{"typ": "osoba"}'))$$, 'RD422', 'typ', 'typ osoba'),
  ($$select przypisz('demo@osoba.example', null, nowa('{"jednostka": ""}'))$$, 'RD422', 'jednostka', 'bez jednostki'),
  ($$select przypisz('demo@osoba.example', null, nowa(), 'szef')$$, 'RD422', 'rola', 'nieznana rola')
) as t (sql, kod, tresc, opis);
reset role;
select is_empty($$select 1 from redacta.organizacje where nazwa = 'Nowa Gmina'$$, 'K2: błąd w połowie nie zostawia organizacji');
select is_empty($$select 1 from redacta.dziennik where zdarzenie like 'oczekujace.%'$$, 'odmowa nie zostawia wpisu');

-- Przypisanie osoby z demo do nowej organizacji -------------------------------------------------------------------------------------
select pg_temp.jako('demo@osoba.example');
select redacta.sprawdzenie_zapisz(gen_random_uuid(), 'umowa_powierzenia', '9.0', 'dokument', repeat('a', 64), '{"audyt": "brak"}');
select set_config('test.demo', redacta.moja_organizacja()::text, true);
select pg_temp.jako('admin@iskt.example');
select is(
  przypisz('demo@osoba.example', null, nowa(), 'iod') - 'osoba_id' - 'organizacja_id',
  jsonb_build_object('stan', 'probna', 'wazna_do', (now() at time zone 'Europe/Warsaw')::date + 14),
  'K1: nowa organizacja ma demo 14 dni'
);
reset role;
select results_eq(
  $$select o.typ, o.nip, l.rodzaj, l.listy, j.stanowiska, os.rola, os.stan, os.email
    from redacta.organizacje o join redacta.licencje l on l.organizacja_id = o.id
    join redacta.jednostki j on j.organizacja_id = o.id join redacta.osoby os on os.organizacja_id = o.id
    where o.nazwa = 'Nowa Gmina'$$,
  $$values ('samorzad', '5555555555', 'pokazowa', array['umowa_powierzenia'], 3, 'iod', 'aktywna', 'demo@osoba.example')$$,
  'organizacja, licencja, jednostka i osoba powstają razem'
);
select results_eq(
  $$select os.stan, os.imie_nazwisko, os.email, os.user_id, (select count(*) from redacta.uzycia_demo u where u.organizacja_id = os.organizacja_id),
      (select count(*) from redacta.sprawdzenia s where s.osoba_id = os.id)
    from redacta.osoby os where os.organizacja_id::text = current_setting('test.demo')$$,
  $$values ('usunieta', null::text, null::text, null::uuid, 1::bigint, 1::bigint)$$,
  'klient indywidualny zostaje bez danych osoby, z liczbą sprawdzeń'
);
select set_eq(
  $$select zdarzenie from redacta.dziennik where kto = id_konta('admin@iskt.example')$$,
  array['organizacja.zapis', 'jednostka.zapis', 'licencja.zapis', 'demo.koniec', 'osoba.dodanie', 'oczekujace.przypisanie'],
  'każdy krok przypisania jest w dzienniku'
);
select results_eq(
  $$select d.organizacja_id = o.id, d.po ->> 'rola', d.po ->> 'nowa_organizacja' from redacta.dziennik d
    join redacta.organizacje o on o.nazwa = 'Nowa Gmina' where d.zdarzenie = 'oczekujace.przypisanie'$$,
  $$values (true, 'iod', 'true')$$, 'wpis przypisania wskazuje organizację'
);
select pg_temp.jako('demo@osoba.example');
select is(redacta.moj_dostep() ->> 'organizacja', 'Nowa Gmina', 'K1: następne zapytanie widzi dostęp organizacji');
select is(redacta.sprawdzenie_start(gen_random_uuid(), 'umowa_powierzenia'), '{"demo": null}'::jsonb, 'następne sprawdzenie nie zużywa demo');
select is(redacta.moja_prosba() ->> 'stan', 'przypisana', 'prośba jest rozpatrzona');
select throws_ok($$select demo('demo')$$, 'RD409', 'dostep_organizacji', 'po przypisaniu demo nie wraca');
select pg_temp.jako('admin@iskt.example');
select throws_ok($$select przypisz('demo@osoba.example', 'eeeeeeee-0000-4000-8000-000000000002', null)$$,
  'RD409', 'juz_rozpatrzona', 'K3: druga decyzja');
select throws_ok($$select redacta.oczekujacy_odrzuc(id_konta('demo@osoba.example'))$$, 'RD409', 'juz_rozpatrzona', 'K3: odrzucenie po przypisaniu');

-- Istniejąca organizacja ---------------------------------------------------------------------------------------------------------------
select is(przypisz('bez-wyboru@osoba.example', 'eeeeeeee-0000-4000-8000-000000000002', null) ->> 'organizacja_id',
  'eeeeeeee-0000-4000-8000-000000000001', 'konto bez prośby dostaje miejsce w organizacji');
select throws_ok($$select przypisz('prosba@osoba.example', 'eeeeeeee-0000-4000-8000-000000000002', null)$$,
  'RD409', 'brak_stanowisk', 'brak wolnego stanowiska');
select results_eq(
  $$select rodzaj, wazna_do, wersja from redacta.licencje where organizacja_id = 'eeeeeeee-0000-4000-8000-000000000001'$$,
  $$values ('aktywna', current_date + 100, 1)$$, 'licencja istniejącej organizacji się nie zmienia'
);

-- Odrzucenie ------------------------------------------------------------------------------------------------------------------------------
select lives_ok($$select redacta.oczekujacy_odrzuc(id_konta('prosba@osoba.example'))$$, 'odrzucenie');
select throws_ok($$select redacta.oczekujacy_odrzuc(id_konta('prosba@osoba.example'))$$, 'RD409', 'juz_rozpatrzona', 'drugie odrzucenie');
select throws_ok($$select redacta.oczekujacy_odrzuc(gen_random_uuid())$$, 'RD404', 'nie_znaleziono', 'odrzucenie nieznanego konta');
select is(redacta.oczekujace(), '[]'::jsonb, 'rozpatrzeni znikają z listy');
reset role;
select results_eq($$select przed, po from redacta.dziennik where zdarzenie = 'oczekujace.odrzucenie'$$,
  $$values ('{"stan": "czeka"}'::jsonb, '{"stan": "odrzucona"}'::jsonb)$$, 'odrzucenie jest w dzienniku');
select is_empty(
  $$select 1 from redacta.dziennik where zdarzenie not like 'organizacja.%' and concat(przed, po) ~* 'example|Osoba |Gmina'$$,
  'wpisy nie mają adresów, nazwisk ani nazw z próśb'
);
select pg_temp.jako('prosba@osoba.example');
select is(redacta.moja_prosba() ->> 'stan', 'odrzucona', 'osoba widzi odmowę');
select is(redacta.moj_dostep() ->> 'stan', 'czeka', 'konto zostaje');
select lives_ok($$select redacta.prosba_zloz('Gmina Ponowna', 'samorzad', null)$$, 'po odmowie można poprosić ponownie');
select lives_ok($$select demo('prosba')$$, 'i włączyć demo');
select pg_temp.jako('admin@iskt.example');
select is(jsonb_path_query_array(redacta.oczekujace(), '$[*].email'), '["prosba@osoba.example"]'::jsonb, 'nowa prośba wraca na listę');
select lives_ok($$select redacta.oczekujacy_odrzuc(id_konta('prosba@osoba.example'))$$, 'odrzucenie osoby z demo');
select pg_temp.jako('prosba@osoba.example');
select is(redacta.moj_dostep() ->> 'plan', 'demo', 'odrzucenie nie zabiera demo');
reset role;

-- Dodanie osoby z demo z karty organizacji, bez prośby ----------------------------------------------------------------------------------------
update redacta.jednostki set stanowiska = 5 where id = 'eeeeeeee-0000-4000-8000-000000000002';
select pg_temp.jako('admin@iskt.example');
select is(
  redacta.osoba_dodaj('eeeeeeee-0000-4000-8000-000000000002', 'Samo Demo', 'samo-demo@osoba.example', 'iod', repeat('1', 64)) ->> 'stan',
  'aktywna', 'R5: dodanie osoby z demo do organizacji kończy demo'
);
select pg_temp.jako('samo-demo@osoba.example');
select is(redacta.moj_dostep() ->> 'plan', 'organizacja', 'R5: dostęp organizacji zastępuje demo');
reset role;

select * from finish();
rollback;
