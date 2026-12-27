-- W-06: warunki publikacji i niezmienność wersji w bazie, bez udziału API (ADR-004).
begin;
select * from no_plan();

create function pg_temp.konto(p_email text, p_role text[]) returns uuid language plpgsql as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, encrypted_password, email_confirmed_at) values (v_id, p_email, 'x', now());
  insert into auth.sessions (id, user_id, created_at, aal) values (v_id, v_id, now(), 'aal2');
  insert into redacta.konta (user_id, imie_nazwisko) values (v_id, 'Osoba Przykładowa');
  insert into redacta.role_iskt (user_id, rola) select v_id, unnest(p_role);
  return v_id;
end;
$$;
create function pg_temp.jako(p_email text) returns void language plpgsql as $$
begin
  -- Poprzednia osoba nie czyta auth.users.
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
      'sub', u.id, 'session_id', s.id, 'aal', s.aal, 'role', 'authenticated')::text, true)
  from auth.users u join auth.sessions s on s.user_id = u.id where u.email = p_email;
  perform set_config('role', 'authenticated', true);
end;
$$;
select pg_temp.konto('ekspert@listy.example', array['ekspert']);
select pg_temp.konto('zatwierdza@listy.example', array['zatwierdzajacy']);
select pg_temp.konto('obie@listy.example', array['ekspert', 'zatwierdzajacy']);
select pg_temp.konto('administrator@listy.example', array['administrator']);

insert into redacta.regulacje (id, nazwa, numer, zrodlo)
  values ('eeeeeeee-0000-4000-8000-000000000001', 'Ustawa przykładowa', '1', 'https://prawo.example');
insert into redacta.przepisy (id, regulacja_id, oznaczenie, tresc, od) values
  ('eeeeeeee-0000-4000-8000-000000000002', 'eeeeeeee-0000-4000-8000-000000000001', 'art. 28', 'Treść', '2018-05-25');

-- Jeden punkt krytyczny; p_pytanie odróżnia treści.
create function pg_temp.tresc(p_pytanie text, p_przepis text default 'eeeeeeee-0000-4000-8000-000000000002') returns jsonb
language sql as $$
  select jsonb_build_object('nazwa', 'Lista', 'stan_prawny', '2026-01-01', 'punkty', jsonb_build_array(
    jsonb_build_object('id', 'audyt', 'nazwa', 'Audyt', 'pytanie', p_pytanie, 'waga', 'krytyczny',
      'przepisy', jsonb_build_array(p_przepis))));
$$;
-- Wynik, jaki zapisałoby API po uruchomieniu silnika na aktualnej treści i tekście.
create function pg_temp.testuj(p_numer text, p_stan text) returns void language sql as $$
  select redacta.test_zapisz('lista_testow', p_numer, u.id, w.skrot, u.tekst_skrot, jsonb_build_object('audyt', p_stan), null)
  from redacta.wersje_list w join redacta.umowy_testowe u on u.lista_id = w.lista_id
  where w.lista_id = 'lista_testow' and w.numer = p_numer;
$$;

-- Szkic -----------------------------------------------------------------------------------------------------
select pg_temp.jako('ekspert@listy.example');
select is(redacta.lista_dodaj('lista_testow', 'Lista testów'), '1.0', 'nowa lista ma szkic 1.0');
select throws_ok($$select redacta.szkic_utworz('lista_testow')$$, 'RD409', 'szkic_istnieje', 'jeden szkic na listę');
select throws_ok(
  $$select redacta.szkic_zapisz('lista_testow', '1.0', 1, 'Zmiana przykładowa', pg_temp.tresc('A', 'nieznany'))$$,
  'RD422', 'niepelny_punkt', 'punkt musi wskazywać istniejący przepis'
);
select is(
  redacta.szkic_zapisz('lista_testow', '1.0', 1, 'Zmiana przykładowa', pg_temp.tresc('A')), 2, 'zapis podnosi rewizję'
);
select throws_ok(
  $$select redacta.szkic_zapisz('lista_testow', '1.0', 1, 'Zmiana przykładowa', pg_temp.tresc('B'))$$,
  'RD409', 'konflikt_wersji', 'drugi zapis z tą samą rewizją jest konfliktem'
);
select throws_ok(
  $$select redacta.umowa_testowa_zapisz(null, null, 'lista_testow', 'Umowa', false, 'Tekst', '{"audyt":"jest"}')$$,
  'RD422', 'fikcyjna', 'umowa testowa wymaga oświadczenia'
);
select isnt(
  redacta.umowa_testowa_zapisz(null, null, 'lista_testow', 'Umowa przykładowa', true, 'Tekst', '{"audyt":"jest"}',
    'eeeeeeee-0000-4000-8000-0000000000a1'),
  null, 'umowa testowa zapisana'
);
select is(
  redacta.umowa_testowa_zapisz(null, null, 'lista_testow', 'Umowa przykładowa', true, 'Tekst', '{"audyt":"jest"}',
    'eeeeeeee-0000-4000-8000-0000000000a1'),
  (select id from redacta.umowy_testowe where lista_id = 'lista_testow'), 'ponowione dodanie umowy zwraca tę samą, jedyną umowę'
);
select throws_ok(
  $$select redacta.umowa_testowa_zapisz(null, null, 'lista_testow', 'Umowa przykładowa', true, 'Inny tekst', '{"audyt":"jest"}',
    'eeeeeeee-0000-4000-8000-0000000000a1')$$,
  'RD409', 'operacja_uzyta', 'ta sama operacja z inną treścią jest konfliktem'
);
select is(
  redacta.regulacja_zapisz(null, null, 'Druga ustawa', '2', 'https://prawo.example/2', 'eeeeeeee-0000-4000-8000-0000000000a2'),
  redacta.regulacja_zapisz(null, null, 'Druga ustawa', '2', 'https://prawo.example/2', 'eeeeeeee-0000-4000-8000-0000000000a2'),
  'ponowione dodanie regulacji zwraca tę samą'
);
select throws_ok(
  $$select redacta.regulacja_zapisz(null, null, 'Trzecia ustawa', '2', 'https://prawo.example/2',
    'eeeeeeee-0000-4000-8000-0000000000a2')$$,
  'RD409', 'operacja_uzyta', 'operacja regulacji z inną treścią jest konfliktem'
);
select throws_ok(
  $$select redacta.wersja_opublikuj('lista_testow', '1.0', 2, null, null)$$, 'RD403', 'brak_roli', 'ekspert nie publikuje'
);

-- K1 i K2 ----------------------------------------------------------------------------------------------------
select pg_temp.jako('zatwierdza@listy.example');
select throws_ok(
  $$select redacta.wersja_opublikuj('lista_testow', '1.0', 2, null, null)$$, 'RD409', 'brak_testow',
  'K1: bez testów baza odmawia publikacji'
);
select throws_ok($$select pg_temp.testuj('1.0', 'jest')$$, 'RD403', 'brak_roli', 'zatwierdzający nie zapisuje wyników');

select pg_temp.jako('ekspert@listy.example');
select pg_temp.testuj('1.0', 'brak');
select is(
  (select redacta.ocena_testow(id) ->> 'zaliczone' from redacta.wersje_list where lista_id = 'lista_testow'),
  'false', 'R4: zły wynik punktu krytycznego nie zalicza testów'
);
select pg_temp.testuj('1.0', 'jest');
select is(
  (select redacta.ocena_testow(id) from redacta.wersje_list where lista_id = 'lista_testow'),
  '{"dokumenty":1,"sprawdzone":1,"rozne":0,"zaliczone":true}'::jsonb, 'testy zaliczone'
);
select is(
  redacta.szkic_zapisz('lista_testow', '1.0', 2, 'Zmiana po testach', pg_temp.tresc('B')), 3, 'zmiana punktu po testach'
);
select throws_ok(
  $$select redacta.test_zapisz('lista_testow', '1.0', (select id from redacta.umowy_testowe where lista_id = 'lista_testow'),
    'stary skrót', 'stary skrót', '{"audyt":"jest"}', null)$$,
  'RD409', 'konflikt_wersji', 'wynik starej treści nie jest zapisywany'
);
select pg_temp.jako('zatwierdza@listy.example');
select throws_ok(
  $$select redacta.wersja_opublikuj('lista_testow', '1.0', 3, null, null)$$, 'RD409', 'brak_testow',
  'K2: po zmianie punktu publikacja znów wymaga testów'
);

-- K6 i K7 ----------------------------------------------------------------------------------------------------
select pg_temp.jako('obie@listy.example');
select is(
  redacta.szkic_zapisz('lista_testow', '1.0', 3, 'Druga osoba', pg_temp.tresc('C')), 4, 'zapis dopisuje autora'
);
select pg_temp.testuj('1.0', 'jest');
select throws_ok(
  $$select redacta.wersja_opublikuj('lista_testow', '1.0', 4, null, ' ')$$, 'RD422', 'uzasadnienie',
  'K6: własny szkic bez uzasadnienia'
);
select throws_ok('select redacta.ustaw_wlasne_szkice(false)', 'RD403', 'brak_roli', 'ustawienie zmienia administrator');
select pg_temp.jako('administrator@listy.example');
select lives_ok('select redacta.ustaw_wlasne_szkice(false)', 'administrator wyłącza zatwierdzanie własnych szkiców');
select pg_temp.jako('obie@listy.example');
select throws_ok(
  $$select redacta.wersja_opublikuj('lista_testow', '1.0', 4, null, 'Uzasadnienie przykładowe')$$, 'RD403', 'wlasny_szkic',
  'K7: wyłączone zatwierdzanie własnych szkiców'
);
select pg_temp.jako('administrator@listy.example');
select lives_ok('select redacta.ustaw_wlasne_szkice(true)', 'administrator włącza je z powrotem');
select pg_temp.jako('obie@listy.example');
select isnt(
  redacta.wersja_opublikuj('lista_testow', '1.0', 4, null, 'Uzasadnienie przykładowe'), null, 'K6: z uzasadnieniem działa'
);
reset role;
select results_eq(
  $$select po ->> 'uzasadnienie', (po ->> 'wlasny_szkic')::boolean from redacta.dziennik where zdarzenie = 'lista.publikacja'$$,
  $$values ('Uzasadnienie przykładowe'::text, true)$$, 'K6: publikacja własnego szkicu jest w dzienniku'
);

-- K3 ---------------------------------------------------------------------------------------------------------
select pg_temp.jako('obie@listy.example');
select throws_ok(
  $$update redacta.wersje_list set tresc = pg_temp.tresc('X')$$, '42501', null, 'K3: rola aplikacji nie zmienia wersji w tabeli'
);
select throws_ok('delete from redacta.wersje_list', '42501', null, 'K3: rola aplikacji nie usuwa wersji');
select throws_ok(
  $$select redacta.szkic_zapisz('lista_testow', '1.0', 4, 'Zmiana przykładowa', pg_temp.tresc('X'))$$,
  'RD409', 'wersja_niezmienna', 'K3: funkcja nie zmienia opublikowanej wersji'
);
reset role;
select throws_ok(
  $$update redacta.wersje_list set tresc = pg_temp.tresc('X') where lista_id = 'lista_testow'$$,
  'RD409', 'wersja_niezmienna', 'K3: wyzwalacz zatrzymuje nawet właściciela tabeli'
);
select throws_ok(
  $$update redacta.wersje_list set stan = 'wycofana', numer = '9.0' where lista_id = 'lista_testow'$$,
  'RD409', 'wersja_niezmienna', 'K3: przy wycofaniu nie zmienia się nic poza stanem'
);
select throws_ok(
  $$delete from redacta.wersje_list where lista_id = 'lista_testow'$$, 'RD409', 'wersja_niezmienna',
  'K3: opublikowanej wersji nie da się usunąć'
);

-- Następna wersja i wycofanie ----------------------------------------------------------------------------------
select pg_temp.jako('ekspert@listy.example');
select is(redacta.szkic_utworz('lista_testow'), '1.1', 'szkic następnej wersji');
select pg_temp.testuj('1.1', 'jest');
select pg_temp.jako('zatwierdza@listy.example');
select is(
  redacta.wersja_opublikuj('lista_testow', '1.1', 1, (now() at time zone 'Europe/Warsaw')::date + 2, null),
  ((now() at time zone 'Europe/Warsaw')::date + 2)::timestamp at time zone 'Europe/Warsaw',
  'publikacja z datą działa od północy w Warszawie'
);
select is(
  (select numer from redacta.wersje_list where id = redacta.wersja_obowiazujaca('lista_testow')), '1.0',
  'do tego czasu obowiązuje poprzednia'
);
select lives_ok($$select redacta.wersja_wycofaj('lista_testow', '1.0')$$, 'wycofanie wersji');
select is(redacta.wersja_obowiazujaca('lista_testow'), null, 'po wycofaniu jedynej lista nie ma wersji');
select throws_ok($$select redacta.wersja_wycofaj('lista_testow', '1.0')$$, 'RD409', 'nie_opublikowana', 'drugie wycofanie');
reset role;
select throws_ok(
  $$update redacta.wersje_list set stan = 'opublikowana' where lista_id = 'lista_testow' and numer = '1.0'$$,
  'RD409', 'wersja_niezmienna', 'wycofana wersja nie wraca'
);

-- Licencje -----------------------------------------------------------------------------------------------------
select isnt_empty($$select 1 from redacta.listy where id = 'umowa_powierzenia'$$, 'lista z dotychczasowych licencji jest w bazie');
select throws_ok(
  $$update redacta.licencje set listy = array['nie_ma']$$, 'RD422', 'listy', 'licencja nie wskaże listy spoza bazy'
);

select * from finish();
rollback;
