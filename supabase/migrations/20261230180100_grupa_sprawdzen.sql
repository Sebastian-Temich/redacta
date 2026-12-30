-- Jedno sprawdzenie z dwiema listami (W-18/R9, ADR-012): zapisy przeglądu ogólnego i listy szczegółowej mają wspólną grupę.
-- Nowa kolumna jest opcjonalna, a dane sprzed zmiany nie mają grupy i liczą się jak dotąd.

alter table redacta.sprawdzenia add column grupa_id uuid;
create index sprawdzenia_grupa_idx on redacta.sprawdzenia (grupa_id) where grupa_id is not null;

-- Zapisy i zmiany jednej grupy idą po kolei, do końca transakcji.
create function redacta.zablokuj_grupe(p_grupa uuid) returns void
language sql security definer set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended('redacta.sprawdzenia:' || p_grupa::text, 0));
$$;

-- Jak sprawdzenie_zapisz, a do tego: grupa należy do jednej osoby i jednostki, ma najwyżej jedną listę każdego rodzaju
-- i w demo jest jednym użyciem.
create function redacta.sprawdzenie_zapisz_w_grupie(
  p_id uuid, p_grupa uuid, p_lista text, p_wersja text, p_zakres text, p_skrot text, p_wyniki jsonb
) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_osoba redacta.osoby;
  v_wersja redacta.wersje_list;
  v_zapis redacta.sprawdzenia;
  v_skrot text;
begin
  perform redacta.wymagaj_listy(p_lista);
  select * into v_wersja from redacta.wersje_list
  where lista_id = p_lista and numer = p_wersja and stan <> 'szkic' and obowiazuje_od <= now();
  -- Identyfikatory tylko z tej wersji, więc pod nazwą punktu nie da się zapisać tekstu.
  if v_wersja.id is null or p_id is null or p_grupa is null or p_skrot is null
    or jsonb_typeof(p_wyniki) is distinct from 'object' or p_wyniki = '{}'
    or exists (
      select 1 from jsonb_object_keys(p_wyniki) as w (punkt)
      where not v_wersja.tresc -> 'punkty' @> jsonb_build_array(jsonb_build_object('id', w.punkt))
    )
  then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
  end if;
  perform redacta.zablokuj_grupe(p_grupa);
  select * into v_osoba from redacta.osoby where id = redacta.moja_osoba();

  select * into v_zapis from redacta.sprawdzenia where osoba_id = v_osoba.id and id = p_id;
  if found then
    if (v_zapis.wersja_id, v_zapis.zakres, v_zapis.grupa_id, v_zapis.organizacja_id, v_zapis.jednostka_id)
        is distinct from (v_wersja.id, p_zakres, p_grupa, v_osoba.organizacja_id, v_osoba.jednostka_id)
      or p_wyniki is distinct from (
        select jsonb_object_agg(punkt_id, stan) from redacta.wyniki_sprawdzen
        where osoba_id = v_osoba.id and sprawdzenie_id = p_id
      )
      -- Skrót zmienia tylko decyzja w tej grupie. Ponowienie zapisu z kolejki ma wtedy jeszcze stary.
      or (v_zapis.dokument_skrot <> p_skrot and not exists (
        select 1 from redacta.sprawdzenia s
        join redacta.decyzje d on d.osoba_id = s.osoba_id and d.sprawdzenie_id = s.id
        where s.grupa_id = p_grupa
      ))
    then
      perform redacta.odmow('RD409', 'operacja_uzyta');
    end if;
    return v_zapis.kiedy;
  end if;

  if exists (
    select 1 from redacta.sprawdzenia s
    join redacta.wersje_list w on w.id = s.wersja_id
    join redacta.listy l on l.id = w.lista_id
    where s.grupa_id = p_grupa and (
      (s.osoba_id, s.organizacja_id, s.jednostka_id) is distinct from (v_osoba.id, v_osoba.organizacja_id, v_osoba.jednostka_id)
      or l.rodzaj = (select rodzaj from redacta.listy where id = p_lista)
    )
  )
    -- Id zapisu bez grupy zużyło już sprawdzenie demo, a uzyj_demo nie policzyłoby go drugi raz. Demo ma jedną osobę.
    or exists (select 1 from redacta.sprawdzenia where osoba_id = v_osoba.id and id = p_grupa and grupa_id is null)
  then
    perform redacta.odmow('RD409', 'operacja_uzyta');
  end if;
  perform redacta.uzyj_demo(p_grupa);

  -- Druga część mogła czekać w kolejce, gdy Redacta zmieniała tekst, więc dostaje skrót pierwszej.
  select dokument_skrot into v_skrot from redacta.sprawdzenia where grupa_id = p_grupa limit 1;
  insert into redacta.sprawdzenia (osoba_id, id, grupa_id, organizacja_id, jednostka_id, wersja_id, zakres, dokument_skrot)
  values (
    v_osoba.id, p_id, p_grupa, v_osoba.organizacja_id, v_osoba.jednostka_id, v_wersja.id, p_zakres, coalesce(v_skrot, p_skrot)
  ) returning * into v_zapis;
  insert into redacta.wyniki_sprawdzen (osoba_id, sprawdzenie_id, punkt_id, stan)
  select v_osoba.id, p_id, w.punkt, w.stan from jsonb_each_text(p_wyniki) as w (punkt, stan);
  return v_zapis.kiedy;
exception
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
  -- To samo id zapisane równocześnie w innej grupie albo bez grupy.
  when unique_violation then
    perform redacta.odmow('RD409', 'operacja_uzyta');
end;
$$;

-- Jak dotąd, a id grupy albo zapisu z grupą nie może wrócić jako zapis bez grupy: w demo byłby bez użycia.
create or replace function redacta.sprawdzenie_zapisz(
  p_id uuid, p_lista text, p_wersja text, p_zakres text, p_skrot text, p_wyniki jsonb
) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_osoba constant uuid := redacta.moja_osoba();
  v_wersja redacta.wersje_list;
  v_zapis redacta.sprawdzenia;
begin
  perform redacta.wymagaj_listy(p_lista);
  select * into v_wersja from redacta.wersje_list
  where lista_id = p_lista and numer = p_wersja and stan <> 'szkic' and obowiazuje_od <= now();
  -- Identyfikatory tylko z tej wersji, więc pod nazwą punktu nie da się zapisać tekstu.
  if v_wersja.id is null or p_id is null or jsonb_typeof(p_wyniki) is distinct from 'object' or p_wyniki = '{}'
    or exists (
      select 1 from jsonb_object_keys(p_wyniki) as w (punkt)
      where not v_wersja.tresc -> 'punkty' @> jsonb_build_array(jsonb_build_object('id', w.punkt))
    )
  then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
  end if;
  -- Ta sama blokada co w grupie, więc równoczesne zapisy obu rodzajów też się widzą.
  perform redacta.zablokuj_grupe(p_id);
  if exists (select 1 from redacta.sprawdzenia where grupa_id = p_id and osoba_id = v_osoba)
    or exists (select 1 from redacta.sprawdzenia where osoba_id = v_osoba and id = p_id and grupa_id is not null)
  then
    perform redacta.odmow('RD409', 'operacja_uzyta');
  end if;
  perform redacta.uzyj_demo(p_id);

  insert into redacta.sprawdzenia (osoba_id, id, organizacja_id, jednostka_id, wersja_id, zakres, dokument_skrot)
  select o.id, p_id, o.organizacja_id, o.jednostka_id, v_wersja.id, p_zakres, p_skrot
  from redacta.osoby o where o.id = v_osoba
  on conflict (osoba_id, id) do nothing returning * into v_zapis;
  if not found then
    select * into v_zapis from redacta.sprawdzenia where osoba_id = v_osoba and id = p_id;
    if (v_zapis.wersja_id, v_zapis.zakres, v_zapis.dokument_skrot) is distinct from (v_wersja.id, p_zakres, p_skrot)
      or p_wyniki is distinct from (
        select jsonb_object_agg(punkt_id, stan) from redacta.wyniki_sprawdzen
        where osoba_id = v_osoba and sprawdzenie_id = p_id
      )
    then
      perform redacta.odmow('RD409', 'operacja_uzyta');
    end if;
    return v_zapis.kiedy;
  end if;
  insert into redacta.wyniki_sprawdzen (osoba_id, sprawdzenie_id, punkt_id, stan)
  select v_osoba, p_id, w.punkt, w.stan from jsonb_each_text(p_wyniki) as w (punkt, stan);
  return v_zapis.kiedy;
exception
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
end;
$$;

-- Jak dotąd, a zmiana tekstu aktualizuje skrót we wszystkich zapisach grupy.
create or replace function redacta.decyzja_zapisz(
  p_sprawdzenie uuid, p_punkt text, p_numer integer, p_decyzja text, p_powod text, p_skrot text
) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_osoba constant uuid := redacta.moja_osoba();
  v_lista text;
  v_waga text;
  v_stan text;
  v_grupa uuid;
  v_kiedy timestamptz;
begin
  select w.lista_id, r.stan, (
      select p.punkt ->> 'waga' from jsonb_array_elements(w.tresc -> 'punkty') as p (punkt) where p.punkt ->> 'id' = p_punkt
    )
  into v_lista, v_stan, v_waga
  from redacta.sprawdzenia s
  join redacta.wersje_list w on w.id = s.wersja_id
  join redacta.wyniki_sprawdzen r on r.osoba_id = s.osoba_id and r.sprawdzenie_id = s.id and r.punkt_id = p_punkt
  where s.osoba_id = v_osoba and s.id = p_sprawdzenie and s.jednostka_id = redacta.moja_jednostka();
  -- Brak licencji ma pierwszeństwo przed nieznanym sprawdzeniem.
  perform redacta.wymagaj_listy(v_lista);
  if v_lista is null then
    perform redacta.odmow('RD404', 'nie_znaleziono');
  end if;
  if p_decyzja = 'pominieto' and v_waga = 'krytyczny' and p_powod is null then
    perform redacta.odmow('RD422', 'brak_powodu');
  end if;
  -- Brakującego zapisu nie da się uznać za wystarczający (W-11/K8).
  if p_decyzja = 'sprawdzone' and v_stan <> 'jest' then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
  end if;
  if p_skrot is not null then
    select grupa_id into v_grupa from redacta.sprawdzenia where osoba_id = v_osoba and id = p_sprawdzenie;
    perform redacta.zablokuj_grupe(v_grupa);
  end if;

  insert into redacta.decyzje as d (osoba_id, sprawdzenie_id, punkt_id, numer, decyzja, powod)
  values (v_osoba, p_sprawdzenie, p_punkt, p_numer, p_decyzja, p_powod)
  on conflict (osoba_id, sprawdzenie_id, punkt_id) do update
    set numer = excluded.numer, decyzja = excluded.decyzja, powod = excluded.powod, kiedy = now()
    where d.numer < excluded.numer
  returning d.kiedy into v_kiedy;
  if not found then
    select d.kiedy into v_kiedy from redacta.decyzje d
    where d.osoba_id = v_osoba and d.sprawdzenie_id = p_sprawdzenie and d.punkt_id = p_punkt and d.numer = p_numer
      and d.decyzja is not distinct from p_decyzja and d.powod is not distinct from p_powod;
    if not found then
      perform redacta.odmow('RD409', 'operacja_uzyta');
    end if;
    return v_kiedy;
  end if;
  if p_skrot is not null then
    update redacta.sprawdzenia set dokument_skrot = p_skrot
    where osoba_id = v_osoba and (id = p_sprawdzenie or grupa_id = v_grupa);
  end if;
  return v_kiedy;
exception
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
end;
$$;

-- Jak dotąd: kształt i 50 zapisów. Przegląd ogólny widzi tylko panel, który prosi o wersję 2.
create or replace function redacta.sprawdzenia_moje() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'lista', w.lista_id, 'wersja', w.numer, 'zakres', s.zakres, 'skrot', s.dokument_skrot,
    'kiedy', s.kiedy, 'wyniki', r.wyniki, 'decyzje', d.decyzje
  ) order by s.kiedy desc), '[]')
  from (
    select * from redacta.sprawdzenia
    where osoba_id = (select redacta.moja_osoba()) and jednostka_id = (select redacta.moja_jednostka())
      and (select redacta.ma_licencje())
      and wersja_id <> all (array(select o.id from redacta.wersje_list o where o.lista_id = (select redacta.przeglad_ogolny())))
    order by kiedy desc limit 50
  ) s
  join redacta.wersje_list w on w.id = s.wersja_id
  cross join lateral (
    select jsonb_object_agg(p.punkt_id, p.stan) as wyniki from redacta.wyniki_sprawdzen p
    where p.osoba_id = s.osoba_id and p.sprawdzenie_id = s.id
  ) r
  cross join lateral (
    select coalesce(
      jsonb_object_agg(p.punkt_id, jsonb_build_object('decyzja', p.decyzja, 'powod', p.powod)), '{}'
    ) as decyzje
    from redacta.decyzje p
    where p.osoba_id = s.osoba_id and p.sprawdzenie_id = s.id and p.decyzja is not null
  ) d;
$$;

-- 50 ostatnich sprawdzeń ze wszystkimi ich zapisami: grupa to jedno sprawdzenie, a zapis bez grupy osobne.
create function redacta.sprawdzenia_moje_wersji_2() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'grupa', s.grupa_id, 'lista', w.lista_id, 'wersja', w.numer, 'zakres', s.zakres, 'skrot', s.dokument_skrot,
    'kiedy', s.kiedy, 'wyniki', r.wyniki, 'decyzje', d.decyzje
  ) order by s.nr, s.kiedy desc, s.id), '[]')
  from (
    select m.*, dense_rank() over (order by m.ostatnio desc, m.grupa_id, m.osobne) as nr
    from (
      select z.*, case when z.grupa_id is null then z.id end as osobne,
        max(z.kiedy) over (partition by z.grupa_id, case when z.grupa_id is null then z.id end) as ostatnio
      from redacta.sprawdzenia z
      where z.osoba_id = (select redacta.moja_osoba()) and z.jednostka_id = (select redacta.moja_jednostka())
        and (select redacta.ma_licencje())
    ) m
  ) s
  join redacta.wersje_list w on w.id = s.wersja_id
  cross join lateral (
    select jsonb_object_agg(p.punkt_id, p.stan) as wyniki from redacta.wyniki_sprawdzen p
    where p.osoba_id = s.osoba_id and p.sprawdzenie_id = s.id
  ) r
  cross join lateral (
    select coalesce(
      jsonb_object_agg(p.punkt_id, jsonb_build_object('decyzja', p.decyzja, 'powod', p.powod)), '{}'
    ) as decyzje
    from redacta.decyzje p
    where p.osoba_id = s.osoba_id and p.sprawdzenie_id = s.id and p.decyzja is not null
  ) d
  where s.nr <= 50;
$$;

-- Jak dotąd, a grupa liczy się raz i w zmianach list jest też przegląd ogólny, który ta osoba sprawdzała.
create or replace function redacta.konto_panelu() returns jsonb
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
      select count(distinct s.grupa_id) + count(*) filter (where s.grupa_id is null) from redacta.sprawdzenia s
      where s.jednostka_id = (select redacta.moja_jednostka()) and s.organizacja_id = (select redacta.moja_organizacja())
        and s.kiedy >= d.miesiac at time zone 'Europe/Warsaw'
    ) else 0 end,
    -- Obowiązująca wersja wobec tej z ostatniego sprawdzenia osoby w obecnej jednostce: historia zostaje przy starej,
    -- tak jak w sprawdzenia_moje. Bez sprawdzenia nie ma z czym porównać.
    'zmiany', case when d.jest then (
      select coalesce(jsonb_agg(jsonb_build_object(
        'lista', l.id, 'nazwa', l.nazwa, 'wersja', przed.numer, 'punkty', r.ile
      ) order by x.nr), '[]')
      from (
        select o.id, 0 as nr from redacta.listy o where o.rodzaj = 'ogolna'
        union all
        select z.id, z.nr from jsonb_array_elements_text(d.dostep -> 'listy') with ordinality as z (id, nr)
      ) x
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

revoke execute on all functions in schema redacta from public;
grant execute on function
  redacta.sprawdzenie_zapisz_w_grupie(uuid, uuid, text, text, text, text, jsonb),
  redacta.sprawdzenia_moje_wersji_2()
to authenticated;
