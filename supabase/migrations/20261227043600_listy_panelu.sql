-- Reguły list dla panelu Worda (W-06/K4, K5, K8, W-04/K7, ADR-004).
-- Tabele list czyta przez RLS tylko redakcja ISKT. Osoba z organizacji dostaje przez tę funkcję wyłącznie
-- obowiązującą wersję list ze swojej licencji, bez warunków spełnienia, wzorów i identyfikatorów przepisów.

-- Dostęp cofnięty, zablokowany i konto spoza listy osób mają w moj_dostep pustą tablicę list.
create function redacta.listy_panelu() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id,
    'nazwa', l.nazwa,
    'wersja', w.numer,
    'reguly', case when w.id is not null then jsonb_build_object(
      'nazwa', w.tresc -> 'nazwa', 'stan_prawny', w.tresc -> 'stan_prawny', 'punkty', p.punkty
    ) end,
    'od', coalesce(p.od, '{}')
  ) order by d.nr), '[]')
  from jsonb_array_elements_text(redacta.moj_dostep() -> 'listy') with ordinality as d (id, nr)
  join redacta.listy l on l.id = d.id
  left join redacta.wersje_list w on w.id = redacta.wersja_obowiazujaca(l.id)
  left join lateral (
    select jsonb_agg(e.punkt - array['warunek', 'wzor', 'przepisy'] order by e.nr) as punkty,
      jsonb_object_agg(e.punkt ->> 'id', o.od) filter (where o.od is not null) as od
    from jsonb_array_elements(w.tresc -> 'punkty') with ordinality as e (punkt, nr)
    -- Punkt działa, gdy obowiązują wszystkie jego przepisy, tak jak pokazuje to edytor w panelu ISKT (R7).
    left join lateral (
      select max(r.od) as od from jsonb_array_elements_text(e.punkt -> 'przepisy') as x (id)
      join redacta.przepisy r on r.id = x.id::uuid
    ) o on true
  ) p on true;
$$;

revoke execute on function redacta.listy_panelu() from public;
grant execute on function redacta.listy_panelu() to authenticated;
