-- Przegląd ogólny: rodzaj listy, rozpoznawanie dokumentu w testach i reguły w wersji 2 (W-18, W-19, ADR-011).
-- Nowe kolumny są opcjonalne albo mają wartość domyślną, a dotychczasowe funkcje zachowują argumenty i kształt
-- odpowiedzi, więc poprzednia wersja aplikacji działa bez zmian. Treść, wersje i liczniki zostają takie same.

-- Tabele ------------------------------------------------------------------------------------------------

alter table redacta.listy
  add column rodzaj text not null default 'szczegolowa',
  add constraint listy_rodzaj_check check (rodzaj in ('szczegolowa', 'ogolna'));
create unique index listy_jedna_ogolna on redacta.listy (rodzaj) where rodzaj = 'ogolna';

-- NULL: ekspert jeszcze nie wpisał oczekiwanego rodzaju.
alter table redacta.umowy_testowe
  add column oczekiwany_rodzaj text,
  add constraint umowy_testowe_oczekiwany_rodzaj_check check (oczekiwany_rodzaj in ('pewna', 'mozliwa', 'brak'));

alter table redacta.wyniki_testow
  -- NULL: lista nie miała fraz rozpoznania.
  add column rozpoznany_rodzaj text,
  -- Oczekiwany rodzaj z chwili testu: po jego zmianie test trzeba powtórzyć (W-19/R5).
  add column oczekiwany_rodzaj text,
  add constraint wyniki_testow_rozpoznany_rodzaj_check check (rozpoznany_rodzaj in ('pewna', 'mozliwa', 'brak'));

create function redacta.pilnuj_rodzaju_listy() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform redacta.odmow('RD409', 'staly_rodzaj');
  return null;
end;
$$;
create trigger listy_staly_rodzaj before update of rodzaj on redacta.listy
for each row when (old.rodzaj is distinct from new.rodzaj) execute function redacta.pilnuj_rodzaju_listy();

-- Także przy zapisie wprost w bazie i przy imporcie (W-19/K1).
create function redacta.pilnuj_wagi_ogolnej() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.tresc -> 'punkty' @> '[{"waga": "krytyczny"}]'
    and exists (select 1 from redacta.listy where id = new.lista_id and rodzaj = 'ogolna')
  then
    perform redacta.odmow('RD422', 'niepelny_punkt');
  end if;
  return new;
end;
$$;
create trigger wersje_list_waga_ogolnej before insert or update of tresc, lista_id on redacta.wersje_list
for each row execute function redacta.pilnuj_wagi_ogolnej();

-- Dostęp ------------------------------------------------------------------------------------------------

-- NULL: przeglądu jeszcze nie ma.
create function redacta.przeglad_ogolny() returns text
language sql stable security definer set search_path = '' as $$
  select id from redacta.listy where rodzaj = 'ogolna';
$$;

-- Jak dotąd, a do tego przegląd ogólny nie jest częścią licencji.
create or replace function redacta.pilnuj_list_licencji() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from unnest(new.listy) as l (id)
    where not exists (select 1 from redacta.listy where id = l.id and rodzaj = 'szczegolowa')
  ) then
    perform redacta.odmow('RD422', 'listy');
  end if;
  return new;
end;
$$;

-- Listy z demo i z licencji nowej organizacji: tylko szczegółowe.
create or replace function redacta.opublikowane_listy() returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(l.id order by lower(l.nazwa), l.id), '{}')
  from redacta.listy l where l.rodzaj = 'szczegolowa' and redacta.wersja_obowiazujaca(l.id) is not null;
$$;

-- Licencja bez list daje sam przegląd ogólny (W-19/K6), więc ograniczenie pilnuje już tylko dat.
alter table redacta.licencje
  drop constraint licencje_dostep_ma_daty_i_listy,
  add constraint licencje_dostep_ma_daty check (
    rodzaj in ('szkic', 'demo') or (wazna_od is not null and wazna_do is not null)
  );

-- Jak dotąd, a pusty wybór list jest przyjęty, gdy obowiązuje przegląd ogólny. Bez niego licencja nic by nie dała.
create or replace function redacta.licencja_zapisz(
  p_organizacja uuid, p_wersja integer, p_rodzaj text, p_od date, p_do date, p_umowa_data date, p_listy text[]
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_dzis constant date := (now() at time zone 'Europe/Warsaw')::date;
  v_listy constant text[] := coalesce(p_listy, '{}');
  v_przed redacta.licencje;
  v_po redacta.licencje;
begin
  perform redacta.wymagaj_administratora();
  select * into v_przed from redacta.licencje where organizacja_id = p_organizacja for update;
  if not found then
    perform redacta.odmow('RD404', 'nie_znaleziono');
  end if;
  if v_przed.wersja is distinct from p_wersja then
    perform redacta.odmow('RD409', 'konflikt_wersji');
  end if;

  if p_rodzaj is null or p_rodzaj not in ('szkic', 'pokazowa', 'aktywna') then
    perform redacta.odmow('RD422', 'rodzaj');
  end if;
  if not redacta.listy_poprawne(v_listy) or (
    p_rodzaj <> 'szkic' and v_listy = '{}' and redacta.wersja_obowiazujaca(redacta.przeglad_ogolny()) is null
  ) then
    perform redacta.odmow('RD422', 'listy');
  end if;
  if p_do <= p_od or (p_rodzaj <> 'szkic' and num_nulls(p_od, p_do) > 0) then
    perform redacta.odmow('RD422', 'daty');
  end if;
  if p_umowa_data > v_dzis then
    perform redacta.odmow('RD422', 'umowa_z_przyszlosci');
  end if;
  if p_rodzaj = 'aktywna' and p_umowa_data is null then
    perform redacta.odmow('RD422', 'brak_umowy');
  end if;
  if p_rodzaj = 'pokazowa' then
    if p_umowa_data is not null then
      perform redacta.odmow('RD422', 'pokaz_z_umowa');
    end if;
    if p_do > coalesce(v_przed.pokaz_od, v_dzis) + 30 then
      perform redacta.odmow('RD422', 'pokaz_za_dlugi');
    end if;
  end if;

  update redacta.licencje set
    rodzaj = p_rodzaj, wazna_od = p_od, wazna_do = p_do, umowa_data = p_umowa_data, listy = v_listy,
    pokaz_od = case when p_rodzaj = 'pokazowa' then coalesce(pokaz_od, v_dzis) else pokaz_od end,
    wersja = wersja + 1
  where organizacja_id = p_organizacja returning * into v_po;
  perform redacta.dopisz_dziennik(
    'licencja.zapis', p_organizacja, p_organizacja,
    to_jsonb(v_przed) - array['organizacja_id', 'wersja'], to_jsonb(v_po) - array['organizacja_id', 'wersja']
  );
end;
$$;

-- Jak dotąd, a przegląd ogólny jest w każdym ważnym dostępie (W-19/R1).
create or replace function redacta.wymagaj_listy(p_lista text) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_dostep constant jsonb := redacta.moj_dostep();
begin
  if not redacta.ma_licencje() then
    perform redacta.odmow('RD403', case v_dostep ->> 'stan' when 'wygasla' then 'licencja_wygasla' else 'brak_dostepu' end);
  end if;
  if not v_dostep -> 'listy' ? p_lista and p_lista is distinct from redacta.przeglad_ogolny() then
    perform redacta.odmow('RD403', 'lista_spoza_licencji');
  end if;
end;
$$;

-- Reguły dla panelu, który prosi o wersję 2: przegląd ogólny i listy z licencji, z rodzajem i polami z ADR-011.
-- listy_panelu zostaje dla panelu otwartego przed aktualizacją i przeglądu nie oddaje, bo nie ma go w moj_dostep.
create function redacta.listy_panelu_wersji_2() returns jsonb
language sql stable security definer set search_path = '' as $$
  with moj as materialized (select redacta.moj_dostep() as dostep), wybrane as (
    select l.id, 0 as nr from redacta.listy l cross join moj
    where l.rodzaj = 'ogolna' and moj.dostep ->> 'stan' in ('probna', 'aktywna', 'zalegla_platnosc', 'wygasla')
    union all
    select x.id, x.nr from moj cross join jsonb_array_elements_text(moj.dostep -> 'listy') with ordinality as x (id, nr)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id,
    'nazwa', l.nazwa,
    'rodzaj', l.rodzaj,
    'wersja', w.numer,
    'reguly', case when w.id is not null then jsonb_build_object(
      'nazwa', w.tresc -> 'nazwa', 'stan_prawny', w.tresc -> 'stan_prawny', 'punkty', p.punkty
    ) || jsonb_strip_nulls(jsonb_build_object(
      'sygnaly', w.tresc -> 'sygnaly', 'rozpoznanie', w.tresc -> 'rozpoznanie', 'zastepuje', w.tresc -> 'zastepuje'
    )) end,
    'od', coalesce(p.od, '{}')
  ) order by d.nr), '[]')
  from wybrane d
  join redacta.listy l on l.id = d.id
  left join redacta.wersje_list w on w.id = redacta.wersja_obowiazujaca(l.id)
  left join lateral (
    select jsonb_agg(e.punkt - array['warunek', 'wzor', 'przepisy'] order by e.nr) as punkty,
      jsonb_object_agg(e.punkt ->> 'id', o.od) filter (where o.od is not null) as od
    from jsonb_array_elements(w.tresc -> 'punkty') with ordinality as e (punkt, nr)
    left join lateral (
      select max(r.od) as od from jsonb_array_elements_text(e.punkt -> 'przepisy') as x (id)
      join redacta.przepisy r on r.id = x.id::uuid
    ) o on true
  ) p on true;
$$;

-- Listy i szkice -----------------------------------------------------------------------------------------

create function redacta.lista_dodaj_z_rodzajem(p_id text, p_nazwa text, p_rodzaj text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform redacta.wymagaj_roli('ekspert');
  insert into redacta.listy (id, nazwa, rodzaj) values (p_id, btrim(p_nazwa), p_rodzaj);
  return redacta.szkic_utworz(p_id);
exception
  when unique_violation then
    perform redacta.odmow(
      'RD409', case when p_rodzaj = 'ogolna' and redacta.przeglad_ogolny() is not null then 'przeglad_istnieje' else 'lista_istnieje' end
    );
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'nazwa_listy');
end;
$$;

create or replace function redacta.lista_dodaj(p_id text, p_nazwa text) returns text
language sql security definer set search_path = '' as $$
  select redacta.lista_dodaj_z_rodzajem(p_id, p_nazwa, 'szczegolowa');
$$;

-- Jak dotąd, a zastąpione punkty muszą być w najnowszej niewycofanej wersji przeglądu ogólnego, także w szkicu (W-19).
create or replace function redacta.szkic_zapisz(p_lista text, p_numer text, p_rewizja integer, p_powod text, p_tresc jsonb)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_konto constant uuid := redacta.wymagaj_roli('ekspert');
  v_przed constant redacta.wersje_list := redacta.szkic_do_zmiany(p_lista, p_numer, p_rewizja);
  v_ogolne jsonb;
  v_zmienione jsonb;
begin
  if p_powod is null or char_length(btrim(p_powod)) not between 5 and 500 then
    perform redacta.odmow('RD422', 'powod_zmiany');
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_tresc -> 'punkty') as p (punkt)
    where jsonb_array_length(coalesce(p.punkt -> 'przepisy', '[]')) = 0 or exists (
      select 1 from jsonb_array_elements_text(p.punkt -> 'przepisy') as w (id)
      where not exists (select 1 from redacta.przepisy where przepisy.id::text = w.id)
    )
  ) then
    perform redacta.odmow('RD422', 'niepelny_punkt');
  end if;
  if jsonb_typeof(p_tresc -> 'zastepuje') = 'array' then
    select tresc -> 'punkty' into v_ogolne from redacta.wersje_list
    where lista_id = redacta.przeglad_ogolny() and stan <> 'wycofana'
    order by string_to_array(numer, '.')::integer[] desc limit 1;
    if exists (
      select 1 from jsonb_array_elements_text(p_tresc -> 'zastepuje') as z (id)
      where not coalesce(v_ogolne, '[]') @> jsonb_build_array(jsonb_build_object('id', z.id))
    ) then
      perform redacta.odmow('RD422', 'zastapiony_punkt');
    end if;
  end if;

  select coalesce(jsonb_agg(coalesce(po.punkt, przed.punkt) ->> 'nazwa'), '[]') into v_zmienione
  from jsonb_array_elements(p_tresc -> 'punkty') as po (punkt)
  full join jsonb_array_elements(v_przed.tresc -> 'punkty') as przed (punkt)
    on po.punkt ->> 'id' = przed.punkt ->> 'id'
  where po.punkt is distinct from przed.punkt;

  update redacta.wersje_list set
    tresc = p_tresc, powod = btrim(p_powod), rewizja = rewizja + 1,
    autorzy = case when v_konto = any (autorzy) then autorzy else autorzy || v_konto end
  where id = v_przed.id;
  perform redacta.dopisz_dziennik('lista.szkic', null, v_przed.id, null, jsonb_build_object(
    'lista', (select nazwa from redacta.listy where id = p_lista), 'numer', p_numer, 'powod', btrim(p_powod),
    'zmienione_punkty', v_zmienione
  ));
  return v_przed.rewizja + 1;
end;
$$;

-- Dokumenty testowe i wyniki -------------------------------------------------------------------------------

-- p_zmien_rodzaj false: starszy formularz nie zna oczekiwanego rodzaju, więc zostaje taki, jaki był.
create function redacta.dokument_testowy_zapisz(
  p_id uuid, p_rewizja integer, p_lista text, p_nazwa text, p_fikcyjna boolean, p_tekst text, p_oczekiwane jsonb,
  p_operacja uuid, p_zmien_rodzaj boolean, p_oczekiwany_rodzaj text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_lista constant text := coalesce((select lista_id from redacta.umowy_testowe where id = p_id), p_lista);
  v_przed redacta.umowy_testowe;
  v_po redacta.umowy_testowe;
  v_rodzaj text := case when p_zmien_rodzaj then p_oczekiwany_rodzaj end;
begin
  perform redacta.wymagaj_roli('ekspert');
  perform redacta.zablokuj_liste(v_lista);
  if p_fikcyjna is not true then
    perform redacta.odmow('RD422', 'fikcyjna');
  end if;
  if v_rodzaj is not null and v_lista = redacta.przeglad_ogolny() then
    perform redacta.odmow('RD422', 'oczekiwane');
  end if;
  if p_id is null then
    insert into redacta.umowy_testowe (lista_id, nazwa, fikcyjna, tekst, oczekiwane, operacja, oczekiwany_rodzaj)
    values (v_lista, btrim(p_nazwa), true, p_tekst, p_oczekiwane, p_operacja, v_rodzaj)
    on conflict (operacja) do nothing returning * into v_po;
    if not found then
      select * into v_po from redacta.umowy_testowe where operacja = p_operacja;
      if (v_po.lista_id, v_po.nazwa, v_po.tekst, v_po.oczekiwane, v_po.oczekiwany_rodzaj)
        is distinct from (v_lista, btrim(p_nazwa), p_tekst, p_oczekiwane, v_rodzaj)
      then
        perform redacta.odmow('RD409', 'operacja_uzyta');
      end if;
      return v_po.id;
    end if;
  else
    select * into v_przed from redacta.umowy_testowe where id = p_id;
    if not found then
      perform redacta.odmow('RD404', 'nie_znaleziono');
    end if;
    if v_przed.rewizja is distinct from p_rewizja then
      perform redacta.odmow('RD409', 'konflikt_wersji');
    end if;
    update redacta.umowy_testowe
    set nazwa = btrim(p_nazwa), tekst = p_tekst, oczekiwane = p_oczekiwane, rewizja = rewizja + 1,
      oczekiwany_rodzaj = case when p_zmien_rodzaj then v_rodzaj else oczekiwany_rodzaj end
    where id = p_id returning * into v_po;
  end if;
  -- Zmiana oczekiwanego wyniku albo rodzaju może odblokować publikację, więc dziennik ma obie wartości.
  perform redacta.dopisz_dziennik(
    'umowa_testowa.zapis', null, v_po.id,
    case when p_id is not null then jsonb_strip_nulls(jsonb_build_object(
      'nazwa', v_przed.nazwa, 'tekst_skrot', v_przed.tekst_skrot, 'oczekiwane', v_przed.oczekiwane,
      'oczekiwany_rodzaj', v_przed.oczekiwany_rodzaj
    )) end,
    jsonb_strip_nulls(jsonb_build_object(
      'nazwa', v_po.nazwa, 'tekst_skrot', v_po.tekst_skrot, 'oczekiwane', v_po.oczekiwane,
      'oczekiwany_rodzaj', v_po.oczekiwany_rodzaj
    ))
  );
  return v_po.id;
exception
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'umowa_testowa');
end;
$$;

create or replace function redacta.umowa_testowa_zapisz(
  p_id uuid, p_rewizja integer, p_lista text, p_nazwa text, p_fikcyjna boolean, p_tekst text, p_oczekiwane jsonb,
  p_operacja uuid default null
) returns uuid
language sql security definer set search_path = '' as $$
  select redacta.dokument_testowy_zapisz(
    p_id, p_rewizja, p_lista, p_nazwa, p_fikcyjna, p_tekst, p_oczekiwane, p_operacja, false, null
  );
$$;

-- p_rozpoznany: rodzaj rozpoznany przez silnik; NULL, gdy lista nie ma fraz rozpoznania.
create function redacta.wynik_testu_zapisz(
  p_lista text, p_numer text, p_umowa uuid, p_tresc_skrot text, p_tekst_skrot text, p_wyniki jsonb, p_poprzednie jsonb,
  p_rozpoznany text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_wersja redacta.wersje_list;
  v_umowa redacta.umowy_testowe;
begin
  perform redacta.wymagaj_roli('ekspert');
  v_wersja := redacta.wersja_do_zmiany(p_lista, p_numer);
  if v_wersja.stan <> 'szkic' then
    perform redacta.odmow('RD409', 'wersja_niezmienna');
  end if;
  select * into v_umowa from redacta.umowy_testowe
  where id = p_umowa and lista_id = p_lista and tekst_skrot = p_tekst_skrot;
  if not found or v_wersja.skrot is distinct from p_tresc_skrot then
    perform redacta.odmow('RD409', 'konflikt_wersji');
  end if;
  insert into redacta.wyniki_testow (
    wersja_id, umowa_id, tresc_skrot, tekst_skrot, wyniki, poprzednie, rozpoznany_rodzaj, oczekiwany_rodzaj
  ) values (
    v_wersja.id, p_umowa, p_tresc_skrot, p_tekst_skrot, p_wyniki, p_poprzednie, p_rozpoznany, v_umowa.oczekiwany_rodzaj
  )
  on conflict (wersja_id, umowa_id) do update set
    tresc_skrot = excluded.tresc_skrot, tekst_skrot = excluded.tekst_skrot, wyniki = excluded.wyniki,
    poprzednie = excluded.poprzednie, rozpoznany_rodzaj = excluded.rozpoznany_rodzaj,
    oczekiwany_rodzaj = excluded.oczekiwany_rodzaj, kiedy = now();
end;
$$;

create or replace function redacta.test_zapisz(
  p_lista text, p_numer text, p_umowa uuid, p_tresc_skrot text, p_tekst_skrot text, p_wyniki jsonb, p_poprzednie jsonb
) returns void
language sql security definer set search_path = '' as $$
  select redacta.wynik_testu_zapisz(p_lista, p_numer, p_umowa, p_tresc_skrot, p_tekst_skrot, p_wyniki, p_poprzednie, null);
$$;

-- Jak dotąd, a do tego: dokument bez oczekiwanych wyników sprawdza tylko rozpoznanie (W-19/R6), a lista z frazami
-- rozpoznania wymaga zgodnego rodzaju w każdym dokumencie (W-19/R4, R5) i tylko ona ma w odpowiedzi dwa nowe liczniki.
create or replace function redacta.ocena_testow(p_wersja uuid) returns jsonb
language sql stable set search_path = '' as $$
  with w as (
    select id, lista_id, skrot, tresc from redacta.wersje_list where id = p_wersja
  ), dokumenty as (
    select u.oczekiwane, u.oczekiwany_rodzaj, t.wyniki, t.rozpoznany_rodzaj
    from w
    join redacta.umowy_testowe u on u.lista_id = w.lista_id
    left join redacta.wyniki_testow t on t.wersja_id = w.id and t.umowa_id = u.id
      and t.tresc_skrot = w.skrot and t.tekst_skrot = u.tekst_skrot
      and t.oczekiwany_rodzaj is not distinct from u.oczekiwany_rodzaj
  ), punkty as (
    select p.punkt ->> 'waga' = 'krytyczny' as krytyczny,
      coalesce(d.wyniki ->> (p.punkt ->> 'id') = d.oczekiwane ->> (p.punkt ->> 'id'), false) as zgodny
    from w cross join dokumenty d cross join lateral jsonb_array_elements(w.tresc -> 'punkty') as p (punkt)
    where d.wyniki is not null and (d.oczekiwane <> '{}' or d.oczekiwany_rodzaj is null)
  ), suma as (
    select count(*) as razem, count(*) filter (where not zgodny) as rozne,
      count(*) filter (where krytyczny and not zgodny) as krytyczne_rozne,
      count(*) filter (where not krytyczny) as pozostale,
      count(*) filter (where not krytyczny and zgodny) as pozostale_zgodne
    from punkty
  ), ile as (
    select count(*) as dokumenty, count(wyniki) as sprawdzone,
      count(*) filter (where oczekiwany_rodzaj is null) as bez_rodzaju,
      count(*) filter (
        where wyniki is not null and oczekiwany_rodzaj is not null and rozpoznany_rodzaj is distinct from oczekiwany_rodzaj
      ) as inny_rodzaj
    from dokumenty
  ), frazy as (
    select exists (select 1 from w where tresc ? 'rozpoznanie') as sa
  )
  select jsonb_build_object(
    'dokumenty', ile.dokumenty, 'sprawdzone', ile.sprawdzone, 'rozne', suma.rozne,
    'zaliczone', ile.dokumenty > 0 and ile.sprawdzone = ile.dokumenty and suma.razem > 0
      and suma.krytyczne_rozne = 0 and suma.pozostale_zgodne * 10 >= suma.pozostale * 9
      and (not frazy.sa or (ile.bez_rodzaju = 0 and ile.inny_rodzaj = 0))
  ) || case when frazy.sa
    then jsonb_build_object('bez_rodzaju', ile.bez_rodzaju, 'inny_rodzaj', ile.inny_rodzaj) else '{}' end
  from suma cross join ile cross join frazy;
$$;

-- Uprawnienia -------------------------------------------------------------------------------------------------

revoke execute on all functions in schema redacta from public;
grant execute on function
  redacta.listy_panelu_wersji_2(),
  redacta.lista_dodaj_z_rodzajem(text, text, text),
  redacta.dokument_testowy_zapisz(uuid, integer, text, text, boolean, text, jsonb, uuid, boolean, text),
  redacta.wynik_testu_zapisz(text, text, uuid, text, text, jsonb, jsonb, text)
to authenticated;
