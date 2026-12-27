-- W-11/K4, K7, K8 i W-08/K4 w bazie: decyzje tylko przez funkcję, tylko własne i bez pola na treść dokumentu.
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

-- Nowa kolumna wymaga dopisania tutaj, więc pole na tekst, cytat albo komentarz nie powstanie niezauważone.
select columns_are(
  'redacta', 'decyzje',
  array['osoba_id', 'sprawdzenie_id', 'punkt_id', 'numer', 'decyzja', 'powod', 'kiedy'],
  'tabela decyzji nie ma pola na treść dokumentu'
);

insert into redacta.listy (id, nazwa) values ('lista_dec', 'Lista decyzji');
insert into redacta.wersje_list (lista_id, numer, stan, obowiazuje_od, tresc)
  values ('lista_dec', '1.0', 'opublikowana', now() - interval '1 day', '{"nazwa": "Lista", "stan_prawny": "2026-01-01",
    "punkty": [{"id": "polecenie", "waga": "krytyczny"}, {"id": "audyt", "waga": "istotny"}]}');
insert into redacta.organizacje (id, nazwa, nip, typ) values
  ('dddddddd-0000-4000-8000-000000000001', 'Gmina Decyzji A', '3333333333', 'samorzad'),
  ('dddddddd-0000-4000-8000-000000000002', 'Gmina Decyzji B', '4444444444', 'samorzad');
insert into redacta.jednostki (id, organizacja_id, nazwa)
  select id, id, 'Urząd' from redacta.organizacje where nazwa like 'Gmina Decyzji _';
insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy)
  select id, 'aktywna', current_date - 100, current_date + 100, current_date - 100, array['lista_dec']
  from redacta.organizacje where nazwa like 'Gmina Decyzji _';
insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan)
  select id, id, 'Osoba Przykładowa', lower(right(nazwa, 1)) || '@dec.example', 'uzytkownik', 'zaproszona'
  from redacta.organizacje where nazwa like 'Gmina Decyzji _';
insert into auth.users (id, email, encrypted_password, email_confirmed_at) values
  ('dddddddd-0000-4000-8000-0000000000a1', 'a@dec.example', 'x', now()),
  ('dddddddd-0000-4000-8000-0000000000a2', 'b@dec.example', 'x', now());
insert into auth.sessions (id, user_id, created_at, aal)
  select id, id, now(), 'aal1' from auth.users where email like '%@dec.example';

-- Zapis decyzji w sprawdzeniu osoby A.
create function pg_temp.zdecyduj(p_punkt text, p_numer integer, p_decyzja text, p_powod text default null, p_skrot text default null)
returns timestamptz language sql as $$
  select redacta.decyzja_zapisz('dddddddd-0000-4000-8000-0000000000c1', p_punkt, p_numer, p_decyzja, p_powod, p_skrot);
$$;

select pg_temp.jako('a@dec.example');
select lives_ok(
  $$select redacta.sprawdzenie_zapisz('dddddddd-0000-4000-8000-0000000000c1', 'lista_dec', '1.0', 'dokument',
    repeat('a', 64), '{"audyt": "brak", "polecenie": "jest"}')$$, 'osoba A zapisuje sprawdzenie'
);
select throws_ok(
  $$select pg_temp.zdecyduj('polecenie', 1, 'pominieto')$$, 'RD422', 'brak_powodu', 'K4: krytyczny bez powodu'
);
select throws_ok(
  $$select pg_temp.zdecyduj('polecenie', 1, 'pominieto', 'wolny tekst')$$, 'RD422', 'niepoprawne_dane', 'powód spoza listy'
);
select throws_ok(
  $$select pg_temp.zdecyduj('audyt', 1, null, 'uzgodnienie')$$, 'RD422', 'niepoprawne_dane', 'powód bez pominięcia'
);
select throws_ok(
  $$select pg_temp.zdecyduj('audyt', 1, 'sprawdzone')$$, 'RD422', 'niepoprawne_dane', 'K8: brakujący zapis nie jest sprawdzony'
);
select is_empty('select 1 from redacta.decyzje', 'odmowy niczego nie zapisały');

select lives_ok($$select pg_temp.zdecyduj('polecenie', 1, 'pominieto', 'uzgodnienie')$$, 'K4: krytyczny z powodem');
select lives_ok($$select pg_temp.zdecyduj('audyt', 2, 'komentarz', null, repeat('b', 64))$$, 'komentarz ze skrótem');
select lives_ok($$select pg_temp.zdecyduj('audyt', 2, 'komentarz', null, repeat('b', 64))$$, 'K7: ponowienie jest przyjęte');
select results_eq('select count(*) from redacta.decyzje', array[2::bigint], 'K7: ponowienie niczego nie dodaje');
select throws_ok(
  $$select pg_temp.zdecyduj('audyt', 2, 'wstawiono')$$, 'RD409', 'operacja_uzyta', 'inna decyzja pod tym samym numerem'
);
select is(redacta.sprawdzenia_moje() -> 0 ->> 'skrot', repeat('b', 64), 'skrót dokumentu po zmianie Redacty');
select is(
  redacta.sprawdzenia_moje() -> 0 -> 'decyzje',
  '{"audyt": {"decyzja": "komentarz", "powod": null}, "polecenie": {"decyzja": "pominieto", "powod": "uzgodnienie"}}'::jsonb,
  'W-08/K4: historia ma decyzje'
);
select lives_ok($$select pg_temp.zdecyduj('audyt', 3, null)$$, 'cofnięcie');
select throws_ok(
  $$select pg_temp.zdecyduj('audyt', 2, 'komentarz', null, repeat('b', 64))$$, 'RD409', 'operacja_uzyta',
  'spóźnione żądanie nie przywraca cofniętej decyzji'
);
select is(redacta.sprawdzenia_moje() -> 0 -> 'decyzje' -> 'audyt', null, 'cofniętej decyzji nie ma w historii');
select throws_ok($$select pg_temp.zdecyduj('nie-ma', 1, 'komentarz')$$, 'RD404', 'nie_znaleziono', 'nieznany punkt');
select throws_ok(
  $$update redacta.decyzje set decyzja = 'sprawdzone'$$, '42501', null, 'zapis tylko przez funkcję'
);

select pg_temp.jako('b@dec.example');
select is_empty('select 1 from redacta.decyzje', 'osoba B nie widzi decyzji A');
select throws_ok(
  $$select pg_temp.zdecyduj('audyt', 9, 'komentarz')$$, 'RD404', 'nie_znaleziono', 'osoba B nie zmieni sprawdzenia A'
);
reset role;

update redacta.licencje set wazna_do = (now() at time zone 'Europe/Warsaw')::date - 15
  where organizacja_id = 'dddddddd-0000-4000-8000-000000000001';
select pg_temp.jako('a@dec.example');
select throws_ok(
  $$select pg_temp.zdecyduj('audyt', 4, 'komentarz')$$, 'RD403', 'licencja_wygasla', 'po wygaśnięciu nie ma zapisu decyzji'
);
reset role;

select * from finish();
rollback;
