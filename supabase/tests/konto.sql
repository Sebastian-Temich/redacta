-- Konto użytkownika, limit prób, urządzenia i kontrola sesji (W-02, W-03, ADR-002).
begin;
select * from no_plan();

create function pg_temp.konto(p_email text) returns uuid language plpgsql as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, encrypted_password, email_confirmed_at) values (v_id, p_email, 'x', now());
  insert into auth.sessions (id, user_id, created_at, aal) values (v_id, v_id, now(), 'aal1');
  return v_id;
end;
$$;
create function pg_temp.jako(p_email text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
      'sub', u.id, 'session_id', s.id, 'aal', s.aal, 'role', 'authenticated')::text, true),
    set_config('role', 'authenticated', true)
  from auth.users u join auth.sessions s on s.user_id = u.id where u.email = p_email;
$$;

insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000011', 'Osoba Testowa', 'osoba@gmina.example', 'iod', 'zaproszona'),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000011', 'Osoba Cofnięta', 'cofnieta@gmina.example', 'iod', 'cofnieta');

-- Rejestracja ------------------------------------------------------------------------------------------------
insert into auth.users (id, email, encrypted_password, confirmation_sent_at)
values ('cccccccc-0000-4000-8000-000000000001', 'osoba@gmina.example', 'x', now() - interval '14 minutes');
set local role service_role;
select lives_ok($$select redacta.konto_zarejestruj('cccccccc-0000-4000-8000-000000000001', ' Osoba Testowa ', '2026-12')$$, 'rejestracja');
select lives_ok($$select redacta.konto_zarejestruj('cccccccc-0000-4000-8000-000000000001', 'Osoba Testowa', '2026-12')$$, 'powtórzona rejestracja');
select lives_ok($$select redacta.konto_zarejestruj('cccccccc-0000-4000-8000-000000000009', 'Osoba Obca', '2026-12')$$,
  'zmyślony identyfikator z Supabase Auth nie daje błędu');
select ok(redacta.kod_konta_swiezy('Osoba@gmina.example'), 'kod sprzed 14 minut jest ważny');
select ok(not redacta.kod_konta_swiezy('nieznany@gmina.example'), 'nieznany adres nie ma kodu');
reset role;
select results_eq('select user_id, imie_nazwisko from redacta.konta',
  $$values ('cccccccc-0000-4000-8000-000000000001'::uuid, 'Osoba Testowa')$$, 'konto ma nazwisko');
select results_eq('select wersja, zaakceptowano from redacta.akceptacje_regulaminu', $$select '2026-12', now()$$,
  'akceptacja regulaminu ma wersję i czas');
update auth.users set confirmation_sent_at = now() - interval '15 minutes' where email = 'osoba@gmina.example';
set local role service_role;
select ok(not redacta.kod_konta_swiezy('osoba@gmina.example'), 'kod sprzed 15 minut jest nieważny');
reset role;
select is((select stan from redacta.osoby where email = 'osoba@gmina.example'), 'zaproszona', 'bez potwierdzenia nie ma dostępu');
update auth.users set email_confirmed_at = now() where email = 'osoba@gmina.example';
select results_eq($$select stan, user_id from redacta.osoby where email = 'osoba@gmina.example'$$,
  $$values ('aktywna', 'cccccccc-0000-4000-8000-000000000001'::uuid)$$, 'potwierdzony adres z listy daje dostęp');
set local role service_role;
select redacta.konto_zarejestruj('cccccccc-0000-4000-8000-000000000001', 'Podmienione Nazwisko', '2026-12');
reset role;
select is((select imie_nazwisko from redacta.konta), 'Osoba Testowa', 'ponowna rejestracja nie zmienia potwierdzonego konta');
select pg_temp.konto('cofnieta@gmina.example');
select results_eq($$select stan, user_id is not null from redacta.osoby where email = 'cofnieta@gmina.example'$$,
  $$values ('cofnieta', true)$$, 'rejestracja nie przywraca cofniętej osoby');

-- Sesja i dostęp ------------------------------------------------------------------------------------------------
insert into auth.sessions (id, user_id, created_at, aal)
values ('cccccccc-0000-4000-8000-000000000002', 'cccccccc-0000-4000-8000-000000000001', now(), 'aal1');
select pg_temp.jako('osoba@gmina.example');
select is(redacta.sesja_sprawdz(), '{"sesja":"ok","role":[],"urzadzenie":false,"drugi_skladnik":false}'::jsonb, 'sesja bez urządzenia');
select is(redacta.moj_dostep() - array['wazna_do', 'pelny_dostep_do'],
  '{"stan":"aktywna","plan":"organizacja","listy":["umowa_powierzenia"],"organizacja":"Gmina Przykładowa","jednostka":"Urząd Gminy"}'::jsonb,
  'dostęp osoby z listy');
reset role;
update auth.sessions set created_at = now() - interval '30 days' where user_id = 'cccccccc-0000-4000-8000-000000000001';
set local role authenticated;
select is(redacta.sesja_sprawdz() ->> 'sesja', 'wygasla', 'sesja sprzed 30 dni wygasła');
select throws_ok('select redacta.moj_dostep()', 'RD401', 'brak_sesji', 'wygasła sesja nie poznaje dostępu');
reset role;
update auth.sessions set created_at = now(), not_after = now() where user_id = 'cccccccc-0000-4000-8000-000000000001';
set local role authenticated;
select is(redacta.sesja_sprawdz() ->> 'sesja', 'wygasla', 'sesja zakończona przez Supabase Auth wygasła');
reset role;
update auth.sessions set not_after = null where user_id = 'cccccccc-0000-4000-8000-000000000001';
select pg_temp.konto('spoza-listy@example.com');
select pg_temp.jako('spoza-listy@example.com');
select is(redacta.moj_dostep() ->> 'stan', 'czeka', 'konto spoza listy czeka na dostęp');
reset role;

-- Limit prób -------------------------------------------------------------------------------------------------------
select is(redacta.skrot_adresu(' A@Example.com '), encode(sha256('a@example.com'), 'hex'), 'skrót adresu bez spacji i wielkich liter');
set local role service_role;
select is(redacta.proba_rozpocznij(repeat('c', 64), 'haslo'), nr <= 5, 'próba ' || nr) from generate_series(1, 6) as nr;
select ok(not redacta.proba_rozpocznij(repeat('c', 64), 'kod'), 'wstrzymanie obejmuje też kody');
select ok(redacta.proba_rozpocznij(repeat('d', 64), 'haslo'), 'inny adres nie jest wstrzymany');
reset role;
select is((select wstrzymane_do from redacta.proby_logowania where adres_skrot = repeat('c', 64)), now() + interval '15 minutes', 'przerwa trwa 15 minut');
update redacta.proby_logowania set wstrzymane_do = now() where adres_skrot = repeat('c', 64);
set local role service_role;
select is(redacta.proba_rozpocznij(repeat('c', 64), 'haslo'), nr <= 5, 'po przerwie próba ' || nr) from generate_series(1, 6) as nr;
select lives_ok($$select redacta.proba_cofnij(repeat('c', 64), 'haslo')$$, 'cofnięcie próby po awarii');
select ok(redacta.proba_rozpocznij(repeat('c', 64), 'haslo'), 'cofnięta próba znosi wstrzymanie');
select lives_ok($$select redacta.proba_udana(repeat('c', 64), 'haslo')$$, 'udana próba');
reset role;
select is_empty($$select 1 from redacta.proby_logowania where adres_skrot = repeat('c', 64)$$, 'udana próba kasuje licznik');
update redacta.proby_logowania set ostatnia = now() - interval '2 days' where adres_skrot = repeat('d', 64);
set local role service_role;
select redacta.proba_rozpocznij(repeat('e', 64), 'haslo');
reset role;
select is_empty($$select 1 from redacta.proby_logowania where adres_skrot = repeat('d', 64)$$, 'stare liczniki znikają');

-- Urządzenia -----------------------------------------------------------------------------------------------------------
select pg_temp.jako('osoba@gmina.example');
select throws_ok($$select redacta.urzadzenie_zapisz('znacznik')$$, 'RD422', 'urzadzenie', 'znacznik musi być skrótem');
select is(redacta.urzadzenie_zapisz(repeat('1', 64)), false, 'nowe urządzenie jest niepotwierdzone');
select is(redacta.urzadzenie_potwierdz(repeat('1', 64), '000000'), 'bledny_kod', 'bez wydanego kodu nie ma potwierdzenia');
select is(redacta.urzadzenie_potwierdz(repeat('1', 64), null), 'bledny_kod', 'pusty kod');
select set_config('test.kod1', redacta.urzadzenie_wydaj_kod(repeat('1', 64)), true);
select matches(current_setting('test.kod1'), '^[0-9]{6}$', 'kod ma 6 cyfr');
select set_config('test.kod2', redacta.urzadzenie_wydaj_kod(repeat('1', 64)), true);
reset role;
select isnt((select kod_skrot from redacta.urzadzenia where znacznik_skrot = repeat('1', 64)), current_setting('test.kod2'), 'baza trzyma skrót kodu');
select is((select kod_wazny_do from redacta.urzadzenia where znacznik_skrot = repeat('1', 64)), now() + interval '15 minutes', 'kod jest ważny 15 minut');
-- Dwa kolejne kody mogą się wylosować takie same, wtedy poprzedni jest zarazem nowym.
select pg_temp.jako('osoba@gmina.example');
select is(
  case when current_setting('test.kod1') = current_setting('test.kod2') then 'bledny_kod'
    else redacta.urzadzenie_potwierdz(repeat('1', 64), current_setting('test.kod1')) end,
  'bledny_kod', 'nowy kod unieważnia poprzedni'
);
reset role;
update redacta.urzadzenia set kod_wazny_do = now() where znacznik_skrot = repeat('1', 64);
delete from redacta.proby_logowania;
select pg_temp.jako('osoba@gmina.example');
select is(redacta.urzadzenie_potwierdz(repeat('1', 64), current_setting('test.kod2')), 'bledny_kod', 'kod po 15 minutach nie działa');
select set_config('test.kod3', redacta.urzadzenie_wydaj_kod(repeat('1', 64)), true);
reset role;

-- Inna osoba nie użyje tego kodu ani urządzenia.
select pg_temp.jako('spoza-listy@example.com');
select is(redacta.urzadzenie_potwierdz(repeat('1', 64), current_setting('test.kod3')), 'bledny_kod', 'cudzy kod nie działa');
select is_empty('select 1 from redacta.urzadzenia', 'cudzego urządzenia nie widać');
reset role;

select pg_temp.jako('osoba@gmina.example');
select is(redacta.urzadzenie_potwierdz(repeat('1', 64), current_setting('test.kod3')), 'ok', 'poprawny kod potwierdza urządzenie');
select is(redacta.urzadzenie_zapisz(repeat('1', 64)), true, 'urządzenie jest potwierdzone');
select is(redacta.sesja_sprawdz(repeat('1', 64)) -> 'urzadzenie', 'true'::jsonb, 'kontrola sesji widzi urządzenie');
select is(redacta.sesja_sprawdz(repeat('2', 64)) -> 'urzadzenie', 'false'::jsonb, 'inne urządzenie wymaga kodu');
select throws_ok($$select redacta.urzadzenie_wydaj_kod(repeat('1', 64))$$, 'RD409', 'urzadzenie_potwierdzone', 'potwierdzone nie dostaje kodu');
select is(redacta.urzadzenie_potwierdz(repeat('1', 64), current_setting('test.kod3')), 'bledny_kod', 'kod działa raz');
select redacta.urzadzenie_potwierdz(repeat('2', 64), 'x') from generate_series(1, 4);
select is(redacta.urzadzenie_potwierdz(repeat('2', 64), 'x'), 'za_duzo_prob', 'pięć błędnych kodów wstrzymuje próby');
select throws_ok($$select redacta.urzadzenie_wydaj_kod(repeat('2', 64))$$, 'RD429', 'za_duzo_prob', 'w czasie przerwy nie ma nowego kodu');
reset role;

-- Zmiana hasła i usunięcie konta --------------------------------------------------------------------------------------------
insert into auth.sessions (id, user_id, created_at, aal) values (gen_random_uuid(), 'cccccccc-0000-4000-8000-000000000001', now(), 'aal1');
update auth.users set encrypted_password = 'y' where id = 'cccccccc-0000-4000-8000-000000000001';
select is_empty($$select 1 from auth.sessions where user_id = 'cccccccc-0000-4000-8000-000000000001'$$, 'zmiana hasła kończy obie sesje');
select isnt_empty($$select 1 from auth.sessions where user_id <> 'cccccccc-0000-4000-8000-000000000001'$$, 'sesje innych osób zostają');
select throws_ok($$set local role authenticated; select redacta.konto_usun()$$, 'RD401', 'brak_sesji', 'usunięcie konta wymaga sesji');
reset role;

insert into auth.sessions (id, user_id, created_at, aal)
values ('cccccccc-0000-4000-8000-000000000003', 'cccccccc-0000-4000-8000-000000000001', now(), 'aal1');
insert into auth.audit_log_entries (id, payload) values
  (gen_random_uuid(), '{"actor_id":"cccccccc-0000-4000-8000-000000000001","actor_username":"osoba@gmina.example"}');
insert into redacta.dziennik (kto, zdarzenie) values ('cccccccc-0000-4000-8000-000000000001', 'test');
select set_config('test.osoba', (select id::text from redacta.osoby where email = 'osoba@gmina.example'), true);
select pg_temp.jako('osoba@gmina.example');
select lives_ok('select redacta.konto_usun()', 'usunięcie konta');
reset role;
select results_eq(
  $$select stan, imie_nazwisko, email, user_id, jednostka_id from redacta.osoby where id = current_setting('test.osoba')::uuid$$,
  $$values ('usunieta', null::text, null::text, null::uuid, '00000000-0000-4000-8000-000000000011'::uuid)$$,
  'W-02/K6: do statystyk zostaje jednostka, bez nazwiska i adresu'
);
select is_empty(
  $$
    select 1 from auth.users where email = 'osoba@gmina.example'
    union all select 1 from redacta.osoby where email = 'osoba@gmina.example' or imie_nazwisko = 'Osoba Testowa'
    union all select 1 from redacta.konta where imie_nazwisko = 'Osoba Testowa'
    union all select 1 from redacta.urzadzenia where user_id = 'cccccccc-0000-4000-8000-000000000001'
    union all select 1 from redacta.akceptacje_regulaminu
    union all select 1 from redacta.proby_logowania where adres_skrot = redacta.skrot_adresu('osoba@gmina.example')
    union all select 1 from auth.audit_log_entries where payload::text like '%osoba@gmina.example%'
    union all select 1 from redacta.dziennik d
      where d::text like '%osoba@gmina.example%' or d::text like '%cccccccc-0000-4000-8000-000000000001%'
  $$,
  'po usunięciu konta nie ma adresu, nazwiska ani identyfikatora konta'
);
select is((select count(*) from redacta.dziennik where zdarzenie = 'konto.usuniecie' and obiekt_id = current_setting('test.osoba')::uuid),
  1::bigint, 'usunięcie konta jest w dzienniku bez autora');

-- Ostatni administrator nie usuwa swojego konta.
insert into redacta.role_iskt (user_id, rola) select id, 'administrator' from auth.users where email = 'spoza-listy@example.com';
select pg_temp.jako('spoza-listy@example.com');
select throws_ok('select redacta.konto_usun()', 'RD409', 'ostatni_administrator', 'ostatni administrator nie usuwa konta');
reset role;

select * from finish();
rollback;
