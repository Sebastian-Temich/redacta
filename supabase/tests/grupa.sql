-- ADR-012 w bazie: zapisy z tą samą grupą to jedno sprawdzenie na koncie, w historii i w demo.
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
-- Identyfikator z krótkiego numeru.
create function pg_temp.id(p_nr text) returns uuid language sql immutable as $$
  select ('cdcdcdcd-0000-4000-8000-' || lpad(p_nr, 12, '0'))::uuid;
$$;
create function pg_temp.zapisz(p_id text, p_grupa text, p_lista text, p_skrot text default 'a', p_wyniki jsonb default '{"audyt": "brak"}')
returns timestamptz language sql as $$
  select redacta.sprawdzenie_zapisz_w_grupie(
    pg_temp.id(p_id), pg_temp.id(p_grupa), p_lista, '1.0', 'dokument', repeat(p_skrot, 64), p_wyniki);
$$;
create function pg_temp.zapisz_bez_grupy(p_id text) returns timestamptz language sql as $$
  select redacta.sprawdzenie_zapisz(pg_temp.id(p_id), 'lista_grupy', '1.0', 'dokument', repeat('a', 64), '{"audyt": "brak"}');
$$;
create function pg_temp.sprawdzenia() returns integer language sql as $$
  select (redacta.konto_panelu() ->> 'sprawdzenia')::integer;
$$;

insert into redacta.listy (id, nazwa, rodzaj) values
  ('przeglad_grupy', 'Przegląd grupy', 'ogolna'), ('lista_grupy', 'Lista grupy', 'szczegolowa'),
  ('lista_grupy_2', 'Druga lista grupy', 'szczegolowa'), ('lista_grupy_obca', 'Lista obca', 'szczegolowa');
insert into redacta.wersje_list (lista_id, numer, stan, obowiazuje_od, tresc)
  select id, '1.0', 'opublikowana', now() - interval '1 day',
    '{"nazwa": "Lista", "stan_prawny": "2026-01-01", "punkty": [{"id": "audyt", "waga": "istotny"}, {"id": "forma"}]}'
  from redacta.listy where id like '%\_grupy%';
insert into redacta.organizacje (id, nazwa, nip, typ) values
  (pg_temp.id('1'), 'Gmina Grup A', '3333333333', 'samorzad'), (pg_temp.id('2'), 'Gmina Grup B', '4444444444', 'samorzad');
insert into redacta.jednostki (id, organizacja_id, nazwa) values
  (pg_temp.id('1'), pg_temp.id('1'), 'Urząd A'), (pg_temp.id('2'), pg_temp.id('2'), 'Urząd B'),
  (pg_temp.id('3'), pg_temp.id('1'), 'Szkoła A');
insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy)
  select id, 'aktywna', current_date - 100, current_date + 100, current_date - 100, array['lista_grupy', 'lista_grupy_2']
  from redacta.organizacje where nazwa like 'Gmina Grup _';
insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan) values
  (pg_temp.id('1'), pg_temp.id('1'), 'Osoba A', 'a@grupa.example', 'uzytkownik', 'zaproszona'),
  (pg_temp.id('1'), pg_temp.id('1'), 'Osoba A2', 'a2@grupa.example', 'uzytkownik', 'zaproszona'),
  (pg_temp.id('2'), pg_temp.id('2'), 'Osoba B', 'b@grupa.example', 'uzytkownik', 'zaproszona');
insert into auth.users (id, email, encrypted_password, email_confirmed_at)
  select gen_random_uuid(), nazwa || '@grupa.example', 'x', now() from unnest(array['a', 'a2', 'b', 'demo', 'obca']) as nazwa;
insert into auth.sessions (id, user_id, created_at, aal)
  select id, id, now(), 'aal1' from auth.users where email like '%@grupa.example';
insert into redacta.konta (user_id, imie_nazwisko) select id, 'Osoba Przykładowa' from auth.users where email like '%@grupa.example';

-- Dwa zapisy to jedno sprawdzenie ------------------------------------------------------------------------------------------
select pg_temp.jako('a@grupa.example');
select isnt(pg_temp.zapisz('11', '10', 'przeglad_grupy'), null, 'zapis przeglądu');
select isnt(pg_temp.zapisz('12', '10', 'lista_grupy'), null, 'zapis listy w tej samej grupie');
select is(pg_temp.zapisz('12', '10', 'lista_grupy'), (select kiedy from redacta.sprawdzenia where id = pg_temp.id('12')), 'ponowienie');
select is(pg_temp.sprawdzenia(), 1, 'grupa liczy się na koncie raz');
select results_eq('select count(*) from redacta.sprawdzenia', array[2::bigint], 'ponowienie nie dodaje wiersza');
select lives_ok(
  $$select redacta.sprawdzenie_zapisz(pg_temp.id('13'), 'lista_grupy', '1.0', 'dokument', repeat('a', 64), '{"audyt": "brak"}'),
    redacta.sprawdzenie_zapisz(pg_temp.id('14'), 'lista_grupy', '1.0', 'dokument', repeat('a', 64), '{"audyt": "brak"}')$$,
  'zapis bez grupy jak dotąd'
);
select is(pg_temp.sprawdzenia(), 3, 'każdy zapis bez grupy liczy się osobno');
select set_eq(
  $$select x ->> 'id' as id, x ->> 'grupa' as grupa, x ->> 'lista' as lista from jsonb_array_elements(redacta.sprawdzenia_moje_wersji_2()) as x$$,
  $$values (pg_temp.id('11')::text, pg_temp.id('10')::text, 'przeglad_grupy'), (pg_temp.id('12')::text, pg_temp.id('10')::text, 'lista_grupy'),
    (pg_temp.id('13')::text, null, 'lista_grupy'), (pg_temp.id('14')::text, null, 'lista_grupy')$$,
  'historia wersji 2 ma grupę i przegląd'
);
select set_eq(
  $$select x ->> 'lista' from jsonb_array_elements(redacta.sprawdzenia_moje()) as x$$, array['lista_grupy'],
  'dotychczasowa historia nie ma przeglądu'
);
select is(jsonb_array_length(redacta.sprawdzenia_moje()), 3, 'dotychczasowa historia ma wszystkie zapisy listy szczegółowej');
select ok(not redacta.sprawdzenia_moje() -> 0 ? 'grupa', 'dotychczasowa historia ma dotychczasowy kształt');

-- Odmowy --------------------------------------------------------------------------------------------------------------------
select throws_ok(sql, 'RD409', 'operacja_uzyta', opis) from (values
  ($$select pg_temp.zapisz('15', '10', 'lista_grupy_2')$$, 'druga lista szczegółowa w grupie'),
  ($$select pg_temp.zapisz('15', '10', 'przeglad_grupy')$$, 'drugi przegląd w grupie'),
  ($$select pg_temp.zapisz('12', '20', 'lista_grupy')$$, 'to samo id w innej grupie'),
  ($$select pg_temp.zapisz('13', '20', 'lista_grupy')$$, 'id zapisane bez grupy'),
  ($$select pg_temp.zapisz('15', '13', 'lista_grupy')$$, 'grupa o id zapisu bez grupy'),
  ($$select pg_temp.zapisz_bez_grupy('10')$$, 'zapis bez grupy o id grupy'),
  ($$select pg_temp.zapisz_bez_grupy('12')$$, 'zapis bez grupy o id zapisu z grupą'),
  ($$select pg_temp.zapisz('12', '10', 'lista_grupy', 'b')$$, 'inny skrót bez żadnej decyzji'),
  ($$select pg_temp.zapisz('12', '10', 'lista_grupy', 'a', '{"audyt": "jest"}')$$, 'inne wyniki')
) as t (sql, opis);
select throws_ok($$select pg_temp.zapisz('15', '20', 'lista_grupy', 'a', '{"zdanie": "brak"}')$$, 'RD422', 'niepoprawne_dane', 'punkt spoza wersji');
select throws_ok($$select pg_temp.zapisz('15', null, 'lista_grupy')$$, 'RD422', 'niepoprawne_dane', 'zapis bez grupy tylko dotychczasową funkcją');
select throws_ok($$select pg_temp.zapisz('15', '20', 'lista_grupy_obca')$$, 'RD403', 'lista_spoza_licencji', 'lista spoza licencji');
select pg_temp.jako('a2@grupa.example');
select throws_ok($$select pg_temp.zapisz('21', '10', 'lista_grupy')$$, 'RD409', 'operacja_uzyta', 'grupa innej osoby z tej samej jednostki');
select is(redacta.sprawdzenia_moje_wersji_2(), '[]'::jsonb, 'osoba nie widzi historii kolegi');
select is(pg_temp.sprawdzenia(), 3, 'liczba sprawdzeń jest wspólna dla jednostki');
select pg_temp.jako('b@grupa.example');
select throws_ok($$select pg_temp.zapisz('21', '10', 'lista_grupy')$$, 'RD409', 'operacja_uzyta', 'grupa z innej organizacji');
select is(redacta.sprawdzenia_moje_wersji_2(), '[]'::jsonb, 'inna organizacja nie widzi historii');
select throws_ok(
  $$select redacta.decyzja_zapisz(pg_temp.id('12'), 'audyt', 1, 'komentarz', null, repeat('f', 64))$$, 'RD404', 'nie_znaleziono',
  'decyzja przy cudzym sprawdzeniu'
);
select pg_temp.jako('obca@grupa.example');
select throws_ok($$select pg_temp.zapisz('21', '20', 'lista_grupy')$$, 'RD403', 'brak_dostepu', 'konto bez organizacji nie zapisuje');
select is(redacta.sprawdzenia_moje_wersji_2(), '[]'::jsonb, 'konto bez organizacji nie ma historii');
reset role;

-- Decyzja zmieniająca tekst ----------------------------------------------------------------------------------------------------
select pg_temp.jako('a@grupa.example');
select lives_ok($$select pg_temp.zapisz('31', '30', 'lista_grupy')$$, 'grupa z jedną częścią');
select lives_ok($$select redacta.decyzja_zapisz(pg_temp.id('12'), 'audyt', 1, 'komentarz', null, null)$$, 'decyzja bez zmiany tekstu');
select is((select count(distinct dokument_skrot) from redacta.sprawdzenia), 1::bigint, 'skróty bez zmian');
select lives_ok($$select redacta.decyzja_zapisz(pg_temp.id('12'), 'audyt', 2, 'wstawiono', null, repeat('b', 64))$$, 'decyzja ze zmianą tekstu');
select set_eq(
  $$select id from redacta.sprawdzenia where dokument_skrot = repeat('b', 64)$$, array[pg_temp.id('11'), pg_temp.id('12')],
  'nowy skrót ma cała grupa i nikt poza nią'
);
select lives_ok($$select redacta.decyzja_zapisz(pg_temp.id('13'), 'audyt', 1, 'wstawiono', null, repeat('c', 64))$$, 'decyzja bez grupy');
select set_eq(
  $$select id from redacta.sprawdzenia where dokument_skrot = repeat('c', 64)$$, array[pg_temp.id('13')],
  'bez grupy zmienia się tylko ten zapis'
);
select lives_ok($$select redacta.decyzja_zapisz(pg_temp.id('31'), 'audyt', 1, 'wstawiono', null, repeat('d', 64))$$, 'tekst zmieniony przed drugą częścią');
select lives_ok($$select pg_temp.zapisz('32', '30', 'przeglad_grupy')$$, 'spóźniona druga część');
select is((select dokument_skrot from redacta.sprawdzenia where id = pg_temp.id('32')), repeat('d', 64), 'dostaje nowszy skrót');
select lives_ok($$select pg_temp.zapisz('31', '30', 'lista_grupy')$$, 'ponowienie po decyzji ma stary skrót');
select is((select dokument_skrot from redacta.sprawdzenia where id = pg_temp.id('31')), repeat('d', 64), 'i go nie przywraca');
reset role;

-- Zmiany list na koncie i inna jednostka ---------------------------------------------------------------------------------------
insert into redacta.wersje_list (lista_id, numer, stan, obowiazuje_od, tresc) values
  ('przeglad_grupy', '1.1', 'opublikowana', now() - interval '1 hour',
    '{"nazwa": "Lista", "stan_prawny": "2026-01-01", "punkty": [{"id": "audyt", "waga": "zalecany"}, {"id": "forma"}]}');
select pg_temp.jako('a@grupa.example');
select is(
  redacta.konto_panelu() -> 'zmiany', '[{"lista": "przeglad_grupy", "nazwa": "Przegląd grupy", "wersja": "1.0", "punkty": 1}]'::jsonb,
  'nowa wersja przeglądu jest w zmianach list'
);
select pg_temp.jako('b@grupa.example');
select is(redacta.konto_panelu() -> 'zmiany', '[]'::jsonb, 'bez sprawdzenia nie ma zmian');
reset role;
update redacta.osoby set jednostka_id = pg_temp.id('3') where email = 'a@grupa.example';
select pg_temp.jako('a@grupa.example');
select throws_ok($$select pg_temp.zapisz('41', '10', 'lista_grupy')$$, 'RD409', 'operacja_uzyta', 'grupa z poprzedniej jednostki');
select throws_ok($$select pg_temp.zapisz('12', '10', 'lista_grupy')$$, 'RD409', 'operacja_uzyta', 'ponowienie zapisu z poprzedniej jednostki');
select is(redacta.sprawdzenia_moje_wersji_2(), '[]'::jsonb, 'historia zostaje w poprzedniej jednostce');
select is(pg_temp.sprawdzenia(), 0, 'nowa jednostka ma własną liczbę');
reset role;

-- Limit historii -----------------------------------------------------------------------------------------------------------------
insert into redacta.sprawdzenia (osoba_id, id, grupa_id, organizacja_id, jednostka_id, wersja_id, zakres, dokument_skrot, kiedy)
  select o.id, gen_random_uuid(), md5('grupa' || n)::uuid, o.organizacja_id, o.jednostka_id, w.id, 'dokument', repeat('a', 64),
    now() - n * interval '1 minute'
  from redacta.osoby o cross join generate_series(1, 55) as n
  cross join (select id from redacta.wersje_list where lista_id in ('przeglad_grupy', 'lista_grupy') and numer = '1.0') w
  where o.email = 'b@grupa.example';
insert into redacta.wyniki_sprawdzen (osoba_id, sprawdzenie_id, punkt_id, stan)
  select s.osoba_id, s.id, 'audyt', 'brak' from redacta.sprawdzenia s join redacta.osoby o on o.id = s.osoba_id
  where o.email = 'b@grupa.example';
select pg_temp.jako('b@grupa.example');
select results_eq(
  $$select count(*), count(distinct x ->> 'grupa') from jsonb_array_elements(redacta.sprawdzenia_moje_wersji_2()) as x$$,
  $$values (100::bigint, 50::bigint)$$, 'historia ma 50 sprawdzeń z obiema częściami'
);
select is(jsonb_array_length(redacta.sprawdzenia_moje()), 50, 'dotychczasowa historia ma 50 zapisów');
reset role;

-- Demo ------------------------------------------------------------------------------------------------------------------------------
select pg_temp.jako('demo@grupa.example');
select is(
  redacta.demo_wlacz('{praca_zawodowa,regulamin_demo,dokumenty_fikcyjne}', '1.0', repeat('9', 64)) ->> 'plan', 'demo', 'demo włączone'
);
select is(redacta.sprawdzenie_start(pg_temp.id('50'), 'przeglad_grupy') #>> '{demo,wykorzystane}', '1', 'start grupy to jedno użycie');
select lives_ok($$select pg_temp.zapisz('51', '50', 'przeglad_grupy'), pg_temp.zapisz('52', '50', 'lista_grupy')$$, 'oba zapisy po starcie');
select is(redacta.moj_dostep() #>> '{demo,wykorzystane}', '1', 'zapisy grupy nie dodają użyć');
select lives_ok(
  $$select pg_temp.zapisz(n || '1', n || '0', 'przeglad_grupy'), pg_temp.zapisz(n || '2', n || '0', 'lista_grupy')
    from generate_series(7, 9) as n$$, 'zapisy bez startu'
);
select is(redacta.moj_dostep() #>> '{demo,wykorzystane}', '4', 'każda grupa bez startu to jedno użycie');
select lives_ok($$select pg_temp.zapisz_bez_grupy('60')$$, 'zapis bez grupy to piąte użycie');
select throws_ok(sql, 'RD409', 'operacja_uzyta', opis) from (values
  ($$select pg_temp.zapisz('61', '60', 'lista_grupy')$$, 'demo: zużyte id zapisu nie wraca jako grupa'),
  ($$select pg_temp.zapisz_bez_grupy('90')$$, 'demo: zużyta grupa nie wraca jako id zapisu')
) as t (sql, opis);
select is(redacta.moj_dostep() #>> '{demo,wykorzystane}', '5', 'odmowy nie zmieniają liczby użyć');
select is(pg_temp.sprawdzenia(), 5, 'na koncie jest tyle sprawdzeń, ile użyć demo');
select throws_ok($$select pg_temp.zapisz('101', '100', 'przeglad_grupy')$$, 'RD403', 'limit_demo', 'szósta grupa dostaje limit');
select lives_ok($$select pg_temp.zapisz('92', '90', 'lista_grupy')$$, 'ponowienie po limicie przechodzi');
reset role;

-- Po wygaśnięciu ---------------------------------------------------------------------------------------------------------------------
update redacta.licencje set wazna_do = current_date - 30 where organizacja_id = pg_temp.id('2');
select pg_temp.jako('b@grupa.example');
select throws_ok($$select pg_temp.zapisz('61', '60', 'przeglad_grupy')$$, 'RD403', 'licencja_wygasla', 'po wygaśnięciu nie ma zapisu');
select is(redacta.sprawdzenia_moje_wersji_2(), '[]'::jsonb, 'po wygaśnięciu nie ma historii');
reset role;

select * from finish();
rollback;
