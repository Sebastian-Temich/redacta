-- Osoby, stanowiska, zaproszenia i role ISKT (W-05).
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
-- Skrót tokenu zaproszenia i identyfikator osoby po adresie.
create function public.skrot(p text) returns text language sql as $$ select encode(sha256(p::bytea), 'hex') $$;
create function public.osoba(p_email text) returns uuid language sql as $$ select id from redacta.osoby where email = p_email $$;
-- Treść odmowy razem ze szczegółami, których throws_ok nie sprawdza.
create function public.szczegoly(p_sql text) returns text language plpgsql as $$
declare
  v text;
begin
  execute p_sql;
  return null;
exception when others then
  get stacked diagnostics v = pg_exception_detail;
  return sqlerrm || ': ' || v;
end;
$$;
grant execute on function public.skrot(text), public.osoba(text), public.szczegoly(text) to authenticated;

insert into redacta.organizacje (id, nazwa, nip, typ) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Organizacja A', '3333333333', 'firma'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'Organizacja B', '4444444444', 'firma');
insert into redacta.jednostki (id, organizacja_id, nazwa, stanowiska) values
  ('aaaaaaaa-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'A1', 3),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000001', 'A2', 1),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000001', 'B1', 3);
insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy)
  select id, 'aktywna', current_date - 1, current_date + 100, current_date - 1, '{umowa_powierzenia}'
  from redacta.organizacje where nazwa like 'Organizacja _';
select pg_temp.konto('admin@iskt.example', 'aal2');
insert into redacta.role_iskt (user_id, rola) select id, 'administrator' from auth.users where email = 'admin@iskt.example';
select pg_temp.konto('ma-konto@a.example', 'aal1');

select pg_temp.jako('admin@iskt.example');
select throws_ok(sql, 'RD422', kod, 'dodanie osoby, błąd pola: ' || kod) from (values
  ($$select redacta.osoba_dodaj('aaaaaaaa-0000-4000-8000-000000000002', ' x ', 'o1@a.example', 'iod', skrot('1'))$$, 'imie_nazwisko'),
  ($$select redacta.osoba_dodaj('aaaaaaaa-0000-4000-8000-000000000002', 'Osoba', 'bez-malpy', 'iod', skrot('1'))$$, 'email'),
  ($$select redacta.osoba_dodaj('aaaaaaaa-0000-4000-8000-000000000002', 'Osoba', null, 'iod', skrot('1'))$$, 'email'),
  ($$select redacta.osoba_dodaj('aaaaaaaa-0000-4000-8000-000000000002', 'Osoba', 'o1@a.example', 'szef', skrot('1'))$$, 'rola')
) as t (sql, kod);
select throws_ok($$select redacta.osoba_dodaj(gen_random_uuid(), 'Osoba', 'o1@a.example', 'iod', skrot('1'))$$,
  'RD404', 'nie_znaleziono', 'dodanie do nieistniejącej jednostki');

select is(
  redacta.osoba_dodaj('aaaaaaaa-0000-4000-8000-000000000002', 'Osoba 1', ' O1@A.example ', 'iod', skrot('1')) ->> 'stan',
  'zaproszona', 'osoba bez konta jest zaproszona'
);
select results_eq(
  $$select wazne_do, wysylka from redacta.zaproszenia where osoba_id = osoba('o1@a.example')$$,
  $$select now() + interval '7 days', 'czeka'$$, 'zaproszenie jest ważne 7 dni'
);
select is(
  redacta.osoba_dodaj('aaaaaaaa-0000-4000-8000-000000000002', 'Ma Konto', 'ma-konto@a.example', 'uzytkownik', skrot('2'))
    - 'osoba_id',
  '{"stan": "aktywna", "zaproszenie_id": null}'::jsonb, 'osoba z kontem ma dostęp od razu'
);
select throws_ok(
  $$select redacta.osoba_dodaj('aaaaaaaa-0000-4000-8000-000000000002', 'Osoba 1', 'o1@a.example', 'iod', skrot('3'))$$,
  'RD409', 'osoba_istnieje', 'powtórzony adres w organizacji'
);
select is(
  szczegoly($$select redacta.osoba_dodaj('bbbbbbbb-0000-4000-8000-000000000002', 'Osoba 1', 'o1@a.example', 'iod', skrot('3'))$$),
  'osoba_w_innej_organizacji: Organizacja A', 'adres z innej organizacji: odmowa z jej nazwą'
);

select lives_ok(
  $$select redacta.osoba_dodaj('aaaaaaaa-0000-4000-8000-000000000002', 'Osoba 3', 'o3@a.example', 'uzytkownik', skrot('4'))$$,
  'trzecie stanowisko'
);
select throws_ok(
  $$select redacta.osoba_dodaj('aaaaaaaa-0000-4000-8000-000000000002', 'Osoba 4', 'o4@a.example', 'uzytkownik', skrot('5'))$$,
  'RD409', 'brak_stanowisk', 'W-05/K3: czwarta osoba na 3 stanowiskach'
);
select is(osoba('o4@a.example'), null, 'W-05/K3: nic się nie zapisuje');
select throws_ok(
  $$select redacta.organizacja_zapisz('aaaaaaaa-0000-4000-8000-000000000001', 1, 'Organizacja A', '3333333333', 'firma', null,
    '[{"id":"aaaaaaaa-0000-4000-8000-000000000002","nazwa":"A1","stanowiska":2}]')$$,
  'RD409', 'osob_wiecej_niz_stanowisk', 'stanowisk nie może być mniej niż osób'
);

-- Cofnięcie i przywrócenie -----------------------------------------------------------------------------------
select lives_ok($$select redacta.osoba_cofnij(osoba('ma-konto@a.example'))$$, 'cofnięcie');
select throws_ok($$select redacta.osoba_cofnij(osoba('ma-konto@a.example'))$$, 'RD409', 'juz_cofnieta', 'drugie cofnięcie');
reset role;
select pg_temp.jako('ma-konto@a.example');
select is(redacta.moj_dostep() ->> 'stan', 'cofniety', 'W-05/K4: następne zapytanie osoby dostaje stan cofnięty');
reset role;
select pg_temp.jako('admin@iskt.example');
select lives_ok(
  $$select redacta.osoba_dodaj('aaaaaaaa-0000-4000-8000-000000000002', 'Osoba 4', 'o4@a.example', 'uzytkownik', skrot('5'))$$,
  'W-05/K4: stanowisko cofniętej osoby jest wolne'
);
select throws_ok($$select redacta.osoba_przywroc(osoba('ma-konto@a.example'))$$, 'RD409', 'brak_stanowisk',
  'przywrócenie bez wolnego stanowiska');
select lives_ok($$select redacta.osoba_cofnij(osoba('o4@a.example'))$$, 'zwolnienie stanowiska');
select lives_ok($$select redacta.osoba_przywroc(osoba('ma-konto@a.example'))$$, 'przywrócenie');
select throws_ok($$select redacta.osoba_przywroc(osoba('ma-konto@a.example'))$$, 'RD409', 'nie_cofnieta', 'przywrócenie aktywnej');
select results_eq($$select stan, cofnieto from redacta.osoby where email = 'ma-konto@a.example'$$,
  $$values ('aktywna', null::timestamptz)$$, 'przywrócona osoba z kontem jest aktywna');
select throws_ok($$select redacta.osoba_cofnij(gen_random_uuid())$$, 'RD404', 'nie_znaleziono', 'cofnięcie nieistniejącej');

-- Zmiana roli i jednostki --------------------------------------------------------------------------------------
select lives_ok(
  $$select redacta.osoba_zmien(osoba('ma-konto@a.example'), 'aaaaaaaa-0000-4000-8000-000000000003', 'iod')$$, 'zmiana roli i jednostki'
);
select results_eq(
  $$select przed - 'stan', po - 'stan' from redacta.dziennik where zdarzenie = 'osoba.zmiana'$$,
  $$values ('{"rola":"uzytkownik","jednostka_id":"aaaaaaaa-0000-4000-8000-000000000002"}'::jsonb,
    '{"rola":"iod","jednostka_id":"aaaaaaaa-0000-4000-8000-000000000003"}'::jsonb)$$,
  'zmiana roli jest w dzienniku z obiema wartościami'
);
select throws_ok($$select redacta.osoba_zmien(osoba('o1@a.example'), 'aaaaaaaa-0000-4000-8000-000000000003', 'iod')$$,
  'RD409', 'brak_stanowisk', 'przeniesienie do pełnej jednostki');
select throws_ok($$select redacta.osoba_zmien(osoba('o1@a.example'), 'bbbbbbbb-0000-4000-8000-000000000002', 'iod')$$,
  'RD404', 'nie_znaleziono', 'przeniesienie do innej organizacji');
select throws_ok($$select redacta.osoba_zmien(osoba('o1@a.example'), 'aaaaaaaa-0000-4000-8000-000000000002', 'szef')$$,
  'RD422', 'rola', 'nieznana rola');

-- Zaproszenia -----------------------------------------------------------------------------------------------------
select lives_ok($$select redacta.zaproszenie_ponow(osoba('o1@a.example'), skrot('nowy'))$$, 'ponowienie zaproszenia');
select throws_ok($$select redacta.zaproszenie_ponow(osoba('ma-konto@a.example'), skrot('x'))$$,
  'RD409', 'nie_zaproszona', 'osoba z dostępem nie dostaje zaproszenia');
select lives_ok(
  $$select redacta.zaproszenie_wynik((select id from redacta.zaproszenia where osoba_id = osoba('o1@a.example')), false)$$,
  'zapis nieudanej wysyłki'
);
select results_eq($$select wysylka from redacta.zaproszenia where osoba_id = osoba('o1@a.example')$$, array['blad'],
  'zostaje jedno zaproszenie ze stanem wysyłki');
select results_eq(
  $$select kto, obiekt_id, przed, po from redacta.dziennik where zdarzenie = 'zaproszenie.wynik'$$,
  $$select auth.uid(), osoba('o1@a.example'), '{"wysylka":"czeka"}'::jsonb, '{"wysylka":"blad"}'::jsonb$$,
  'W-05 R8: wynik wysyłki jest w dzienniku'
);
select throws_ok($$select redacta.zaproszenie_wynik(gen_random_uuid(), true)$$, 'RD404', 'nie_znaleziono', 'nieznane zaproszenie');
reset role;
set local role service_role;
select is(redacta.zaproszenie_sprawdz(encode(sha256('1'), 'hex')), null, 'poprzednie zaproszenie nie działa');
select is(redacta.zaproszenie_sprawdz(encode(sha256('nowy'), 'hex')),
  '{"email":"o1@a.example","imie_nazwisko":"Osoba 1","organizacja":"Organizacja A"}'::jsonb, 'nowe zaproszenie działa');
reset role;
update redacta.zaproszenia set wazne_do = now() where token_skrot = skrot('nowy');
set local role service_role;
select is(redacta.zaproszenie_sprawdz(encode(sha256('nowy'), 'hex')), null, 'zaproszenie po terminie nie działa');
reset role;

-- Konto potwierdzone w chwili dodawania osoby -----------------------------------------------------------------------------
-- Wynik wyścigu: osoba ma potwierdzone konto, ale wiersz bez dowiązania.
select pg_temp.konto('wyscig1@b.example', 'aal1');
select pg_temp.konto('wyscig2@b.example', 'aal1');
insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan) values
  ('bbbbbbbb-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002', 'Osoba W1', 'wyscig1@b.example', 'iod', 'cofnieta'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002', 'Osoba W2', 'wyscig2@b.example', 'iod', 'zaproszona');
insert into redacta.zaproszenia (osoba_id, token_skrot) values (osoba('wyscig2@b.example'), skrot('wyscig2'));
select pg_temp.jako('admin@iskt.example');
select lives_ok($$select redacta.osoba_przywroc(osoba('wyscig1@b.example'))$$, 'przywrócenie osoby z niedowiązanym kontem');
select is(redacta.zaproszenie_ponow(osoba('wyscig2@b.example'), skrot('w2')), null, 'osoba z kontem nie dostaje zaproszenia');
reset role;
select results_eq(
  $$select o.stan, o.user_id = u.id from redacta.osoby o join auth.users u using (email)
    where o.email like 'wyscig_@b.example' order by o.email$$,
  $$values ('aktywna', true), ('aktywna', true)$$, 'przywrócenie i ponowienie zaproszenia dowiązują potwierdzone konto'
);
select is_empty($$select 1 from redacta.zaproszenia where osoba_id = osoba('wyscig2@b.example')$$, 'stare zaproszenie znika');
select is((select po ->> 'stan' from redacta.dziennik where zdarzenie = 'osoba.powiazanie'), 'aktywna', 'dowiązanie jest w dzienniku');

-- Dziennik nie wskazuje osób --------------------------------------------------------------------------------------------
select is_empty(
  $$select 1 from redacta.dziennik where zdarzenie like 'osoba.%'
    and (concat(przed, po) ilike '%example%' or concat(przed, po) ilike '%Osoba%')$$,
  'wpisy o osobach nie mają nazwiska ani adresu'
);
select is((select count(*) from redacta.dziennik where zdarzenie = 'osoba.dodanie'), 4::bigint,
  'odrzucone operacje nie zostawiają wpisu');

-- Role ISKT ---------------------------------------------------------------------------------------------------------------
select pg_temp.konto('drugi@iskt.example', 'aal2');
select pg_temp.jako('admin@iskt.example');
select set_config('test.admin', auth.uid()::text, true);
select set_config('test.drugi', (select user_id::text from redacta.osoby limit 0), true);
reset role;
select set_config('test.drugi', (select id::text from auth.users where email = 'drugi@iskt.example'), true);
select pg_temp.jako('admin@iskt.example');
select throws_ok($$select redacta.iskt_ustaw_role(current_setting('test.admin')::uuid, null, '{ekspert}')$$,
  'RD409', 'ostatni_administrator', 'ostatniego administratora nie można wyłączyć');
select throws_ok($$select redacta.iskt_ustaw_role(current_setting('test.drugi')::uuid, null, '{szef}')$$, 'RD422', 'rola', 'nieznana rola ISKT');
select throws_ok($$select redacta.iskt_ustaw_role(gen_random_uuid(), null, '{ekspert}')$$, 'RD404', 'nie_znaleziono', 'rola bez konta');
select lives_ok(
  $$select redacta.iskt_ustaw_role(current_setting('test.drugi')::uuid, 'Druga Osoba', '{ekspert,administrator}')$$, 'nadanie dwóch ról'
);
select results_eq(
  $$select przed, po from redacta.dziennik where zdarzenie = 'iskt.role'$$,
  $$values ('{"role":[]}'::jsonb, '{"role":["administrator","ekspert"]}'::jsonb)$$, 'role są w dzienniku'
);
select is((select imie_nazwisko from redacta.konta where user_id = current_setting('test.drugi')::uuid), 'Druga Osoba', 'konto ISKT jest imienne');
select lives_ok(
  format($$select redacta.iskt_ustaw_role(current_setting('test.drugi')::uuid, %L, '{ekspert,administrator}')$$, nazwisko),
  'zapis tych samych ról, nazwisko: ' || nazwisko
) from (values ('Druga Osoba'), ('Nowe Nazwisko')) as t (nazwisko);
select results_eq(
  $$select kto, obiekt_id::text, przed, po from redacta.dziennik where zdarzenie = 'iskt.nazwisko' order by id$$,
  $$select auth.uid(), current_setting('test.drugi'), null::jsonb, '{"zmieniono":"imie_nazwisko"}'::jsonb
    from generate_series(1, 2)$$,
  'W-05 R8: nadanie i zmiana nazwiska konta ISKT są w dzienniku bez nazwiska, a zapis bez zmian nie'
);
select lives_ok($$select redacta.iskt_ustaw_role(current_setting('test.admin')::uuid, null, '{}')$$,
  'przy dwóch administratorach jednego można wyłączyć');
select throws_ok($$select redacta.osoba_cofnij(gen_random_uuid())$$, 'RD403', 'brak_roli', 'odebrana rola działa od następnego zapytania');
reset role;

set local role service_role;
select throws_ok($$select redacta.pierwszy_administrator(current_setting('test.admin')::uuid, 'Osoba')$$,
  'RD409', 'administrator_istnieje', 'pierwszy administrator: odmowa, gdy już jest');
reset role;
delete from redacta.role_iskt;
set local role service_role;
select lives_ok($$select redacta.pierwszy_administrator(current_setting('test.admin')::uuid, 'Pierwsza Osoba')$$, 'pierwszy administrator');
reset role;
select results_eq('select user_id::text, rola from redacta.role_iskt',
  $$select current_setting('test.admin'), 'administrator'$$, 'pierwszy administrator ma rolę');

select * from finish();
rollback;
