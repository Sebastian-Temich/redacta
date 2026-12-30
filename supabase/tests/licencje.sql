-- Stan licencji oraz zapis organizacji, jednostek, licencji i blokady (W-04, W-05).
begin;
select * from no_plan();

create function pg_temp.konto(p_email text, p_aal text) returns uuid language plpgsql as $$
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
create function public.dzis() returns date language sql as $$ select (now() at time zone 'Europe/Warsaw')::date $$;
-- Zapis licencji organizacji testowej z jej bieżącą wersją.
create function public.zapisz(p_rodzaj text, p_od date, p_do date, p_umowa date, p_listy text[] default '{umowa_powierzenia}')
returns void language sql as $$
  select redacta.licencja_zapisz(current_setting('test.org')::uuid,
    (select wersja from redacta.licencje where organizacja_id = current_setting('test.org')::uuid),
    p_rodzaj, p_od, p_do, p_umowa, p_listy);
$$;
grant execute on function public.dzis(), public.zapisz(text, date, date, date, text[]) to authenticated;

-- Granice stanu ----------------------------------------------------------------------------------------
select is(redacta.licz_stan(rodzaj, '2026-01-01', koniec::date, false, teraz::timestamptz), stan, opis)
from (values
  ('aktywna', '2026-06-30', '2026-06-30 12:00+02', 'aktywna', 'ostatni dzień'),
  ('aktywna', '2026-06-30', '2026-06-30 23:59:59+02', 'aktywna', 'sekunda przed północą w Warszawie latem'),
  ('aktywna', '2026-06-30', '2026-07-01 00:00:00+02', 'zalegla_platnosc', 'północ w Warszawie latem'),
  ('aktywna', '2026-06-30', '2026-07-14 23:59:59+02', 'zalegla_platnosc', 'dzień 14 po terminie'),
  ('aktywna', '2026-06-30', '2026-07-15 00:00:00+02', 'wygasla', 'dzień 15 po terminie'),
  ('aktywna', '2026-12-31', '2026-12-31 22:59:59+00', 'aktywna', 'sekunda przed północą w Warszawie zimą'),
  ('aktywna', '2026-12-31', '2026-12-31 23:00:00+00', 'zalegla_platnosc', 'północ w Warszawie zimą'),
  ('aktywna', '2026-03-28', '2026-03-28 22:59:59+00', 'aktywna', 'noc przed zmianą czasu na letni'),
  ('aktywna', '2026-03-28', '2026-03-28 23:00:00+00', 'zalegla_platnosc', 'północ przed zmianą czasu na letni'),
  ('aktywna', '2026-03-29', '2026-03-29 21:59:59+00', 'aktywna', 'dzień zmiany czasu na letni ma 23 godziny'),
  ('aktywna', '2026-03-29', '2026-03-29 22:00:00+00', 'zalegla_platnosc', 'północ po zmianie czasu na letni'),
  ('aktywna', '2026-10-25', '2026-10-25 22:59:59+00', 'aktywna', 'dzień zmiany czasu na zimowy ma 25 godzin'),
  ('aktywna', '2026-10-25', '2026-10-25 23:00:00+00', 'zalegla_platnosc', 'północ po zmianie czasu na zimowy'),
  ('pokazowa', '2026-01-14', '2026-01-14 23:59:59+01', 'probna', 'W-04/K8: ostatni dzień dostępu pokazowego'),
  ('pokazowa', '2026-01-14', '2026-01-15 00:00:00+01', 'wygasla', 'W-04/K8: dostęp pokazowy wygasa bez 14 dni'),
  ('aktywna', '2026-06-30', '2025-12-31 23:59:59+01', 'szkic', 'przed pierwszym dniem licencja nie daje dostępu'),
  ('szkic', '2026-06-30', '2026-06-01 12:00+02', 'szkic', 'szkic z datami nie daje dostępu')
) as t (rodzaj, koniec, teraz, stan, opis);
select is(redacta.licz_stan('aktywna', '2026-01-01', '2026-06-30', true, '2026-02-01'), 'zablokowana', 'blokada wygrywa');

-- Pola ---------------------------------------------------------------------------------------------------
select is(redacta.nip_poprawny(nip), wynik, 'NIP ' || coalesce(nip, 'pusty')) from (values
  ('1234563218', true), ('1111111111', true), ('1234563219', false), ('0000000000', false), ('123456321', false),
  ('123456321a', false), (null, false)
) as t (nip, wynik);
select is(redacta.email_poprawny(email), wynik, 'e-mail ' || email) from (values
  ('a@example.com', true), ('A@example.com', false), ('a@example', false), ('a b@example.com', false),
  (repeat('a', 250) || '@b.pl', false)
) as t (email, wynik);
select ok(redacta.listy_poprawne(array['umowa_powierzenia']) and redacta.listy_poprawne('{}'), 'poprawne listy');
select ok(not redacta.listy_poprawne(listy::text[]), 'niepoprawne listy ' || listy)
from (values ('{Umowa}'), ('{a_b,a_b}'), ('{NULL}'), ('{"a b"}')) as t (listy);

-- Organizacja i jednostki ---------------------------------------------------------------------------------
select pg_temp.konto('admin@iskt.example', 'aal2');
select pg_temp.konto('admin-bez-kodu@iskt.example', 'aal1');
select pg_temp.konto('ekspert@iskt.example', 'aal2');
insert into redacta.role_iskt (user_id, rola)
  select id, case when email like 'ekspert%' then 'ekspert' else 'administrator' end
  from auth.users where email like '%@iskt.example';

-- Każda operacja administracyjna odmawia bez roli i bez drugiego składnika (W-05/K5, K7).
create temporary table operacje (sql text);
grant select on operacje to authenticated;
insert into operacje values
  ($$select redacta.organizacja_zapisz(null, null, 'Firma', '1234563218', 'firma', null, '[{"nazwa":"J1"}]')$$),
  ($$select redacta.licencja_zapisz(gen_random_uuid(), 1, 'szkic', null, null, null, null)$$),
  ($$select redacta.licencja_zablokuj(gen_random_uuid(), 'powód')$$),
  ($$select redacta.licencja_odblokuj(gen_random_uuid())$$),
  ($$select redacta.osoba_dodaj(gen_random_uuid(), 'Osoba', 'o@example.com', 'iod', repeat('a', 64))$$),
  ($$select redacta.osoba_cofnij(gen_random_uuid())$$),
  ($$select redacta.osoba_przywroc(gen_random_uuid())$$),
  ($$select redacta.osoba_zmien(gen_random_uuid(), gen_random_uuid(), 'iod')$$),
  ($$select redacta.zaproszenie_ponow(gen_random_uuid(), repeat('a', 64))$$),
  ($$select redacta.zaproszenie_wynik(gen_random_uuid(), true)$$),
  ($$select redacta.iskt_ustaw_role(gen_random_uuid(), null, '{ekspert}')$$);
select pg_temp.jako('ekspert@iskt.example');
select throws_ok(sql, 'RD403', 'brak_roli', 'ekspert: ' || sql) from operacje;
reset role;
select pg_temp.jako('admin-bez-kodu@iskt.example');
select throws_ok(sql, 'RD403', 'brak_drugiego_skladnika', 'bez drugiego składnika: ' || sql) from operacje;
reset role;

select pg_temp.jako('admin@iskt.example');
select throws_ok(sql, 'RD422', kod, 'nowa organizacja, błąd pola: ' || kod) from (values
  ($$select redacta.organizacja_zapisz(null, null, ' x ', '1234563218', 'firma', null, '[{"nazwa":"J1"}]')$$, 'nazwa'),
  ($$select redacta.organizacja_zapisz(null, null, 'Firma', '1234563219', 'firma', null, '[{"nazwa":"J1"}]')$$, 'nip'),
  ($$select redacta.organizacja_zapisz(null, null, 'Firma', '1234563218', 'fundacja', null, '[{"nazwa":"J1"}]')$$, 'typ'),
  ($$select redacta.organizacja_zapisz(null, null, 'Firma', '1234563218', 'firma', null, '[]')$$, 'jednostka'),
  ($$select redacta.organizacja_zapisz(null, null, 'Firma', '1234563218', 'firma', null, '[{"nazwa":"J"}]')$$, 'jednostka'),
  ($$select redacta.organizacja_zapisz(null, null, 'Firma', '1234563218', 'firma', null, '[{"nazwa":"J1","stanowiska":0}]')$$, 'stanowiska'),
  ($$select redacta.organizacja_zapisz(null, null, 'Firma', '1234563218', 'firma', null, '[{"nazwa":"J1","stanowiska":"x"}]')$$, 'stanowiska'),
  ($$select redacta.organizacja_zapisz(null, null, 'Firma', '1234563218', 'firma', '{"kontakt_email":"x"}', '[{"nazwa":"J1"}]')$$, 'kontakt')
) as t (sql, kod);
select is_empty($$select 1 from redacta.organizacje where nip = '1234563218'$$, 'po błędzie nic nie zostaje');

select lives_ok(
  $$select redacta.organizacja_zapisz(null, null, ' Firma Testowa ', '1234563218', 'firma',
    '{"kontakt_nazwa":"Osoba Kontaktowa","kontakt_email":"K@example.com"}', '[{"nazwa":"J1"},{"nazwa":"J2","stanowiska":5}]')$$,
  'nowa organizacja'
);
select results_eq(
  $$select o.nazwa, o.kontakt_email, o.wersja, l.rodzaj, redacta.stan_licencji(o.id)
    from redacta.organizacje o join redacta.licencje l on l.organizacja_id = o.id where o.nip = '1234563218'$$,
  $$values ('Firma Testowa', 'k@example.com', 1, 'szkic', 'szkic')$$,
  'W-05/K2: organizacja powstaje jako szkic bez dostępu'
);
select results_eq(
  $$select nazwa, stanowiska from redacta.jednostki
    where organizacja_id = (select id from redacta.organizacje where nip = '1234563218') order by nazwa$$,
  $$values ('J1', 3), ('J2', 5)$$, 'jednostka ma domyślnie 3 stanowiska'
);
select throws_ok(
  $$select redacta.organizacja_zapisz(null, null, 'Inna', '1234563218', 'firma', null, '[{"nazwa":"J1"}]')$$,
  'RD409', 'nip_istnieje', 'NIP jest unikalny'
);

-- Do końca pliku: identyfikatory organizacji i jednostki J1.
select set_config('test.org', (select id::text from redacta.organizacje where nip = '1234563218'), true);
select set_config('test.j1', (select id::text from redacta.jednostki
  where organizacja_id = current_setting('test.org')::uuid and nazwa = 'J1'), true);

select throws_ok(
  $$select redacta.organizacja_zapisz(current_setting('test.org')::uuid, 1, 'Firma Testowa', '1234563218', 'firma', null, '[{"nazwa":"j1"}]')$$,
  'RD409', 'jednostka_istnieje', 'nazwa jednostki jest unikalna w organizacji bez względu na wielkość liter'
);
select lives_ok(
  $$select redacta.organizacja_zapisz(current_setting('test.org')::uuid, 1, 'Firma Testowa', '1234563218', 'firma', null,
    jsonb_build_array(jsonb_build_object('id', current_setting('test.j1'), 'nazwa', 'J1', 'stanowiska', 5)))$$,
  'zmiana stanowisk z 3 na 5'
);
select results_eq(
  $$select d.kto, d.kiedy, (d.przed ->> 'stanowiska')::int, (d.po ->> 'stanowiska')::int from redacta.dziennik d
    where d.zdarzenie = 'jednostka.zapis' and d.obiekt_id = current_setting('test.j1')::uuid and d.przed is not null$$,
  $$select auth.uid(), now(), 3, 5$$,
  'W-05/K6: dziennik ma autora, czas i obie wartości'
);
select throws_ok(
  $$select redacta.organizacja_zapisz(current_setting('test.org')::uuid, 1, 'Firma Testowa', '1234563218', 'firma', null, null)$$,
  'RD409', 'konflikt_wersji', 'drugi administrator ze starą wersją dostaje konflikt'
);
select throws_ok(
  $$select redacta.organizacja_zapisz(current_setting('test.org')::uuid, 2, 'Firma Testowa', '1234563218', 'firma', null,
    '[{"id":"00000000-0000-4000-8000-000000000011","nazwa":"Cudza"}]')$$,
  'RD404', 'nie_znaleziono', 'nie da się zmienić jednostki innej organizacji'
);

-- Licencja -------------------------------------------------------------------------------------------------
select throws_ok(sql, 'RD422', kod, 'licencja, odmowa: ' || kod) from (values
  ($$select public.zapisz('aktywna', public.dzis(), public.dzis() + 365, null)$$, 'brak_umowy'),
  ($$select public.zapisz('aktywna', public.dzis(), public.dzis() + 365, public.dzis() + 1)$$, 'umowa_z_przyszlosci'),
  ($$select public.zapisz('aktywna', public.dzis(), public.dzis(), public.dzis())$$, 'daty'),
  ($$select public.zapisz('aktywna', public.dzis(), null, public.dzis())$$, 'daty'),
  -- Bez obowiązującego przeglądu ogólnego; z nim pusty wybór jest przyjęty (przeglad.sql).
  ($$select public.zapisz('aktywna', public.dzis(), public.dzis() + 365, public.dzis(), '{}')$$, 'listy'),
  ($$select public.zapisz('pokazowa', public.dzis(), public.dzis() + 31, null)$$, 'pokaz_za_dlugi'),
  ($$select public.zapisz('pokazowa', public.dzis(), public.dzis() + 14, public.dzis())$$, 'pokaz_z_umowa'),
  ($$select public.zapisz('wygasla', null, null, null)$$, 'rodzaj')
) as t (sql, kod);
select lives_ok($$select public.zapisz('pokazowa', public.dzis(), public.dzis() + 30, null)$$, 'pokaz na 30 dni');
select is(redacta.stan_licencji(current_setting('test.org')::uuid), 'probna', 'W-05/K8: dostęp pokazowy to stan próbny');
select is((select umowa_data from redacta.licencje where organizacja_id = current_setting('test.org')::uuid), null,
  'W-05/K8: umowa nie jest oznaczona jako podpisana');
reset role;
update redacta.licencje set pokaz_od = pokaz_od - 10, wazna_do = wazna_do - 10 where organizacja_id = current_setting('test.org')::uuid;
select pg_temp.jako('admin@iskt.example');
select throws_ok($$select public.zapisz('pokazowa', public.dzis(), public.dzis() + 21, null)$$, 'RD422', 'pokaz_za_dlugi',
  'ponowny zapis nie wydłuża pokazu ponad 30 dni od pierwszego włączenia');
select lives_ok($$select public.zapisz('szkic', null, null, null)$$, 'powrót do szkicu');
select throws_ok($$select public.zapisz('pokazowa', public.dzis(), public.dzis() + 21, null)$$, 'RD422', 'pokaz_za_dlugi',
  'przejście przez szkic też nie wydłuża pokazu');
select lives_ok($$select public.zapisz('aktywna', public.dzis(), public.dzis() + 365, public.dzis())$$, 'licencja z umową');
select is(redacta.stan_licencji(current_setting('test.org')::uuid), 'aktywna', 'stan z umową');
select throws_ok(
  $$select redacta.licencja_zapisz(current_setting('test.org')::uuid, 1, 'szkic', null, null, null, null)$$,
  'RD409', 'konflikt_wersji', 'stara wersja licencji'
);
select throws_ok($$select redacta.licencja_zapisz(gen_random_uuid(), 1, 'szkic', null, null, null, null)$$,
  'RD404', 'nie_znaleziono', 'licencja nieistniejącej organizacji');
select is((select po ->> 'rodzaj' from redacta.dziennik where zdarzenie = 'licencja.zapis' order by id desc limit 1),
  'aktywna', 'zapis licencji jest w dzienniku');

-- Blokada -----------------------------------------------------------------------------------------------------
select throws_ok($$select redacta.licencja_zablokuj(current_setting('test.org')::uuid, ' x ')$$, 'RD422', 'powod', 'blokada bez powodu');
select throws_ok($$select redacta.licencja_zablokuj(gen_random_uuid(), 'powód')$$, 'RD404', 'nie_znaleziono', 'blokada bez organizacji');
select lives_ok($$select redacta.licencja_zablokuj(current_setting('test.org')::uuid, 'powód testowy')$$, 'blokada');
select is(redacta.stan_licencji(current_setting('test.org')::uuid), 'zablokowana', 'stan po blokadzie');
select throws_ok($$select redacta.licencja_zablokuj(current_setting('test.org')::uuid, 'powód')$$, 'RD409', 'juz_zablokowana', 'druga blokada');
select lives_ok($$select redacta.licencja_odblokuj(current_setting('test.org')::uuid)$$, 'odblokowanie');
select throws_ok($$select redacta.licencja_odblokuj(current_setting('test.org')::uuid)$$, 'RD409', 'nie_zablokowana', 'drugie odblokowanie');
select results_eq(
  $$select zdarzenie, coalesce(po ->> 'powod', przed ->> 'powod') from redacta.dziennik
    where zdarzenie like 'licencja.%blok%' order by id$$,
  $$values ('licencja.blokada', 'powód testowy'), ('licencja.odblokowanie', 'powód testowy')$$, 'blokada i powód są w dzienniku'
);
reset role;

-- Ograniczenia tabeli działają także z pominięciem funkcji ----------------------------------------------------------
select throws_ok(
  $$update redacta.licencje set umowa_data = null where organizacja_id = current_setting('test.org')::uuid$$,
  '23514', null, 'baza odrzuca stan Aktywna bez daty umowy'
);
select throws_ok(
  $$update redacta.licencje set rodzaj = 'pokazowa', umowa_data = null, pokaz_od = public.dzis(), wazna_do = public.dzis() + 31
    where organizacja_id = current_setting('test.org')::uuid$$,
  '23514', null, 'baza odrzuca dostęp pokazowy na 31 dni'
);
select lives_ok(
  $$update redacta.licencje set rodzaj = 'pokazowa', umowa_data = null, pokaz_od = public.dzis(), wazna_do = public.dzis() + 30
    where organizacja_id = current_setting('test.org')::uuid$$,
  'baza przyjmuje dostęp pokazowy na 30 dni'
);

select * from finish();
rollback;
