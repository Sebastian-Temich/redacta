-- W-19 w bazie: jeden przegląd ogólny bez wagi krytycznej, rozpoznawanie dokumentu w testach i reguły w wersji 2 (ADR-011).
begin;
select * from no_plan();

create function pg_temp.jako(p_email text) returns void language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
      'sub', u.id, 'session_id', s.id, 'aal', s.aal, 'role', 'authenticated')::text, true)
  from auth.users u join auth.sessions s on s.user_id = u.id where u.email = p_email;
  perform set_config('role', 'authenticated', true);
end;
$$;

-- Klienci: bez list w licencji, po terminie i z cofniętym dostępem.
insert into redacta.organizacje (id, nazwa, nip, typ) values
  ('abababab-0000-4000-8000-000000000001', 'Gmina Przeglądu A', '3333333333', 'samorzad'),
  ('abababab-0000-4000-8000-000000000002', 'Gmina Przeglądu B', '4444444444', 'samorzad'),
  ('abababab-0000-4000-8000-000000000003', 'Gmina Przeglądu C', '5555555555', 'samorzad');
insert into redacta.jednostki (id, organizacja_id, nazwa)
  select id, id, 'Urząd' from redacta.organizacje where id::text like 'abababab%';
insert into redacta.licencje (organizacja_id, rodzaj) select id, 'szkic' from redacta.organizacje where id::text like 'abababab%';
insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan)
  select id, id, 'Osoba Przykładowa', lower(right(nazwa, 1)) || '@przeglad.example', 'uzytkownik', 'zaproszona'
  from redacta.organizacje where id::text like 'abababab%';
insert into auth.users (id, email, encrypted_password, email_confirmed_at)
  select gen_random_uuid(), nazwa || '@przeglad.example', 'x', now()
  from unnest(array['a', 'b', 'c', 'bez-organizacji', 'ekspert', 'zatwierdza', 'administrator']) as nazwa;
insert into auth.sessions (id, user_id, created_at, aal)
  select id, id, now(), 'aal2' from auth.users where email like '%@przeglad.example';
insert into redacta.konta (user_id, imie_nazwisko)
  select id, 'Osoba Przykładowa' from auth.users where email like '%@przeglad.example';
insert into redacta.role_iskt (user_id, rola)
  select id, case split_part(email, '@', 1) when 'zatwierdza' then 'zatwierdzajacy' else split_part(email, '@', 1) end
  from auth.users where email in ('ekspert@przeglad.example', 'zatwierdza@przeglad.example', 'administrator@przeglad.example');
update redacta.osoby set stan = 'cofnieta' where email = 'c@przeglad.example';

insert into redacta.regulacje (id, nazwa, numer, zrodlo)
  values ('abababab-0000-4000-8000-0000000000d0', 'Ustawa przykładowa', '1', 'https://prawo.example');
insert into redacta.przepisy (id, regulacja_id, oznaczenie, tresc, od) values
  ('abababab-0000-4000-8000-0000000000d1', 'abababab-0000-4000-8000-0000000000d0', 'art. 1', 'Treść', '2018-05-25');

create function pg_temp.punkt(p_id text, p_waga text) returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'nazwa', p_id, 'pytanie', 'Pytanie przykładowe', 'waga', p_waga,
    'warunek', 'Tajny warunek', 'wzor', 'Tajny wzór', 'przepisy', '["abababab-0000-4000-8000-0000000000d1"]'::jsonb);
$$;
create function pg_temp.ogolna(p_waga text default 'istotny') returns jsonb language sql as $$
  select jsonb_build_object('nazwa', 'Przegląd', 'stan_prawny', '2026-01-01', 'sygnaly', '{"dane": {"minimum": 1, "frazy": ["karta"]}}'::jsonb,
    'punkty', jsonb_build_array(pg_temp.punkt('czas', p_waga) || '{"rodzaj": "informacja", "sygnal": "dane"}'));
$$;
create function pg_temp.szczegolowa(p_reszta jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('nazwa', 'Lista', 'stan_prawny', '2026-01-01',
    'punkty', jsonb_build_array(pg_temp.punkt('audyt', 'krytyczny'))) || p_reszta;
$$;
-- Wynik, jaki zapisałoby API po uruchomieniu silnika na aktualnej treści i tekście.
create function pg_temp.testuj(p_lista text, p_wyniki jsonb, p_rozpoznany text) returns void language sql as $$
  select redacta.wynik_testu_zapisz(p_lista, '1.0', u.id, w.skrot, u.tekst_skrot, p_wyniki, null, p_rozpoznany)
  from redacta.wersje_list w join redacta.umowy_testowe u on u.lista_id = w.lista_id
  where w.lista_id = p_lista and w.numer = '1.0';
$$;
create function pg_temp.ocena(p_lista text) returns jsonb language sql as $$
  select redacta.ocena_testow(id) from redacta.wersje_list where lista_id = p_lista and numer = '1.0';
$$;
create function pg_temp.publikuj(p_lista text) returns timestamptz language sql as $$
  select redacta.wersja_opublikuj(p_lista, '1.0', (select rewizja from redacta.wersje_list where lista_id = p_lista), null, null);
$$;

-- Jeden przegląd (K2) i jego rodzaj ------------------------------------------------------------------------------
select pg_temp.jako('ekspert@przeglad.example');
select is(redacta.lista_dodaj_z_rodzajem('przeglad_t', 'Przegląd testów', 'ogolna'), '1.0', 'przegląd ogólny ma szkic 1.0');
select throws_ok(
  $$select redacta.lista_dodaj_z_rodzajem('przeglad_t2', 'Drugi przegląd', 'ogolna')$$, 'RD409', 'przeglad_istnieje',
  'K2: drugi przegląd ogólny'
);
select is(redacta.lista_dodaj_z_rodzajem('lista_przeg', 'Lista przeglądu', 'szczegolowa'), '1.0', 'lista szczegółowa');
select is(redacta.lista_dodaj('lista_przeg_2', 'Druga lista'), '1.0', 'dotychczasowa funkcja działa');
select throws_ok(
  $$select redacta.lista_dodaj('lista_przeg_2', 'Druga lista')$$, 'RD409', 'lista_istnieje', 'zajęty identyfikator listy'
);
select set_eq(
  $$select id, rodzaj from redacta.listy where id in ('przeglad_t', 'lista_przeg', 'lista_przeg_2')$$,
  $$values ('przeglad_t', 'ogolna'), ('lista_przeg', 'szczegolowa'), ('lista_przeg_2', 'szczegolowa')$$, 'rodzaje list'
);
reset role;
select throws_ok(
  $$insert into redacta.listy (id, nazwa, rodzaj) values ('przeglad_t2', 'Drugi', 'ogolna')$$, '23505', null,
  'K2: drugi przegląd wprost w bazie'
);
select throws_ok(
  $$update redacta.listy set rodzaj = 'szczegolowa' where id = 'przeglad_t'$$, 'RD409', 'staly_rodzaj', 'rodzaj się nie zmienia'
);
select throws_ok(
  $$insert into redacta.listy (id, nazwa, rodzaj) values ('lista_inna', 'Inna', 'inny')$$, '23514', null, 'nieznany rodzaj'
);
select is(redacta.przeglad_ogolny(), 'przeglad_t', 'przeglad_ogolny wskazuje jedyny przegląd');

-- Punkt krytyczny (K1) i zastąpione punkty --------------------------------------------------------------------------
select pg_temp.jako('ekspert@przeglad.example');
select throws_ok(
  $$select redacta.szkic_zapisz('lista_przeg', '1.0', 1, 'Zmiana przykładowa', pg_temp.szczegolowa('{"zastepuje": ["czas"]}'))$$,
  'RD422', 'zastapiony_punkt', 'szkic przeglądu nie ma jeszcze tego punktu'
);
select throws_ok(
  $$select redacta.szkic_zapisz('przeglad_t', '1.0', 1, 'Zmiana przykładowa', pg_temp.ogolna('krytyczny'))$$,
  'RD422', 'niepelny_punkt', 'K1: punkt krytyczny przez funkcję'
);
select is(redacta.szkic_zapisz('przeglad_t', '1.0', 1, 'Zmiana przykładowa', pg_temp.ogolna()), 2, 'szkic przeglądu zapisany');
select is(
  redacta.szkic_zapisz('lista_przeg', '1.0', 1, 'Zmiana przykładowa',
    pg_temp.szczegolowa('{"zastepuje": ["czas"], "rozpoznanie": {"tytul": ["umowa"], "tresc": []}}')),
  2, 'punkt ze szkicu przeglądu można zastąpić, a lista szczegółowa ma punkt krytyczny'
);
select throws_ok(
  $$select redacta.szkic_zapisz('lista_przeg', '1.0', 2, 'Zmiana przykładowa', pg_temp.szczegolowa('{"zastepuje": ["czas", "x"]}'))$$,
  'RD422', 'zastapiony_punkt', 'każdy zastąpiony punkt musi istnieć'
);
reset role;
select throws_ok(
  $$update redacta.wersje_list set tresc = pg_temp.ogolna('krytyczny') where lista_id = 'przeglad_t'$$,
  'RD422', 'niepelny_punkt', 'K1: punkt krytyczny wprost w bazie, zmiana'
);
select throws_ok(
  $$insert into redacta.wersje_list (lista_id, numer, stan, obowiazuje_od, tresc)
    values ('przeglad_t', '9.0', 'opublikowana', now(), pg_temp.ogolna('krytyczny'))$$,
  'RD422', 'niepelny_punkt', 'K1: punkt krytyczny wprost w bazie, nowy wiersz'
);

-- Dokumenty testowe i rozpoznanie (K10) --------------------------------------------------------------------------------
select pg_temp.jako('ekspert@przeglad.example');
select isnt(
  redacta.dokument_testowy_zapisz(null, null, 'lista_przeg', 'Dokument', true, 'Tekst', '{"audyt": "jest"}',
    'abababab-0000-4000-8000-0000000000e1', true, null),
  null, 'dokument bez oczekiwanego rodzaju'
);
select is(
  redacta.dokument_testowy_zapisz(null, null, 'lista_przeg', 'Dokument', true, 'Tekst', '{"audyt": "jest"}',
    'abababab-0000-4000-8000-0000000000e1', true, null),
  (select id from redacta.umowy_testowe where lista_id = 'lista_przeg'), 'ponowienie zwraca ten sam dokument'
);
select throws_ok(
  $$select redacta.dokument_testowy_zapisz(null, null, 'lista_przeg', 'Dokument', true, 'Tekst', '{"audyt": "jest"}',
    'abababab-0000-4000-8000-0000000000e1', true, 'pewna')$$,
  'RD409', 'operacja_uzyta', 'ta sama operacja z innym rodzajem'
);
select throws_ok(
  $$select redacta.dokument_testowy_zapisz(null, null, 'lista_przeg', 'Inny', true, 'Tekst', '{}', null, true, 'moze')$$,
  'RD422', 'umowa_testowa', 'nieznany rodzaj'
);
select throws_ok(
  $$select redacta.dokument_testowy_zapisz(null, null, 'przeglad_t', 'Inny', true, 'Tekst', '{}', null, true, 'brak')$$,
  'RD422', 'oczekiwane', 'przegląd ogólny nie ma oczekiwanego rodzaju'
);
select pg_temp.testuj('lista_przeg', '{"audyt": "jest"}', 'pewna');
select is(
  pg_temp.ocena('lista_przeg'),
  '{"dokumenty": 1, "sprawdzone": 1, "rozne": 0, "bez_rodzaju": 1, "inny_rodzaj": 0, "zaliczone": false}'::jsonb,
  'K10: pusty oczekiwany rodzaj blokuje listę z frazami'
);
create temporary table dokument as select id from redacta.umowy_testowe where lista_id = 'lista_przeg';
select isnt(
  redacta.dokument_testowy_zapisz(id, 1, null, 'Dokument', true, 'Tekst', '{"audyt": "jest"}', null, true, 'brak'),
  null, 'uzupełniony rodzaj'
) from dokument;
select is(pg_temp.ocena('lista_przeg') -> 'sprawdzone', '0'::jsonb, 'R5: po uzupełnieniu rodzaju test trzeba powtórzyć');
select pg_temp.testuj('lista_przeg', '{"audyt": "jest"}', 'pewna');
select is(
  pg_temp.ocena('lista_przeg'),
  '{"dokumenty": 1, "sprawdzone": 1, "rozne": 0, "bez_rodzaju": 0, "inny_rodzaj": 1, "zaliczone": false}'::jsonb,
  'K10: inny rozpoznany rodzaj blokuje'
);
select pg_temp.jako('zatwierdza@przeglad.example');
select throws_ok($$select pg_temp.publikuj('lista_przeg')$$, 'RD409', 'brak_testow', 'K10: publikacja odrzucona');

select pg_temp.jako('ekspert@przeglad.example');
select isnt(
  redacta.dokument_testowy_zapisz(id, 2, null, 'Dokument', true, 'Tekst', '{"audyt": "jest"}', null, true, 'pewna'), null, 'zgodny rodzaj'
) from dokument;
select isnt(
  redacta.umowa_testowa_zapisz(id, 3, null, 'Dokument', true, 'Tekst', '{"audyt": "jest"}'), null, 'zapis dotychczasową funkcją'
) from dokument;
select is(
  (select oczekiwany_rodzaj from redacta.umowy_testowe join dokument using (id)), 'pewna', 'dotychczasowa funkcja nie kasuje rodzaju'
);
select pg_temp.testuj('lista_przeg', '{"audyt": "jest"}', 'pewna');
select is(pg_temp.ocena('lista_przeg') -> 'zaliczone', 'true'::jsonb, 'K10: zgodny rodzaj');
select isnt(
  redacta.dokument_testowy_zapisz(null, null, 'lista_przeg', 'Sam rodzaj', true, 'Inny tekst', '{}', null, true, 'brak'),
  null, 'R6: dokument z samym rodzajem'
);
select redacta.wynik_testu_zapisz('lista_przeg', '1.0', u.id, w.skrot, u.tekst_skrot, '{"audyt": "brak"}', null, 'brak')
from redacta.wersje_list w join redacta.umowy_testowe u on u.lista_id = w.lista_id and u.oczekiwane = '{}'
where w.lista_id = 'lista_przeg';
select is(
  pg_temp.ocena('lista_przeg'),
  '{"dokumenty": 2, "sprawdzone": 2, "rozne": 0, "bez_rodzaju": 0, "inny_rodzaj": 0, "zaliczone": true}'::jsonb,
  'R6: wyniki punktów dokumentu z samym rodzajem się nie liczą'
);
select is(
  redacta.szkic_zapisz('lista_przeg', '1.0', 2, 'Zmiana fraz', pg_temp.szczegolowa('{"rozpoznanie": {"tytul": ["aneks"], "tresc": []}}')),
  3, 'zmiana fraz'
);
select pg_temp.jako('zatwierdza@przeglad.example');
select throws_ok($$select pg_temp.publikuj('lista_przeg')$$, 'RD409', 'brak_testow', 'K10: po zmianie fraz potrzebne są nowe testy');
select throws_ok(sql, 'RD403', 'brak_roli', 'zatwierdzający nie zmienia treści ani testów') from (values
  ($$select redacta.lista_dodaj_z_rodzajem('obca', 'Obca lista', 'szczegolowa')$$),
  ($$select redacta.szkic_zapisz('lista_przeg', '1.0', 3, 'Zmiana przykładowa', pg_temp.szczegolowa())$$),
  ($$select redacta.dokument_testowy_zapisz(null, null, 'lista_przeg', 'Obcy', true, 'Tekst', '{"audyt": "jest"}', null, true, null)$$),
  ($$select pg_temp.testuj('lista_przeg', '{"audyt": "jest"}', 'pewna')$$)
) as t (sql);

-- Testy przeglądu (K11) --------------------------------------------------------------------------------------------------
select pg_temp.jako('administrator@przeglad.example');
select throws_ok(
  $$select redacta.licencja_zapisz('abababab-0000-4000-8000-000000000001', 1, 'aktywna', current_date - 9, current_date + 99,
    current_date - 9, '{}')$$,
  'RD422', 'listy', 'bez obowiązującego przeglądu licencja musi mieć listę'
);
select pg_temp.jako('ekspert@przeglad.example');
select isnt(
  redacta.dokument_testowy_zapisz(null, null, 'przeglad_t', 'Dokument', true, 'Tekst', '{"czas": "pokazany"}', null, true, null),
  null, 'dokument przeglądu'
);
select pg_temp.testuj('przeglad_t', '{"czas": "ukryty"}', null);
select is(pg_temp.ocena('przeglad_t'), '{"dokumenty": 1, "sprawdzone": 1, "rozne": 1, "zaliczone": false}'::jsonb, 'K11: ukryty zamiast pokazanego');
select pg_temp.testuj('przeglad_t', '{"czas": "pokazany"}', null);
select is(pg_temp.ocena('przeglad_t'), '{"dokumenty": 1, "sprawdzone": 1, "rozne": 0, "zaliczone": true}'::jsonb, 'K11: zgodny');
select throws_ok($$select pg_temp.publikuj('przeglad_t')$$, 'RD403', 'brak_roli', 'ekspert nie publikuje przeglądu');
select pg_temp.jako('zatwierdza@przeglad.example');
select isnt(pg_temp.publikuj('przeglad_t'), null, 'przegląd opublikowany');
reset role;

-- Licencja (K6) ------------------------------------------------------------------------------------------------------------
select ok(not 'przeglad_t' = any (redacta.opublikowane_listy()), 'przeglądu nie ma w listach demo i nowych klientów');
select throws_ok(
  $$update redacta.licencje set listy = '{przeglad_t}' where organizacja_id = 'abababab-0000-4000-8000-000000000001'$$,
  'RD422', 'listy', 'K6: przeglądu nie da się dodać do licencji wprost w bazie'
);
select pg_temp.jako('administrator@przeglad.example');
select throws_ok(
  $$select redacta.licencja_zapisz('abababab-0000-4000-8000-000000000001', 1, 'aktywna', current_date - 9, current_date + 99,
    current_date - 9, '{przeglad_t}')$$,
  'RD422', 'listy', 'K6: ani przez funkcję'
);
select lives_ok(
  $$select redacta.licencja_zapisz('abababab-0000-4000-8000-000000000001', 1, 'aktywna', current_date - 9, current_date + 99,
    current_date - 9, '{}')$$, 'K6: licencja bez list'
);
select is(redacta.listy_panelu_wersji_2(), '[]'::jsonb, 'konto ISKT nie dostaje reguł');
select pg_temp.jako('a@przeglad.example');
select throws_ok(
  $$select redacta.licencja_zapisz('abababab-0000-4000-8000-000000000001', 2, 'aktywna', current_date - 9, current_date + 99,
    current_date - 9, '{}')$$, 'RD403', 'brak_roli', 'klient nie zmienia licencji'
);
select throws_ok(sql, 'RD403', 'brak_roli', 'klient nie zmienia list ani testów') from (values
  ($$select redacta.lista_dodaj_z_rodzajem('obca', 'Obca lista', 'szczegolowa')$$),
  ($$select redacta.szkic_zapisz('lista_przeg', '1.0', 3, 'Zmiana przykładowa', pg_temp.szczegolowa())$$),
  ($$select redacta.dokument_testowy_zapisz(null, null, 'lista_przeg', 'Obcy', true, 'Tekst', '{"audyt": "jest"}', null, true, null)$$),
  ($$select redacta.wynik_testu_zapisz('lista_przeg', '1.0', gen_random_uuid(), 'x', 'x', '{"audyt": "jest"}', null, null)$$)
) as t (sql);

-- Reguły (K5, K6, K7) ----------------------------------------------------------------------------------------------------------
select results_eq(
  $$select x ->> 'id', x ->> 'rodzaj', x ->> 'wersja', x #>> '{reguly,punkty,0,rodzaj}', x #>> '{reguly,sygnaly,dane,minimum}',
    x #>> '{od,czas}' from jsonb_array_elements(redacta.listy_panelu_wersji_2()) as x$$,
  $$values ('przeglad_t', 'ogolna', '1.0', 'informacja', '1', '2018-05-25')$$, 'K6: licencja bez list daje przegląd'
);
select unalike(redacta.listy_panelu_wersji_2()::text, '%Tajny%', 'K5: bez warunków i wzorów');
select unalike(redacta.listy_panelu_wersji_2()::text, '%przepisy%', 'K5: bez identyfikatorów przepisów');
select is(redacta.listy_panelu(), '[]'::jsonb, 'K7: dotychczasowa funkcja nie zna przeglądu');
select is(redacta.moj_dostep() -> 'listy', '[]'::jsonb, 'K7: przeglądu nie ma w dostępie');
select is(redacta.wzor_punktu('przeglad_t', '1.0', 'czas'), 'Tajny wzór', 'wzór przeglądu przy ważnej licencji');
select is(
  redacta.sprawdzenie_start('abababab-0000-4000-8000-0000000000f1', 'przeglad_t') -> 'demo', 'null'::jsonb, 'start z przeglądem'
);
select throws_ok(
  $$select redacta.wzor_punktu('lista_przeg', '1.0', 'audyt')$$, 'RD403', 'lista_spoza_licencji', 'lista spoza licencji jak dotąd'
);
reset role;

update redacta.licencje set rodzaj = 'aktywna', wazna_od = current_date - 99, wazna_do = current_date - 30, umowa_data = current_date - 99
  where organizacja_id = 'abababab-0000-4000-8000-000000000002';
update redacta.licencje set rodzaj = 'aktywna', wazna_od = current_date - 9, wazna_do = current_date + 99, umowa_data = current_date - 9
  where organizacja_id = 'abababab-0000-4000-8000-000000000003';
select pg_temp.jako('b@przeglad.example');
select is(redacta.listy_panelu_wersji_2() #>> '{0,id}', 'przeglad_t', 'K6: po wygaśnięciu reguły przeglądu zostają');
select throws_ok(
  $$select redacta.wzor_punktu('przeglad_t', '1.0', 'czas')$$, 'RD403', 'licencja_wygasla', 'K6: po wygaśnięciu nie ma wzoru'
);
select pg_temp.jako('c@przeglad.example');
select is(redacta.listy_panelu_wersji_2(), '[]'::jsonb, 'K6: cofnięty dostęp nic nie daje');
select throws_ok($$select redacta.wzor_punktu('przeglad_t', '1.0', 'czas')$$, 'RD403', 'brak_dostepu', 'cofnięty dostęp: wzór');
select pg_temp.jako('bez-organizacji@przeglad.example');
select is(redacta.listy_panelu_wersji_2(), '[]'::jsonb, 'K6: konto bez organizacji nic nie dostaje');
reset role;

insert into redacta.blokady (organizacja_id, powod) values ('abababab-0000-4000-8000-000000000001', 'powód przykładowy');
select pg_temp.jako('a@przeglad.example');
select is(redacta.listy_panelu_wersji_2(), '[]'::jsonb, 'zablokowana licencja nic nie daje');
reset role;

select * from finish();
rollback;
