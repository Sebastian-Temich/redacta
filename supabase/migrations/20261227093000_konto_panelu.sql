-- „Moje konto” w panelu Worda (W-13, W-08/R6).
-- RLS pokazuje osobie tylko jej sprawdzenia, a wersje list tylko redakcji ISKT. Ta funkcja oddaje z nich wyłącznie
-- liczby: ile sprawdzeń zrobiła jednostka i ile punktów listy się zmieniło, bez osób i bez treści.
-- Tylko nowy obiekt, więc poprzednia wersja aplikacji działa bez zmian.

create function redacta.konto_panelu() returns jsonb
language sql stable security definer set search_path = '' as $$
  with d as materialized (
    select o.dostep, o.dostep ->> 'stan' in ('probna', 'aktywna', 'zalegla_platnosc', 'wygasla') as jest,
      date_trunc('month', now() at time zone 'Europe/Warsaw') as miesiac
    from (select redacta.moj_dostep() as dostep) o
  )
  select jsonb_build_object(
    'dostep', d.dostep,
    'miesiac', to_char(d.miesiac, 'YYYY-MM'),
    'sprawdzenia', case when d.jest then (
      select count(*) from redacta.sprawdzenia s
      where s.jednostka_id = (select redacta.moja_jednostka()) and s.organizacja_id = (select redacta.moja_organizacja())
        and s.kiedy >= d.miesiac at time zone 'Europe/Warsaw'
    ) else 0 end,
    -- Obowiązująca wersja wobec tej z ostatniego sprawdzenia osoby w obecnej jednostce: historia zostaje przy starej,
    -- tak jak w sprawdzenia_moje. Bez sprawdzenia nie ma z czym porównać.
    'zmiany', case when d.jest then (
      select coalesce(jsonb_agg(jsonb_build_object(
        'lista', l.id, 'nazwa', l.nazwa, 'wersja', przed.numer, 'punkty', r.ile
      ) order by x.nr), '[]')
      from jsonb_array_elements_text(d.dostep -> 'listy') with ordinality as x (id, nr)
      join redacta.listy l on l.id = x.id
      join redacta.wersje_list po on po.id = redacta.wersja_obowiazujaca(l.id)
      cross join lateral (
        select w.numer, w.tresc from redacta.sprawdzenia s join redacta.wersje_list w on w.id = s.wersja_id
        where s.osoba_id = (select redacta.moja_osoba()) and s.jednostka_id = (select redacta.moja_jednostka())
          and s.organizacja_id = (select redacta.moja_organizacja()) and w.lista_id = l.id
        order by s.kiedy desc limit 1
      ) przed
      cross join lateral (
        select count(*) as ile
        from jsonb_array_elements(po.tresc -> 'punkty') as nowy (punkt)
        full join jsonb_array_elements(przed.tresc -> 'punkty') as stary (punkt)
          on nowy.punkt ->> 'id' = stary.punkt ->> 'id'
        where nowy.punkt is distinct from stary.punkt
      ) r
      where r.ile > 0
    ) else '[]' end
  ) from d;
$$;

revoke execute on function redacta.konto_panelu() from public;
grant execute on function redacta.konto_panelu() to authenticated;
