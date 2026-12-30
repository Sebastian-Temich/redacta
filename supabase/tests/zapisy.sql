-- Zapisy na start (W-24, ADR-009) i czyszczenie danych po terminie (W-23/K7, W-24/K5).
begin;
select * from no_plan();

create function pg_temp.konto(p_email text, p_aal text default 'aal1') returns uuid language plpgsql as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, encrypted_password, email_confirmed_at) values (v_id, p_email, 'x', now());
  insert into auth.sessions (id, user_id, created_at, aal) values (v_id, v_id, now(), p_aal::auth.aal_level);
  insert into redacta.konta (user_id, imie_nazwisko) values (v_id, 'Osoba Przykładowa');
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
create function public.skrot(p text) returns text language sql as $$ select encode(sha256(p::bytea), 'hex') $$;
create function public.zapisz(p_email text, p_token text, p_miejsce text default 'urzad', p_organizacja text default null)
returns jsonb language sql as $$
  select redacta.zapis_przyjmij(p_email, p_organizacja, p_miejsce, true, '/cennik', '1.0', public.skrot(p_token));
$$;
grant execute on function public.skrot(text), public.zapisz(text, text, text, text) to anon, authenticated, service_role;

select pg_temp.konto('demo@osoba.example'), pg_temp.konto('bez-dostepu@osoba.example'), pg_temp.konto('admin@iskt.example', 'aal2'),
  pg_temp.konto('admin-bez-kodu@iskt.example'), pg_temp.konto('ekspert@iskt.example', 'aal2'),
  pg_temp.konto('zatwierdzajacy@iskt.example', 'aal2'), pg_temp.konto('w-organizacji@gmina.example');
insert into redacta.role_iskt (user_id, rola)
  select id, case when email like 'admin%' then 'administrator' else split_part(email, '@', 1) end
  from auth.users where email like '%@iskt.example';
insert into redacta.osoby (organizacja_id, jednostka_id, user_id, imie_nazwisko, email, rola, stan)
  select j.organizacja_id, j.id, u.id, 'Osoba Przykładowa', u.email, 'iod', 'aktywna'
  from auth.users u cross join (select * from redacta.jednostki order by id limit 1) j where u.email = 'w-organizacji@gmina.example';

-- Kto co może --------------------------------------------------------------------------------------------------------
create temporary table funkcje (dla text, nazwa text, sql text);
insert into funkcje values
  ('gosc', 'zapis', $$select zapisz('x@zapis.example', 'x')$$),
  ('gosc', 'potwierdzenie', $$select redacta.zapis_potwierdz(repeat('a', 64))$$),
  ('gosc', 'wypisanie', $$select redacta.zapis_wypisz(gen_random_uuid())$$),
  ('sesja', 'mój zapis', $$select redacta.zapis_moj()$$),
  ('sesja', 'mój zapis, dodanie', $$select redacta.zapis_moj_dodaj('konto', '1.0')$$),
  ('sesja', 'mój zapis, przygotowanie', $$select redacta.zapis_moj_przygotuj('konto', '1.0', repeat('a', 64))$$),
  ('gosc', 'mój zapis, potwierdzenie', $$select redacta.zapis_moj_potwierdz(gen_random_uuid(), 'x@zapis.example', 'konto', '1.0')$$),
  ('gosc', 'mój zapis, wycofanie', $$select redacta.zapis_moj_wycofaj(gen_random_uuid(), repeat('a', 64))$$),
  ('sesja', 'mój zapis, usunięcie', $$select redacta.zapis_moj_usun()$$),
  ('admin', 'lista', $$select redacta.zapisy_lista()$$),
  ('admin', 'pobranie', $$select redacta.zapisy_pobierz()$$),
  ('admin', 'usunięcie', $$select redacta.zapis_usun(gen_random_uuid())$$);
grant select on funkcje to anon, authenticated, service_role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok(sql, '42501', null, 'anon: ' || nazwa) from funkcje;
reset role;
set local role service_role;
select throws_ok(sql, '42501', null, 'rola systemowa: ' || nazwa) from funkcje where dla <> 'gosc';
reset role;
set local role authenticated;
select throws_ok(sql, 'RD401', 'brak_sesji', 'bez sesji: ' || nazwa) from funkcje where dla <> 'gosc';
select throws_ok('select redacta.wyczysc_przeterminowane()', '42501', null, 'czyszczenia nie da się wywołać z zewnątrz');
select pg_temp.jako('admin@iskt.example');
select throws_ok(sql, '42501', null, 'zapis gościa przyjmuje tylko API: ' || nazwa) from funkcje where dla = 'gosc';
select pg_temp.jako('demo@osoba.example');
select throws_ok(sql, 'RD403', 'brak_drugiego_skladnika', 'osoba: ' || nazwa) from funkcje where dla = 'admin';
select pg_temp.jako('admin-bez-kodu@iskt.example');
select throws_ok(sql, 'RD403', 'brak_drugiego_skladnika', 'administrator bez kodu: ' || nazwa) from funkcje where dla = 'admin';
select pg_temp.jako('ekspert@iskt.example');
select throws_ok(sql, 'RD403', 'brak_roli', 'ekspert: ' || nazwa) from funkcje where dla = 'admin';
select pg_temp.jako('zatwierdzajacy@iskt.example');
select throws_ok(sql, 'RD403', 'brak_roli', 'zatwierdzający: ' || nazwa) from funkcje where dla = 'admin';
reset role;

-- Zapis gościa ---------------------------------------------------------------------------------------------------------
set local role service_role;
select throws_ok(sql, 'RD422', kod, 'zapis, błąd pola: ' || kod) from (values
  ($$select zapisz('bez-malpy', 'x')$$, 'email'), ($$select zapisz(null, 'x')$$, 'email'),
  ($$select zapisz('x@zapis.example', 'x', 'dom')$$, 'miejsce'), ($$select zapisz('x@zapis.example', 'x', null)$$, 'miejsce'),
  ($$select zapisz('x@zapis.example', 'x', 'urzad', repeat('x', 201))$$, 'organizacja'),
  ($$select redacta.zapis_przyjmij('x@zapis.example', null, 'urzad', false, '/', '1.0', null)$$, 'niepoprawne_dane'),
  ($$select redacta.zapis_przyjmij('x@zapis.example', null, 'urzad', false, 'https://obca.example/?q=1', '1.0', skrot('x'))$$, 'niepoprawne_dane'),
  ($$select redacta.zapis_przyjmij('x@zapis.example', null, 'urzad', false, '/', null, skrot('x'))$$, 'niepoprawne_dane')
) as t (sql, kod);
select is(zapisz(' Gosc@Zapis.example ', 'pierwszy') ->> 'potwierdzony', 'false', 'nowy zapis czeka na potwierdzenie');
select is(zapisz('gosc@zapis.example', 'drugi', 'iod', ' Gmina ') ->> 'potwierdzony', 'false', 'ponowny zapis przed potwierdzeniem');
select is(redacta.zapis_potwierdz(skrot('pierwszy')), null, 'poprzedni link nie działa');
select isnt(redacta.zapis_potwierdz(skrot('drugi')), null, 'nowy link potwierdza zapis');
select isnt(redacta.zapis_potwierdz(skrot('drugi')), null, 'drugie kliknięcie daje ten sam wynik');
select is(redacta.zapis_potwierdz(skrot('nieznany')), null, 'nieznany token');
select is(zapisz('gosc@zapis.example', 'trzeci', 'firma', 'Inna') ->> 'potwierdzony', 'true', 'zapis potwierdzonego adresu');
select is(redacta.zapis_potwierdz(skrot('trzeci')), null, 'nie zmienia tokenu');
reset role;
select results_eq(
  $$select email, organizacja, miejsce, prezentacja, strona, zgoda_wersja, zgoda_kiedy, potwierdzono, token_skrot from redacta.zapisy_na_start$$,
  $$values ('gosc@zapis.example', 'Gmina', 'iod', true, '/cennik', '1.0', now(), now(), skrot('drugi'))$$,
  'jeden wiersz z danymi potwierdzonego zapisu, a token tylko jako skrót'
);

-- Zapis z konta -----------------------------------------------------------------------------------------------------------
select pg_temp.jako('bez-dostepu@osoba.example');
select throws_ok($$select redacta.zapis_moj_dodaj('konto', '1.0')$$, 'RD403', 'brak_dostepu', 'zapis z konta jest tylko dla demo');
select pg_temp.jako('w-organizacji@gmina.example');
select throws_ok($$select redacta.zapis_moj_dodaj('konto', '1.0')$$, 'RD403', 'brak_dostepu', 'osoba organizacji nie zapisuje się z konta');
select pg_temp.jako('demo@osoba.example');
select redacta.demo_wlacz('{praca_zawodowa,regulamin_demo,dokumenty_fikcyjne}', '1.0', skrot('demo'));
select is(redacta.zapis_moj(), false, 'na początku bez zapisu');
select throws_ok($$select redacta.zapis_moj_dodaj('konto', null)$$, 'RD422', 'niepoprawne_dane', 'zapis wymaga wersji zgody');
select is(redacta.zapis_moj_dodaj('konto', '1.0') ->> 'nowy', 'true', 'zapis z demo');
select is(redacta.zapis_moj_dodaj('word', '1.0') ->> 'nowy', 'false', 'drugi zapis niczego nie dodaje');
select is(redacta.zapis_moj(), true, 'zapis z konta jest od razu potwierdzony');
select throws_ok('select 1 from redacta.zapisy_na_start', '42501', null, 'tabela zapisów jest niedostępna');
select is(redacta.zapis_moj_usun(), true, 'wypisanie z konta');
select is(redacta.zapis_moj_usun(), false, 'drugie wypisanie');
select is(redacta.zapis_moj(), false, 'po wypisaniu nie ma zapisu');
reset role;
select results_eq('select email from redacta.zapisy_na_start', array['gosc@zapis.example'], 'wypisanie usuwa tylko własny wiersz');

-- „Powiadom mnie” z wysyłką poza transakcją: przygotowanie, potem potwierdzenie albo wycofanie.
select pg_temp.jako('bez-dostepu@osoba.example');
select throws_ok($$select redacta.zapis_moj_przygotuj('konto', '1.0', skrot('p'))$$, 'RD403', 'brak_dostepu', 'przygotowanie jest tylko dla demo');
select pg_temp.jako('demo@osoba.example');
select throws_ok($$select redacta.zapis_moj_przygotuj('konto', null, skrot('p'))$$, 'RD422', 'niepoprawne_dane', 'przygotowanie wymaga wersji zgody');
select set_config('t.id', redacta.zapis_moj_przygotuj('konto', '1.0', skrot('p1')) ->> 'id', true);
select is(redacta.zapis_moj(), false, 'przygotowany zapis się nie liczy');
select is(redacta.zapis_moj_przygotuj('word', '1.0', skrot('p2')), jsonb_build_object('id', current_setting('t.id'), 'nowy', true),
  'równoczesna próba dostaje ten sam wiersz');
reset role;
set local role service_role;
select redacta.zapis_moj_wycofaj(current_setting('t.id')::uuid, skrot('p1'));
select redacta.zapis_moj_wycofaj(current_setting('t.id')::uuid, skrot('nieznana'));
reset role;
select results_eq($$select wysylki from redacta.zapisy_na_start where email = 'demo@osoba.example'$$, $$values (array[skrot('p2')])$$,
  'wiersz zostaje, dopóki czeka na niego inna wiadomość');
set local role service_role;
select redacta.zapis_moj_wycofaj(current_setting('t.id')::uuid, skrot('p2'));
reset role;
select is_empty($$select 1 from redacta.zapisy_na_start where email = 'demo@osoba.example'$$, 'ostatnie wycofanie usuwa wiersz');
set local role service_role;
select is(redacta.zapis_moj_potwierdz(current_setting('t.id')::uuid, 'demo@osoba.example', 'konto', '1.0'), false, 'potwierdzenie bez wiersza');
reset role;
select is_empty($$select 1 from redacta.zapisy_na_start where email = 'demo@osoba.example'$$, 'W-24/K8: potwierdzenie nie odtwarza usuniętego zapisu');
select pg_temp.jako('demo@osoba.example');
select set_config('t.id', redacta.zapis_moj_przygotuj('konto', '1.0', skrot('p3')) ->> 'id', true);
reset role;
set local role service_role;
select is(redacta.zapis_moj_potwierdz(gen_random_uuid(), 'demo@osoba.example', 'konto', '1.0'), false, 'inny identyfikator niczego nie potwierdza');
select is(redacta.zapis_moj_potwierdz(current_setting('t.id')::uuid, 'Demo@osoba.example', 'konto', '1.0'), true, 'potwierdzenie własnego wiersza');
select redacta.zapis_moj_wycofaj(current_setting('t.id')::uuid, skrot('p3'));
select pg_temp.jako('demo@osoba.example');
select is(redacta.zapis_moj(), true, 'wycofanie nie rusza potwierdzonego zapisu');
select is(redacta.zapis_moj_przygotuj('word', '1.0', skrot('p5')) ->> 'nowy', 'false', 'potwierdzony zapis nie wymaga wiadomości');
select redacta.zapis_moj_usun();
reset role;
-- Zapis z formularza na stronie nie należy do próby.
set local role service_role;
select zapisz('demo@osoba.example', 'formularz', 'firma', 'Moja Firma');
select pg_temp.jako('demo@osoba.example');
select set_config('t.id', redacta.zapis_moj_przygotuj('konto', '1.0', skrot('p6')) ->> 'id', true);
reset role;
set local role service_role;
select redacta.zapis_moj_wycofaj(current_setting('t.id')::uuid, skrot('p6'));
reset role;
select results_eq($$select organizacja, token_skrot, wysylki from redacta.zapisy_na_start where email = 'demo@osoba.example'$$,
  $$values ('Moja Firma', skrot('formularz'), '{}'::text[])$$, 'wycofanie zostawia wcześniejszy zapis bez zmian');

-- Zapis gościa na ten sam adres przed zapisem z konta: konto go potwierdza, a stary link przestaje działać.
set local role service_role;
select zapisz('demo@osoba.example', 'gosc-demo', 'firma', 'Moja Firma');
select pg_temp.jako('demo@osoba.example');
select is(redacta.zapis_moj(), false, 'niepotwierdzony zapis się nie liczy');
select is(redacta.zapis_moj_dodaj('konto', '1.0') ->> 'nowy', 'true', 'konto potwierdza swój adres');
select lives_ok('select redacta.konto_usun()', 'usunięcie konta');
reset role;
select results_eq(
  $$select organizacja, miejsce, prezentacja, strona, token_skrot from redacta.zapisy_na_start where email = 'demo@osoba.example'$$,
  $$values (null::text, 'samodzielnie', false, 'konto', null::text)$$,
  'usunięcie konta nie usuwa zapisu, a dane z cudzego formularza w nim nie zostają'
);

-- Panel ISKT ----------------------------------------------------------------------------------------------------------------
set local role service_role;
select zapisz('niepotwierdzony@zapis.example', 'n');
select pg_temp.jako('admin@iskt.example');
select is((select array_agg(w ->> 'email' order by w ->> 'email') from jsonb_array_elements(redacta.zapisy_lista()) as w),
  array['demo@osoba.example', 'gosc@zapis.example'], 'lista ma tylko potwierdzone zapisy');
select ok(not redacta.zapisy_lista() -> 0 ? 'token_skrot', 'lista nie ma skrótu tokenu');
select is(jsonb_array_length(redacta.zapisy_pobierz()), 2, 'pobranie');
select throws_ok('select redacta.zapis_usun(gen_random_uuid())', 'RD404', 'nie_znaleziono', 'usunięcie nieznanego');
select lives_ok($$select redacta.zapis_usun((redacta.zapisy_lista() -> 0 ->> 'id')::uuid)$$, 'usunięcie');
select is(jsonb_array_length(redacta.zapisy_lista()), 1, 'usunięty zapis znika');
reset role;
select results_eq(
  $$select zdarzenie, obiekt_id, po from redacta.dziennik where zdarzenie like 'zapisy.%' order by zdarzenie$$,
  $$values ('zapisy.pobranie', null::uuid, '{"liczba": 2}'::jsonb), ('zapisy.usuniecie', null, '{"liczba": 1}')$$,
  'R6: pobranie i usunięcie są w dzienniku bez adresów'
);
set local role service_role;
select is(redacta.zapis_wypisz(gen_random_uuid()), false, 'wypisanie nieznanego zapisu');
select is(redacta.zapis_wypisz((zapisz('niepotwierdzony@zapis.example', 'n2') ->> 'id')::uuid), true, 'wypisanie z wiadomości');
reset role;
select is_empty($$select 1 from redacta.zapisy_na_start where email = 'niepotwierdzony@zapis.example'$$, 'wypisanie usuwa wiersz');

-- Czyszczenie z przesuniętym czasem ---------------------------------------------------------------------------------------------
delete from redacta.zapisy_na_start;
delete from redacta.slady_demo;
insert into redacta.zapisy_na_start (email, miejsce, strona, zgoda_wersja, token_skrot, utworzono, potwierdzono) values
  ('n-stary@zapis.example', 'iod', '/', '1.0', skrot('n-stary'), now() - interval '7 days', null),
  ('n-swiezy@zapis.example', 'iod', '/', '1.0', skrot('n-swiezy'), now() - interval '7 days' + interval '1 minute', null),
  ('p-stary@zapis.example', 'iod', '/', '1.0', skrot('p-stary'), now() - interval '13 months', now() - interval '12 months'),
  ('p-swiezy@zapis.example', 'iod', '/', '1.0', skrot('p-swiezy'), now() - interval '13 months', now() - interval '12 months' + interval '1 minute');
select pg_temp.konto('prosba-' || nazwa || '@osoba.example') from (values ('stara'), ('swieza'), ('odrzucona'), ('niedawna')) as t (nazwa);
insert into redacta.prosby_o_dostep (user_id, organizacja, rodzaj, stan, zlozono, rozpatrzono)
  select u.id, 'Gmina', 'samorzad', case when t.rozpatrzono is null then 'czeka' else 'odrzucona' end, now() - t.zlozono::interval,
    now() - t.rozpatrzono::interval
  from (values ('stara', '90 days', null), ('swieza', '89 days 23 hours', null), ('odrzucona', '100 days', '90 days'),
    ('niedawna', '100 days', '89 days')) as t (nazwa, zlozono, rozpatrzono)
  join auth.users u on u.email = 'prosba-' || t.nazwa || '@osoba.example';
insert into redacta.slady_demo (adres_hmac, user_id, usunieto) values
  (skrot('stary'), null, now() - interval '12 months'), (skrot('swiezy'), null, now() - interval '11 months'),
  (skrot('konto'), (select id from auth.users where email = 'bez-dostepu@osoba.example'), null);

-- Zanim zadziała czyszczenie, odczyt i tak pomija dane po terminie.
set local role service_role;
select is(redacta.zapis_potwierdz(skrot('n-stary')), null, 'token starszy niż 7 dni nie działa');
select pg_temp.jako('prosba-stara@osoba.example');
select is(redacta.moja_prosba(), null, 'prośba starsza niż 90 dni jest niewidoczna');
reset role;
select is(redacta.wyczysc_przeterminowane(), '{"prosby": 2, "zapisy": 2, "slady_demo": 1}'::jsonb, 'czyszczenie zwraca same liczby');
select set_eq('select email from redacta.zapisy_na_start', array['n-swiezy@zapis.example', 'p-swiezy@zapis.example'],
  'W-24/K5: znika niepotwierdzony po 7 dniach i potwierdzony po 12 miesiącach');
select set_eq($$select u.email::text from redacta.prosby_o_dostep p join auth.users u on u.id = p.user_id$$,
  array['prosba-swieza@osoba.example', 'prosba-niedawna@osoba.example'],
  'W-23/K7: prośba znika po 90 dniach od złożenia, a rozpatrzona po 90 dniach od decyzji');
select set_eq('select adres_hmac from redacta.slady_demo', array[skrot('swiezy'), skrot('konto')], 'ślad demo znika po 12 miesiącach');
select is((select count(*) from auth.users where email like 'prosba-%@osoba.example'), 4::bigint, 'W-23/K7: konta zostają');
select is(redacta.wyczysc_przeterminowane(), '{"prosby": 0, "zapisy": 0, "slady_demo": 0}'::jsonb, 'drugie czyszczenie niczego nie usuwa');

-- Bez pg_cron czyszczą odczyty list i nowe zapisy.
update redacta.zapisy_na_start set utworzono = now() - interval '8 days' where email = 'n-swiezy@zapis.example';
select pg_temp.jako('admin@iskt.example');
select lives_ok('select redacta.oczekujace()', 'odczyt listy oczekujących');
reset role;
select is_empty($$select 1 from redacta.zapisy_na_start where email = 'n-swiezy@zapis.example'$$, 'odczyt listy oczekujących czyści');
update redacta.zapisy_na_start set potwierdzono = now() - interval '13 months';
set local role service_role;
select zapisz('nowy@zapis.example', 'nowy');
reset role;
select results_eq('select email from redacta.zapisy_na_start', array['nowy@zapis.example'], 'nowy zapis czyści');
select results_eq($$select schedule::text, command::text from cron.job where jobname = 'redacta-czyszczenie'$$,
  $$values ('17 2 * * *', 'select redacta.wyczysc_przeterminowane()')$$, 'czyszczenie działa raz na dobę');

select * from finish();
rollback;
