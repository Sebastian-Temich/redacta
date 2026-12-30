-- Osoba indywidualna i demo z limitem sprawdzeń (W-22, ADR-008).
begin;
select * from no_plan();

create function pg_temp.konto(p_email text, p_imie text default 'Osoba Przykładowa', p_potwierdzone boolean default true)
returns uuid language plpgsql as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, encrypted_password, email_confirmed_at)
    values (v_id, p_email, 'x', case when p_potwierdzone then now() end);
  insert into auth.sessions (id, user_id, created_at, aal) values (v_id, v_id, now(), 'aal2');
  if p_imie is not null then
    insert into redacta.konta (user_id, imie_nazwisko) values (v_id, p_imie);
  end if;
  return v_id;
end;
$$;
create function pg_temp.jako(p_email text) returns void language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
      'sub', u.id, 'session_id', s.id, 'aal', 'aal2', 'role', 'authenticated')::text, true)
  from auth.users u join auth.sessions s on s.user_id = u.id where u.email = p_email;
  perform set_config('role', 'authenticated', true);
end;
$$;
-- Włączenie demo z kompletem zgód; ślad w testach to zwykły skrót, bo klucz zna tylko API.
create function public.demo(p_slad text) returns jsonb language sql as $$
  select redacta.demo_wlacz('{praca_zawodowa,regulamin_demo,dokumenty_fikcyjne}', '1.0', encode(sha256(p_slad::bytea), 'hex'));
$$;
create function public.start(p_nr integer, p_lista text default 'lista_demo') returns jsonb language sql as $$
  select redacta.sprawdzenie_start(('dddddddd-0000-4000-8000-' || lpad(p_nr::text, 12, '0'))::uuid, p_lista);
$$;
create function public.zapis(p_nr integer) returns timestamptz language sql as $$
  select redacta.sprawdzenie_zapisz(('dddddddd-0000-4000-8000-' || lpad(p_nr::text, 12, '0'))::uuid, 'lista_demo', '1.0',
    'dokument', repeat('a', 64), '{"audyt": "brak"}');
$$;
grant execute on function public.demo(text), public.start(integer, text), public.zapis(integer) to authenticated;

insert into redacta.listy (id, nazwa) values ('lista_demo', 'Lista demo'), ('lista_szkic', 'Lista bez wersji');
insert into redacta.wersje_list (lista_id, numer, stan, obowiazuje_od, tresc)
  select id, '1.0', case id when 'lista_demo' then 'opublikowana' else 'szkic' end,
    case id when 'lista_demo' then now() - interval '1 day' end,
    '{"nazwa": "Lista", "stan_prawny": "2026-01-01", "punkty": [{"id": "audyt", "wzor": "Wzór", "waga": "istotny"}]}'
  from redacta.listy where id in ('lista_demo', 'lista_szkic');

-- Typ klienta i licencja ------------------------------------------------------------------------------------------
select throws_ok(format($$insert into redacta.organizacje (nazwa, typ) values ('Bez NIP', %L)$$, typ), '23514', null,
  typ || ' nadal wymaga NIP') from (values ('samorzad'), ('firma')) as t (typ);
select throws_ok($$insert into redacta.organizacje (nazwa, nip, typ) values ('Zły NIP', '1234567890', 'firma')$$, '23514', null,
  'NIP nadal ma sprawdzaną sumę');
insert into redacta.organizacje (id, nazwa, nip, typ) values
  ('dddddddd-0000-4000-8000-000000000001', 'Organizacja D', '3333333333', 'firma');
insert into redacta.jednostki (id, organizacja_id, nazwa)
  values ('dddddddd-0000-4000-8000-000000000002', 'dddddddd-0000-4000-8000-000000000001', 'D1');
select throws_ok(
  $$insert into redacta.licencje (organizacja_id, rodzaj) values ('dddddddd-0000-4000-8000-000000000001', 'demo')$$,
  '23514', null, 'demo wymaga limitu'
);
select throws_ok(
  $$insert into redacta.licencje (organizacja_id, limit_sprawdzen) values ('dddddddd-0000-4000-8000-000000000001', 5)$$,
  '23514', null, 'licencja organizacji nie ma limitu'
);
insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, listy) values
  ('dddddddd-0000-4000-8000-000000000001', 'aktywna', current_date - 1, current_date + 100, current_date - 1, '{lista_demo}');
insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan) values
  ('dddddddd-0000-4000-8000-000000000001', 'dddddddd-0000-4000-8000-000000000002', 'Osoba D', 'd@org.example', 'iod', 'zaproszona'),
  ('dddddddd-0000-4000-8000-000000000001', 'dddddddd-0000-4000-8000-000000000002', 'Osoba C', 'cofnieta@org.example', 'iod', 'cofnieta');

select pg_temp.konto(email) from (values
  ('demo@osoba.example'), ('druga@osoba.example'), ('d@org.example'), ('cofnieta@org.example'), ('admin@iskt.example'),
  ('ekspert@iskt.example')
) as t (email);
select pg_temp.konto('bez-imienia@osoba.example', null), pg_temp.konto('niepotwierdzone@osoba.example', 'Osoba', false);
insert into redacta.role_iskt (user_id, rola)
  select id, split_part(replace(email, 'admin@', 'administrator@'), '@', 1) from auth.users where email like '%@iskt.example';

-- Odmowy włączenia -------------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok($$select redacta.demo_wlacz('{}', '1.0', repeat('a', 64))$$, '42501', null, 'gość nie włącza demo');
select throws_ok($$select redacta.sprawdzenie_start(gen_random_uuid(), 'lista_demo')$$, '42501', null, 'gość nie zaczyna sprawdzenia');
reset role;
set local role service_role;
select throws_ok($$select redacta.demo_wlacz('{}', '1.0', repeat('a', 64))$$, '42501', null, 'rola systemowa nie włącza demo');
select throws_ok($$select redacta.sprawdzenie_start(gen_random_uuid(), 'lista_demo')$$, '42501', null,
  'rola systemowa nie zaczyna sprawdzenia');
reset role;
set local role authenticated;
select throws_ok($$select demo('x')$$, 'RD401', 'brak_sesji', 'demo wymaga sesji');
select throws_ok($$select start(1)$$, 'RD401', 'brak_sesji', 'start wymaga sesji');

select pg_temp.jako('niepotwierdzone@osoba.example');
select throws_ok($$select demo('x')$$, 'RD403', 'brak_dostepu', 'demo wymaga potwierdzonego adresu');
select pg_temp.jako('bez-imienia@osoba.example');
select throws_ok($$select demo('x')$$, 'RD422', 'imie_nazwisko', 'demo wymaga imienia i nazwiska konta');
select pg_temp.jako('d@org.example');
select throws_ok($$select demo('x')$$, 'RD409', 'dostep_organizacji', 'R5: osoba organizacji nie włącza demo');
select pg_temp.jako('cofnieta@org.example');
select throws_ok($$select demo('x')$$, 'RD409', 'dostep_organizacji', 'cofnięty dostęp nie zamienia się w demo');
select pg_temp.jako('demo@osoba.example');
select throws_ok(format($$select redacta.demo_wlacz(%L, '1.0', repeat('a', 64))$$, zgody), 'RD422', 'zgody', 'brak zgody: ' || coalesce(zgody, 'NULL'))
from (values
  (null), ('{}'), ('{praca_zawodowa,regulamin_demo}'), ('{praca_zawodowa,dokumenty_fikcyjne}'), ('{regulamin_demo,dokumenty_fikcyjne}')
) as t (zgody);
select throws_ok(
  $$select redacta.demo_wlacz('{praca_zawodowa,regulamin_demo,dokumenty_fikcyjne}', '1.0', 'demo@osoba.example')$$,
  'RD422', 'niepoprawne_dane', 'ślad to skrót, a nie adres'
);
select throws_ok($$select start(1)$$, 'RD403', 'brak_dostepu', 'bez demo nie ma sprawdzeń');
reset role;
select is_empty($$select 1 from redacta.organizacje where typ = 'osoba'$$, 'odmowy niczego nie zostawiają');

-- Włączenie ------------------------------------------------------------------------------------------------------------
select pg_temp.jako('demo@osoba.example');
select is(demo('demo'), '{"stan": "probna", "plan": "demo", "listy": ["lista_demo"], "demo": {"wykorzystane": 0, "limit": 5},
  "wazna_do": null, "pelny_dostep_do": null, "organizacja": null, "jednostka": null}'::jsonb,
  'demo ma limit 5, listy opublikowane i nie ma daty końca');
select is(demo('demo') -> 'demo' ->> 'limit', '5', 'ponowienie daje ten sam wynik');
reset role;
select results_eq(
  $$select o.typ, o.nip, l.rodzaj, l.limit_sprawdzen, l.wazna_do, sum(j.stanowiska)::integer
    from redacta.organizacje o join redacta.licencje l on l.organizacja_id = o.id join redacta.jednostki j on j.organizacja_id = o.id
    where o.typ = 'osoba' group by 1, 2, 3, 4, 5$$,
  $$values ('osoba', null::text, 'demo', 5, null::date, 1)$$, 'jest jeden klient indywidualny z jednym stanowiskiem'
);
select set_eq(
  $$select z.zgoda from redacta.zgody_demo z join auth.users u on u.id = z.user_id
    where u.email = 'demo@osoba.example' and z.wersja = '1.0' and z.wyrazono = now()$$,
  array['praca_zawodowa', 'regulamin_demo', 'dokumenty_fikcyjne'], 'trzy zgody mają wersję i czas'
);
select is_empty(
  $$select 1 from redacta.dziennik where concat(przed, po) ilike '%example%' or concat(przed, po) ilike '%Osoba P%'$$,
  'dziennik nie ma adresu ani nazwiska'
);
select is((select count(*) from redacta.dziennik where zdarzenie = 'demo.wlaczenie'), 1::bigint, 'włączenie demo jest w dzienniku raz');

-- Listy liczą się na bieżąco.
update redacta.wersje_list set stan = 'opublikowana', obowiazuje_od = now() where lista_id = 'lista_szkic';
select pg_temp.jako('demo@osoba.example');
select ok(redacta.moj_dostep() -> 'listy' ? 'lista_szkic', 'nowa opublikowana lista jest w demo od razu');
reset role;

-- Limit ------------------------------------------------------------------------------------------------------------------
select pg_temp.jako('demo@osoba.example');
select throws_ok($$select start(1, 'nie_ma')$$, 'RD403', 'lista_spoza_licencji', 'start na nieznanej liście');
select throws_ok($$select redacta.sprawdzenie_start(null, 'lista_demo')$$, 'RD422', 'niepoprawne_dane', 'start bez identyfikatora');
select is(start(nr), jsonb_build_object('demo', jsonb_build_object('wykorzystane', nr, 'limit', 5)), 'start ' || nr)
from generate_series(1, 4) as nr;
select is(start(4) -> 'demo' ->> 'wykorzystane', '4', 'K4: ten sam identyfikator nie zużywa drugi raz');
select lives_ok('select zapis(4)', 'zapis po starcie');
select is(redacta.moj_dostep() -> 'demo' ->> 'wykorzystane', '4', 'zapis po starcie nie zużywa drugi raz');
select lives_ok('select zapis(5)', 'zapis bez startu jest przyjęty');
select is(redacta.moj_dostep() -> 'demo' ->> 'wykorzystane', '5', 'zapis bez startu zużywa sprawdzenie');
select throws_ok('select start(6)', 'RD403', 'limit_demo', 'szósty start');
select throws_ok('select zapis(6)', 'RD403', 'limit_demo', 'szósty zapis bez startu');
select is(start(5) -> 'demo' ->> 'wykorzystane', '5', 'po limicie ponowienie zaczętego sprawdzenia działa');
select lives_ok('select zapis(3)', 'po limicie wynik zaczętego sprawdzenia się zapisuje');
select is(redacta.moj_dostep() ->> 'stan', 'probna', 'wykorzystany limit nie zmienia stanu');
select is(jsonb_array_length(redacta.sprawdzenia_moje()), 3, 'R6: po limicie historia działa');
select is(redacta.wzor_punktu('lista_demo', '1.0', 'audyt'), 'Wzór', 'R6: po limicie wzór działa');
select is(demo('demo') -> 'demo' ->> 'wykorzystane', '5', 'ponowne włączenie nie zeruje licznika');
select throws_ok('select 1 from redacta.uzycia_demo', '42501', null, 'licznika nie da się czytać ani zmieniać wprost');
select is(redacta.postep_demo(redacta.moja_organizacja()), null, 'postęp demo jest tylko dla ISKT');

select pg_temp.jako('d@org.example');
select is(start(nr), '{"demo": null}'::jsonb, 'organizacja nie ma limitu, start ' || nr) from generate_series(1, 6) as nr;
select ok(not redacta.moj_dostep() ? 'demo', 'dostęp organizacji nie ma licznika');
reset role;
select is((select count(*) from redacta.uzycia_demo), 5::bigint, 'użycia są tylko w demo');

-- Panel ISKT ------------------------------------------------------------------------------------------------------------------
select set_config('test.osoba', (select id::text from redacta.organizacje where typ = 'osoba'), true);
select set_config('test.jednostka', (select j.id::text from redacta.jednostki j where j.organizacja_id::text = current_setting('test.osoba')), true);
select pg_temp.jako('ekspert@iskt.example');
select is(redacta.postep_demo(current_setting('test.osoba')::uuid), null, 'ekspert nie zna postępu demo');
select pg_temp.jako('admin@iskt.example');
select is(redacta.postep_demo(current_setting('test.osoba')::uuid), '{"wykorzystane": 5, "limit": 5}'::jsonb, 'W-23/K5: postęp 5 z 5');
select is(redacta.postep_demo('dddddddd-0000-4000-8000-000000000001'), null, 'organizacja nie ma postępu demo');
select is(redacta.stan_licencji(current_setting('test.osoba')::uuid), 'probna', 'stan klienta indywidualnego');
select throws_ok(
  $$select redacta.osoba_dodaj(current_setting('test.jednostka')::uuid, 'Ktoś Inny', 'inny@osoba.example', 'iod', repeat('1', 64))$$,
  'RD409', 'osoba_indywidualna', 'W-23 R8: do klienta indywidualnego nikogo się nie dodaje'
);
select throws_ok(
  $$select redacta.organizacja_zapisz(current_setting('test.osoba')::uuid, 1, 'Firma', '4444444444', 'firma', null, null)$$,
  'RD409', 'osoba_indywidualna', 'klient indywidualny nie zamienia się w organizację'
);
select throws_ok(
  $$select redacta.organizacja_zapisz(null, null, 'Osoba', '4444444444', 'osoba', null, '[{"nazwa":"X1"}]')$$,
  'RD422', 'typ', 'administrator nie zakłada klienta indywidualnego'
);
select throws_ok(
  $$select redacta.licencja_zapisz(current_setting('test.osoba')::uuid, 1, 'pokazowa', current_date, current_date + 5, null, '{lista_demo}')$$,
  'RD409', 'osoba_indywidualna', 'licencja demo nie zamienia się w inną'
);
reset role;

-- Usunięcie konta (K6) -----------------------------------------------------------------------------------------------------------
select pg_temp.jako('demo@osoba.example');
select lives_ok('select redacta.konto_usun()', 'usunięcie konta z demo');
reset role;
select results_eq(
  $$select adres_hmac, user_id, usunieto from redacta.slady_demo$$,
  $$values (encode(sha256('demo'), 'hex'), null::uuid, now())$$, 'K6: zostaje tylko HMAC adresu z datą usunięcia'
);
select is_empty($$select 1 from redacta.zgody_demo$$, 'zgody znikają z kontem');
select results_eq(
  $$select stan, imie_nazwisko, email, user_id from redacta.osoby where organizacja_id::text = current_setting('test.osoba')$$,
  $$values ('usunieta', null::text, null::text, null::uuid)$$, 'osoba nie ma danych osobowych'
);
select is(
  (select nazwa from redacta.organizacje where typ = 'osoba'), 'Osoba indywidualna', 'nazwa klienta nie wskazuje osoby'
);
select pg_temp.konto('demo@osoba.example');
select pg_temp.jako('demo@osoba.example');
select throws_ok($$select demo('demo')$$, 'RD409', 'demo_wykorzystane', 'K6: ten sam adres nie dostaje drugiego demo');
select is(redacta.moj_dostep() ->> 'stan', 'czeka', 'K6: konto działa, tylko bez demo');
select pg_temp.jako('druga@osoba.example');
select lives_ok($$select demo('druga')$$, 'inny adres dostaje demo');
reset role;
update redacta.slady_demo set usunieto = now() - interval '12 months' + interval '1 minute' where user_id is null;
select pg_temp.jako('demo@osoba.example');
select throws_ok($$select demo('demo')$$, 'RD409', 'demo_wykorzystane', 'K6: tuż przed upływem 12 miesięcy nadal odmowa');
reset role;
update redacta.slady_demo set usunieto = now() - interval '12 months' where user_id is null;
select pg_temp.jako('demo@osoba.example');
select is(demo('demo') -> 'demo' ->> 'wykorzystane', '0', 'po 12 miesiącach adres dostaje nowe demo');
reset role;

select * from finish();
rollback;
