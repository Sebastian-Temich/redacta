-- RLS i uprawnienia każdej tabeli i funkcji (ADR-003). Testy obejmują też tabele z przyszłych migracji.
begin;
select * from no_plan();

create temporary view tabele_bez_rls as
select n.nspname, c.relname
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public', 'redacta') and c.relkind in ('r', 'p') and not c.relrowsecurity;

select is_empty('select * from tabele_bez_rls', 'każda tabela w public i redacta ma RLS');

-- Dowód, że sprawdzenie wyżej wykrywa tabelę bez RLS.
create table redacta.bez_rls (id integer);
select results_eq(
  'select relname::text collate "default" from tabele_bez_rls', array['bez_rls'], 'tabela bez RLS jest wykrywana'
);
drop table redacta.bez_rls;

select is_empty(
  $$
    select c.relname, u.uprawnienie
    from pg_catalog.pg_class c
    cross join unnest(array['select', 'insert', 'update', 'delete']) as u (uprawnienie)
    where c.relnamespace = 'redacta'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
      and (has_table_privilege('anon', c.oid, u.uprawnienie) or has_any_column_privilege('service_role', c.oid, 'select')
        or (u.uprawnienie <> 'select' and has_table_privilege('authenticated', c.oid, u.uprawnienie)))
  $$,
  'anon i rola systemowa nie mają dostępu do tabel, a zalogowani nie piszą do nich bezpośrednio'
);
select ok(not has_schema_privilege('anon', 'redacta', 'usage'), 'anon nie ma dostępu do schematu');
select is_empty(
  $$
    select p.proname from pg_catalog.pg_proc p
    where p.pronamespace = 'redacta'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
  $$,
  'anon nie wykonuje żadnej funkcji'
);
select is_empty(
  $$
    select p.proname from pg_catalog.pg_proc p
    where p.pronamespace = 'redacta'::regnamespace
      and not coalesce(p.proconfig, '{}') && array['search_path=""']
  $$,
  'każda funkcja ma pusty search_path'
);
-- Lista jest jawna, żeby nowa funkcja nie została udostępniona przez pomyłkę.
select set_eq(
  $$
    select p.proname::text from pg_catalog.pg_proc p
    where p.pronamespace = 'redacta'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute')
  $$,
  array[
    'sesja_aktywna', 'ma_role_iskt', 'moja_organizacja', 'moja_jednostka', 'stan_licencji', 'organizacja_zapisz',
    'licencja_zapisz', 'licencja_zablokuj', 'licencja_odblokuj', 'osoba_dodaj', 'osoba_cofnij', 'osoba_przywroc',
    'osoba_zmien', 'zaproszenie_ponow', 'zaproszenie_wynik', 'iskt_ustaw_role', 'konto_usun', 'urzadzenie_zapisz',
    'urzadzenie_wydaj_kod', 'urzadzenie_potwierdz', 'sesja_sprawdz', 'moj_dostep', 'redaguje_listy',
    'wersja_obowiazujaca', 'ocena_testow', 'regulacja_zapisz', 'przepis_zapisz', 'lista_dodaj', 'szkic_utworz',
    'szkic_zapisz', 'umowa_testowa_zapisz', 'test_zapisz', 'wersja_opublikuj', 'wersja_wycofaj', 'ustaw_wlasne_szkice',
    'listy_panelu', 'moja_osoba', 'klucz_skrotu', 'sprawdzenie_zapisz', 'sprawdzenia_moje', 'wzor_punktu',
    'decyzja_zapisz', 'konto_panelu', 'demo_wlacz', 'postep_demo', 'sprawdzenie_start', 'prosba_zloz', 'moja_prosba',
    'oczekujace', 'oczekujacy_przypisz', 'oczekujacy_odrzuc', 'zapis_moj', 'zapis_moj_dodaj', 'zapis_moj_usun',
    'zapis_moj_przygotuj', 'zapisy_lista', 'zapisy_pobierz', 'zapis_usun', 'listy_panelu_wersji_2',
    'lista_dodaj_z_rodzajem', 'dokument_testowy_zapisz', 'wynik_testu_zapisz', 'sprawdzenie_zapisz_w_grupie',
    'sprawdzenia_moje_wersji_2'
  ],
  'zalogowani wykonują tylko wymienione funkcje'
);
select set_eq(
  $$
    select p.proname::text from pg_catalog.pg_proc p
    where p.pronamespace = 'redacta'::regnamespace and has_function_privilege('service_role', p.oid, 'execute')
  $$,
  array[
    'pierwszy_administrator', 'konto_zarejestruj', 'kod_konta_swiezy', 'zaproszenie_sprawdz', 'proba_rozpocznij',
    'proba_udana', 'proba_cofnij', 'zapis_przyjmij', 'zapis_potwierdz', 'zapis_wypisz',
    'zapis_moj_potwierdz', 'zapis_moj_wycofaj'
  ],
  'rola systemowa wykonuje tylko wymienione funkcje'
);

select * from finish();
rollback;
