-- Przepisy, listy kontrolne, umowy testowe i publikacja (W-06, ADR-004).
-- Zapis idzie wyłącznie przez funkcje, a opublikowanej wersji nie zmieni żadna rola, także właściciel tabel.

-- convert_to jest STABLE, a kodowanie bazy się nie zmienia, więc skrót może być kolumną wyliczaną.
create function redacta.skrot(p_tekst text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(p_tekst, 'UTF8')), 'hex');
$$;

-- Tabele ----------------------------------------------------------------------------------------

create table redacta.regulacje (
  id uuid primary key default gen_random_uuid(),
  nazwa text not null check (nazwa = btrim(nazwa) and char_length(nazwa) between 2 and 200),
  numer text not null check (numer = btrim(numer) and char_length(numer) between 1 and 100),
  zrodlo text not null check (zrodlo ~ '^https://[^\s/]+\.[^\s]+$' and char_length(zrodlo) <= 500),
  -- Identyfikator dodania nadany przez panel: ponowienie po utracie odpowiedzi nie tworzy drugiego wiersza.
  operacja uuid unique,
  wersja integer not null default 1,
  utworzono timestamptz not null default now()
);

-- Wersja jednej jednostki przepisu (np. art. 28 ust. 3) w okresie obowiązywania. Punkt listy wskazuje jej id (R1).
create table redacta.przepisy (
  id uuid primary key default gen_random_uuid(),
  regulacja_id uuid not null references redacta.regulacje (id),
  oznaczenie text not null check (oznaczenie = btrim(oznaczenie) and char_length(oznaczenie) between 2 and 200),
  tresc text not null check (char_length(btrim(tresc)) between 1 and 20000),
  od date not null,
  "do" date,
  wersja integer not null default 1,
  utworzono timestamptz not null default now(),
  constraint przepisy_daty check ("do" > od)
);
create index przepisy_regulacja_idx on redacta.przepisy (regulacja_id, oznaczenie, od);

create table redacta.listy (
  id text primary key check (id ~ '^[a-z][a-z0-9_]{1,59}$'),
  nazwa text not null check (nazwa = btrim(nazwa) and char_length(nazwa) between 2 and 120),
  utworzono timestamptz not null default now()
);

create table redacta.wersje_list (
  id uuid primary key default gen_random_uuid(),
  lista_id text not null references redacta.listy (id),
  numer text not null check (numer ~ '^[1-9][0-9]{0,3}\.[0-9]{1,4}$'),
  stan text not null default 'szkic' check (stan in ('szkic', 'opublikowana', 'wycofana')),
  -- Kształt sprawdza API schematem z packages/kontrakt (TrescListy).
  tresc jsonb not null check (jsonb_typeof(tresc -> 'punkty') = 'array'),
  -- jsonb porządkuje pola, więc ta sama treść ma ten sam skrót.
  skrot text not null generated always as (redacta.skrot(tresc::text)) stored,
  rewizja integer not null default 1,
  -- Powód ostatniej zmiany; wszystkie są w dzienniku.
  powod text check (char_length(powod) between 5 and 500),
  -- Konta, które zapisały ten szkic. Bez klucza obcego: usunięcie konta nie może zmienić opublikowanej wersji.
  autorzy uuid[] not null default '{}',
  -- Wersja, na której powstał szkic; z nią porównują się testy.
  poprzednia_id uuid references redacta.wersje_list (id),
  obowiazuje_od timestamptz,
  utworzono timestamptz not null default now(),
  constraint wersje_list_numer_unikalny unique (lista_id, numer),
  constraint wersje_list_data check ((stan = 'szkic') = (obowiazuje_od is null))
);
create unique index wersje_list_jeden_szkic on redacta.wersje_list (lista_id) where stan = 'szkic';
create index wersje_list_poprzednia_idx on redacta.wersje_list (poprzednia_id);
-- Dla `wersja_obowiazujaca`: jeden wiersz z indeksu zamiast wszystkich wersji listy (plany w raporcie T-12).
create index wersje_list_obowiazujaca_idx on redacta.wersje_list (lista_id, obowiazuje_od desc) where stan = 'opublikowana';

-- Wyłącznie fikcyjne umowy (R9).
create table redacta.umowy_testowe (
  id uuid primary key default gen_random_uuid(),
  lista_id text not null references redacta.listy (id),
  nazwa text not null check (nazwa = btrim(nazwa) and char_length(nazwa) between 2 and 120),
  fikcyjna boolean not null check (fikcyjna),
  tekst text not null check (char_length(tekst) between 1 and 180000),
  tekst_skrot text not null generated always as (redacta.skrot(tekst)) stored,
  -- {"id punktu": "jest" | "brak"}
  oczekiwane jsonb not null check (jsonb_typeof(oczekiwane) = 'object'),
  -- Jak w regulacjach.
  operacja uuid unique,
  rewizja integer not null default 1,
  utworzono timestamptz not null default now()
);
create index umowy_testowe_lista_idx on redacta.umowy_testowe (lista_id);

-- Wynik jest ważny tylko dla tej treści szkicu i tego tekstu umowy (R3).
create table redacta.wyniki_testow (
  wersja_id uuid not null references redacta.wersje_list (id),
  umowa_id uuid not null references redacta.umowy_testowe (id),
  tresc_skrot text not null,
  tekst_skrot text not null,
  wyniki jsonb not null check (jsonb_typeof(wyniki) = 'object'),
  -- Wynik poprzedniej wersji listy na tej samej umowie; NULL przy pierwszej wersji.
  poprzednie jsonb,
  kiedy timestamptz not null default now(),
  primary key (wersja_id, umowa_id)
);
create index wyniki_testow_umowa_idx on redacta.wyniki_testow (umowa_id);

create table redacta.ustawienia (
  jedyne boolean primary key default true check (jedyne),
  -- R5: przed pierwszym klientem wyłączone.
  wlasne_szkice boolean not null default true
);
insert into redacta.ustawienia default values;

-- Istniejące licencje wskazują listy po identyfikatorze, więc te listy muszą być w tabeli.
insert into redacta.listy (id, nazwa) values ('umowa_powierzenia', 'Umowa powierzenia');
insert into redacta.listy (id, nazwa)
  select distinct l.id, l.id from redacta.licencje cross join unnest(listy) as l (id)
on conflict (id) do nothing;

-- Niezmienność opublikowanych wersji (R2) ---------------------------------------------------------

create function redacta.pilnuj_wersji() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.stan = 'szkic' then
    return case tg_op when 'DELETE' then old else new end;
  end if;
  -- Kolumna skrot jest wyliczana po wyzwalaczu, więc nie ma jej jeszcze w NEW; pilnuje jej tresc.
  if tg_op = 'UPDATE' and old.stan = 'opublikowana' and new.stan = 'wycofana'
    and to_jsonb(new) - array['stan', 'skrot'] = to_jsonb(old) - array['stan', 'skrot']
  then
    return new;
  end if;
  raise exception using errcode = 'RD409', message = 'wersja_niezmienna', detail = '';
end;
$$;
create trigger wersje_list_niezmienne before update or delete on redacta.wersje_list
for each row execute function redacta.pilnuj_wersji();

create function redacta.pilnuj_list_licencji() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from unnest(new.listy) as l (id) where not exists (select 1 from redacta.listy where id = l.id)) then
    perform redacta.odmow('RD422', 'listy');
  end if;
  return new;
end;
$$;
create trigger licencje_istniejace_listy before insert or update of listy on redacta.licencje
for each row execute function redacta.pilnuj_list_licencji();

-- RLS: treść list czyta ekspert i zatwierdzający; administrator tylko nazwy list i ustawienie ----------

create function redacta.redaguje_listy() returns boolean
language sql stable security definer set search_path = '' as $$
  select redacta.ma_role_iskt('ekspert') or redacta.ma_role_iskt('zatwierdzajacy');
$$;

alter table redacta.regulacje enable row level security;
alter table redacta.przepisy enable row level security;
alter table redacta.listy enable row level security;
alter table redacta.wersje_list enable row level security;
alter table redacta.umowy_testowe enable row level security;
alter table redacta.wyniki_testow enable row level security;
alter table redacta.ustawienia enable row level security;

grant select on
  redacta.regulacje, redacta.przepisy, redacta.listy, redacta.wersje_list, redacta.umowy_testowe,
  redacta.wyniki_testow, redacta.ustawienia
to authenticated;

create policy regulacje_odczyt on redacta.regulacje for select to authenticated
  using ((select redacta.redaguje_listy()));
create policy przepisy_odczyt on redacta.przepisy for select to authenticated
  using ((select redacta.redaguje_listy()));
create policy listy_odczyt on redacta.listy for select to authenticated
  using ((select redacta.redaguje_listy()) or (select redacta.ma_role_iskt('administrator')));
create policy wersje_list_odczyt on redacta.wersje_list for select to authenticated
  using ((select redacta.redaguje_listy()));
create policy umowy_testowe_odczyt on redacta.umowy_testowe for select to authenticated
  using ((select redacta.redaguje_listy()));
create policy wyniki_testow_odczyt on redacta.wyniki_testow for select to authenticated
  using ((select redacta.redaguje_listy()));
create policy ustawienia_odczyt on redacta.ustawienia for select to authenticated
  using ((select redacta.redaguje_listy()) or (select redacta.ma_role_iskt('administrator')));

-- Odczyty wspólne dla API i publikacji ----------------------------------------------------------------

-- Wersja, na której teraz pracują klienci. Po wycofaniu jest nią poprzednia opublikowana.
create function redacta.wersja_obowiazujaca(p_lista text) returns uuid
language sql stable set search_path = '' as $$
  select id from redacta.wersje_list
  where lista_id = p_lista and stan = 'opublikowana' and obowiazuje_od <= now()
  order by obowiazuje_od desc limit 1;
$$;

-- R4: wszystkie wyniki punktów krytycznych i co najmniej 90% pozostałych zgodne z oczekiwanymi. Punkt bez
-- oczekiwanego wyniku liczy się jako różnica. Oczekiwane wyniki są brane na bieżąco, bo nie zmieniają tego, co znalazł silnik.
create function redacta.ocena_testow(p_wersja uuid) returns jsonb
language sql stable set search_path = '' as $$
  with w as (
    select id, lista_id, skrot, tresc from redacta.wersje_list where id = p_wersja
  ), dokumenty as (
    select u.oczekiwane, t.wyniki
    from w
    join redacta.umowy_testowe u on u.lista_id = w.lista_id
    left join redacta.wyniki_testow t on t.wersja_id = w.id and t.umowa_id = u.id
      and t.tresc_skrot = w.skrot and t.tekst_skrot = u.tekst_skrot
  ), punkty as (
    select p.punkt ->> 'waga' = 'krytyczny' as krytyczny,
      coalesce(d.wyniki ->> (p.punkt ->> 'id') = d.oczekiwane ->> (p.punkt ->> 'id'), false) as zgodny
    from w cross join dokumenty d cross join lateral jsonb_array_elements(w.tresc -> 'punkty') as p (punkt)
    where d.wyniki is not null
  ), suma as (
    select count(*) as razem, count(*) filter (where not zgodny) as rozne,
      count(*) filter (where krytyczny and not zgodny) as krytyczne_rozne,
      count(*) filter (where not krytyczny) as pozostale,
      count(*) filter (where not krytyczny and zgodny) as pozostale_zgodne
    from punkty
  ), ile as (
    select count(*) as dokumenty, count(wyniki) as sprawdzone from dokumenty
  )
  select jsonb_build_object(
    'dokumenty', ile.dokumenty, 'sprawdzone', ile.sprawdzone, 'rozne', suma.rozne,
    'zaliczone', ile.dokumenty > 0 and ile.sprawdzone = ile.dokumenty and suma.razem > 0
      and suma.krytyczne_rozne = 0 and suma.pozostale_zgodne * 10 >= suma.pozostale * 9
  )
  from suma cross join ile;
$$;

-- Role i blokady ----------------------------------------------------------------------------------------

create function redacta.wymagaj_roli(p_rola text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  perform redacta.wymagaj_sesji();
  if not redacta.sesja_aktywna(true) then
    perform redacta.odmow('RD403', 'brak_drugiego_skladnika');
  end if;
  if not redacta.ma_role_iskt(p_rola) then
    perform redacta.odmow('RD403', 'brak_roli');
  end if;
  return auth.uid();
end;
$$;

-- Wszystkie zmiany jednej listy idą po kolei, więc publikacja nie minie się z zapisem szkicu ani umowy testowej.
create function redacta.zablokuj_liste(p_lista text) returns redacta.listy
language plpgsql security definer set search_path = '' as $$
declare
  v_lista redacta.listy;
begin
  select * into v_lista from redacta.listy where id = p_lista for update;
  if not found then
    perform redacta.odmow('RD404', 'nie_znaleziono');
  end if;
  return v_lista;
end;
$$;

create function redacta.wersja_do_zmiany(p_lista text, p_numer text) returns redacta.wersje_list
language plpgsql security definer set search_path = '' as $$
declare
  v_wersja redacta.wersje_list;
begin
  perform redacta.zablokuj_liste(p_lista);
  select * into v_wersja from redacta.wersje_list where lista_id = p_lista and numer = p_numer;
  if not found then
    perform redacta.odmow('RD404', 'nie_znaleziono');
  end if;
  return v_wersja;
end;
$$;

create function redacta.szkic_do_zmiany(p_lista text, p_numer text, p_rewizja integer) returns redacta.wersje_list
language plpgsql security definer set search_path = '' as $$
declare
  v_wersja redacta.wersje_list := redacta.wersja_do_zmiany(p_lista, p_numer);
begin
  if v_wersja.stan <> 'szkic' then
    perform redacta.odmow('RD409', 'wersja_niezmienna');
  end if;
  if v_wersja.rewizja is distinct from p_rewizja then
    perform redacta.odmow('RD409', 'konflikt_wersji');
  end if;
  return v_wersja;
end;
$$;

-- Regulacje i przepisy --------------------------------------------------------------------------------------

-- Ponowione dodanie z tą samą operacją zwraca istniejący wiersz, a z inną treścią jest konfliktem.
create function redacta.regulacja_zapisz(
  p_id uuid, p_wersja integer, p_nazwa text, p_numer text, p_zrodlo text, p_operacja uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_przed redacta.regulacje;
  v_po redacta.regulacje;
begin
  perform redacta.wymagaj_roli('ekspert');
  if p_id is null then
    insert into redacta.regulacje (nazwa, numer, zrodlo, operacja)
    values (btrim(p_nazwa), btrim(p_numer), btrim(p_zrodlo), p_operacja)
    on conflict (operacja) do nothing returning * into v_po;
    if not found then
      select * into v_po from redacta.regulacje where operacja = p_operacja;
      if (v_po.nazwa, v_po.numer, v_po.zrodlo) is distinct from (btrim(p_nazwa), btrim(p_numer), btrim(p_zrodlo)) then
        perform redacta.odmow('RD409', 'operacja_uzyta');
      end if;
      return v_po.id;
    end if;
  else
    select * into v_przed from redacta.regulacje where id = p_id for update;
    if not found then
      perform redacta.odmow('RD404', 'nie_znaleziono');
    end if;
    if v_przed.wersja is distinct from p_wersja then
      perform redacta.odmow('RD409', 'konflikt_wersji');
    end if;
    update redacta.regulacje
    set nazwa = btrim(p_nazwa), numer = btrim(p_numer), zrodlo = btrim(p_zrodlo), wersja = wersja + 1
    where id = p_id returning * into v_po;
  end if;
  perform redacta.dopisz_dziennik(
    'regulacja.zapis', null, v_po.id,
    case when p_id is not null then
      jsonb_build_object('nazwa', v_przed.nazwa, 'numer', v_przed.numer, 'zrodlo', v_przed.zrodlo)
    end,
    jsonb_build_object('nazwa', v_po.nazwa, 'numer', v_po.numer, 'zrodlo', v_po.zrodlo)
  );
  return v_po.id;
exception
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'regulacja');
end;
$$;

-- Przepis użyty w wydanej wersji listy zostaje bez zmian; można tylko podać, do kiedy obowiązywał (R1, R2).
create function redacta.przepis_zapisz(
  p_id uuid, p_wersja integer, p_regulacja uuid, p_oznaczenie text, p_tresc text, p_od date, p_do date
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_regulacja constant uuid := coalesce((select regulacja_id from redacta.przepisy where id = p_id), p_regulacja);
  v_przed redacta.przepisy;
  v_po redacta.przepisy;
begin
  perform redacta.wymagaj_roli('ekspert');
  perform 1 from redacta.regulacje where id = v_regulacja for update;
  if not found then
    perform redacta.odmow('RD404', 'nie_znaleziono');
  end if;
  if p_do <= p_od then
    perform redacta.odmow('RD422', 'daty');
  end if;
  if exists (
    select 1 from redacta.przepisy
    where regulacja_id = v_regulacja and lower(oznaczenie) = lower(btrim(p_oznaczenie)) and id is distinct from p_id
      and daterange(od, "do", '[]') && daterange(p_od, p_do, '[]')
  ) then
    perform redacta.odmow('RD422', 'daty_nachodza');
  end if;

  if p_id is null then
    insert into redacta.przepisy (regulacja_id, oznaczenie, tresc, od, "do")
    values (v_regulacja, btrim(p_oznaczenie), p_tresc, p_od, p_do) returning * into v_po;
  else
    select * into v_przed from redacta.przepisy where id = p_id for update;
    if not found then
      perform redacta.odmow('RD404', 'nie_znaleziono');
    end if;
    if v_przed.wersja is distinct from p_wersja then
      perform redacta.odmow('RD409', 'konflikt_wersji');
    end if;
    if (v_przed.oznaczenie, v_przed.tresc, v_przed.od) is distinct from (btrim(p_oznaczenie), p_tresc, p_od) and exists (
      select 1 from redacta.wersje_list
      where stan <> 'szkic'
        and tresc -> 'punkty' @> jsonb_build_array(jsonb_build_object('przepisy', jsonb_build_array(p_id)))
    ) then
      perform redacta.odmow('RD409', 'przepis_uzyty');
    end if;
    update redacta.przepisy
    set oznaczenie = btrim(p_oznaczenie), tresc = p_tresc, od = p_od, "do" = p_do, wersja = wersja + 1
    where id = p_id returning * into v_po;
  end if;
  perform redacta.dopisz_dziennik(
    'przepis.zapis', null, v_po.id,
    case when p_id is not null then to_jsonb(v_przed) - array['id', 'regulacja_id', 'wersja', 'utworzono'] end,
    to_jsonb(v_po) - array['id', 'regulacja_id', 'wersja', 'utworzono']
  );
  return v_po.id;
exception
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'przepis');
end;
$$;

-- Listy i szkice --------------------------------------------------------------------------------------------

-- Szkic następnej wersji na podstawie ostatniej wydanej; klienci zostają na obowiązującej.
create function redacta.szkic_utworz(p_lista text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_konto constant uuid := redacta.wymagaj_roli('ekspert');
  v_lista constant redacta.listy := redacta.zablokuj_liste(p_lista);
  v_ostatni integer[];
  v_podstawa redacta.wersje_list;
  v_po redacta.wersje_list;
begin
  if exists (select 1 from redacta.wersje_list where lista_id = p_lista and stan = 'szkic') then
    perform redacta.odmow('RD409', 'szkic_istnieje');
  end if;
  select max(string_to_array(numer, '.')::integer[]) into v_ostatni from redacta.wersje_list where lista_id = p_lista;
  select * into v_podstawa from redacta.wersje_list where lista_id = p_lista
  order by stan = 'opublikowana' desc, obowiazuje_od desc limit 1;

  insert into redacta.wersje_list (lista_id, numer, tresc, autorzy, poprzednia_id) values (
    p_lista,
    case when v_ostatni is null then '1.0' else v_ostatni[1] || '.' || v_ostatni[2] + 1 end,
    coalesce(v_podstawa.tresc, jsonb_build_object(
      'nazwa', v_lista.nazwa, 'stan_prawny', (now() at time zone 'Europe/Warsaw')::date, 'punkty', '[]'::jsonb
    )),
    array[v_konto], v_podstawa.id
  ) returning * into v_po;
  perform redacta.dopisz_dziennik(
    'lista.nowy_szkic', null, v_po.id, null, jsonb_build_object('lista', v_lista.nazwa, 'numer', v_po.numer)
  );
  return v_po.numer;
end;
$$;

create function redacta.lista_dodaj(p_id text, p_nazwa text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform redacta.wymagaj_roli('ekspert');
  insert into redacta.listy (id, nazwa) values (p_id, btrim(p_nazwa));
  return redacta.szkic_utworz(p_id);
exception
  when unique_violation then
    perform redacta.odmow('RD409', 'lista_istnieje');
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'nazwa_listy');
end;
$$;

-- Kształt treści sprawdza API. Baza pilnuje rewizji, powodu i tego, że każdy punkt wskazuje istniejący przepis.
create function redacta.szkic_zapisz(p_lista text, p_numer text, p_rewizja integer, p_powod text, p_tresc jsonb)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_konto constant uuid := redacta.wymagaj_roli('ekspert');
  v_przed constant redacta.wersje_list := redacta.szkic_do_zmiany(p_lista, p_numer, p_rewizja);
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

-- Umowy testowe i wyniki ---------------------------------------------------------------------------------------

create function redacta.umowa_testowa_zapisz(
  p_id uuid, p_rewizja integer, p_lista text, p_nazwa text, p_fikcyjna boolean, p_tekst text, p_oczekiwane jsonb,
  p_operacja uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_lista constant text := coalesce((select lista_id from redacta.umowy_testowe where id = p_id), p_lista);
  v_przed redacta.umowy_testowe;
  v_po redacta.umowy_testowe;
begin
  perform redacta.wymagaj_roli('ekspert');
  perform redacta.zablokuj_liste(v_lista);
  if p_fikcyjna is not true then
    perform redacta.odmow('RD422', 'fikcyjna');
  end if;
  if p_id is null then
    insert into redacta.umowy_testowe (lista_id, nazwa, fikcyjna, tekst, oczekiwane, operacja)
    values (v_lista, btrim(p_nazwa), true, p_tekst, p_oczekiwane, p_operacja)
    on conflict (operacja) do nothing returning * into v_po;
    if not found then
      select * into v_po from redacta.umowy_testowe where operacja = p_operacja;
      if (v_po.lista_id, v_po.nazwa, v_po.tekst, v_po.oczekiwane)
        is distinct from (v_lista, btrim(p_nazwa), p_tekst, p_oczekiwane)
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
    set nazwa = btrim(p_nazwa), tekst = p_tekst, oczekiwane = p_oczekiwane, rewizja = rewizja + 1
    where id = p_id returning * into v_po;
  end if;
  -- Zmiana oczekiwanego wyniku może odblokować publikację, więc dziennik ma obie wartości.
  perform redacta.dopisz_dziennik(
    'umowa_testowa.zapis', null, v_po.id,
    case when p_id is not null then
      jsonb_build_object('nazwa', v_przed.nazwa, 'tekst_skrot', v_przed.tekst_skrot, 'oczekiwane', v_przed.oczekiwane)
    end,
    jsonb_build_object('nazwa', v_po.nazwa, 'tekst_skrot', v_po.tekst_skrot, 'oczekiwane', v_po.oczekiwane)
  );
  return v_po.id;
exception
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'umowa_testowa');
end;
$$;

-- Wynik liczy API silnikiem. Skróty mówią, co silnik czytał; gdy treść zmieniła się w trakcie, wynik przepada.
create function redacta.test_zapisz(
  p_lista text, p_numer text, p_umowa uuid, p_tresc_skrot text, p_tekst_skrot text, p_wyniki jsonb, p_poprzednie jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_wersja redacta.wersje_list;
begin
  perform redacta.wymagaj_roli('ekspert');
  v_wersja := redacta.wersja_do_zmiany(p_lista, p_numer);
  if v_wersja.stan <> 'szkic' then
    perform redacta.odmow('RD409', 'wersja_niezmienna');
  end if;
  if v_wersja.skrot is distinct from p_tresc_skrot or not exists (
    select 1 from redacta.umowy_testowe where id = p_umowa and lista_id = p_lista and tekst_skrot = p_tekst_skrot
  ) then
    perform redacta.odmow('RD409', 'konflikt_wersji');
  end if;
  insert into redacta.wyniki_testow (wersja_id, umowa_id, tresc_skrot, tekst_skrot, wyniki, poprzednie)
  values (v_wersja.id, p_umowa, p_tresc_skrot, p_tekst_skrot, p_wyniki, p_poprzednie)
  on conflict (wersja_id, umowa_id) do update set
    tresc_skrot = excluded.tresc_skrot, tekst_skrot = excluded.tekst_skrot, wyniki = excluded.wyniki,
    poprzednie = excluded.poprzednie, kiedy = now();
end;
$$;

-- Publikacja ------------------------------------------------------------------------------------------------------

-- p_od NULL: od razu. Data: od północy w Warszawie.
create function redacta.wersja_opublikuj(
  p_lista text, p_numer text, p_rewizja integer, p_od date, p_uzasadnienie text
) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_konto constant uuid := redacta.wymagaj_roli('zatwierdzajacy');
  v_wersja constant redacta.wersje_list := redacta.szkic_do_zmiany(p_lista, p_numer, p_rewizja);
  -- Szkic z importu nie ma autorów, więc traktujemy go jak własny.
  v_wlasny constant boolean := v_wersja.autorzy = '{}' or v_konto = any (v_wersja.autorzy);
  v_uzasadnienie constant text := nullif(btrim(p_uzasadnienie), '');
  v_od constant timestamptz := coalesce(p_od::timestamp at time zone 'Europe/Warsaw', now());
begin
  -- przepis_zapisz bierze te same wiersze do zmiany, więc nie minie się z publikacją: albo zmieni przepis przed
  -- nią, albo zobaczy opublikowaną wersję i odmówi. Stała kolejność, żeby dwie publikacje się nie zakleszczyły.
  perform 1 from redacta.przepisy where id in (
    select w.id::uuid from jsonb_array_elements(v_wersja.tresc -> 'punkty') as p (punkt)
    cross join jsonb_array_elements_text(p.punkt -> 'przepisy') as w (id)
  ) order by id for share;
  if not (redacta.ocena_testow(v_wersja.id) ->> 'zaliczone')::boolean then
    perform redacta.odmow('RD409', 'brak_testow');
  end if;
  if v_wlasny and not (select wlasne_szkice from redacta.ustawienia) then
    perform redacta.odmow('RD403', 'wlasny_szkic');
  end if;
  if (v_wlasny and v_uzasadnienie is null) or char_length(v_uzasadnienie) not between 5 and 500 then
    perform redacta.odmow('RD422', 'uzasadnienie');
  end if;
  if p_od is not null and v_od <= now() then
    perform redacta.odmow('RD422', 'data_publikacji');
  end if;
  -- Inaczej starsza, zaplanowana wersja zastąpiłaby później nowszą.
  if exists (
    select 1 from redacta.wersje_list where lista_id = p_lista and stan = 'opublikowana' and obowiazuje_od >= v_od
  ) then
    perform redacta.odmow('RD409', 'zaplanowana_wersja');
  end if;

  update redacta.wersje_list set stan = 'opublikowana', obowiazuje_od = v_od where id = v_wersja.id;
  perform redacta.dopisz_dziennik('lista.publikacja', null, v_wersja.id, null, jsonb_strip_nulls(jsonb_build_object(
    'lista', (select nazwa from redacta.listy where id = p_lista), 'numer', p_numer,
    'obowiazuje_od', (v_od at time zone 'Europe/Warsaw')::date, 'wlasny_szkic', v_wlasny, 'uzasadnienie', v_uzasadnienie
  )));
  return v_od;
end;
$$;

create function redacta.wersja_wycofaj(p_lista text, p_numer text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_wersja redacta.wersje_list;
begin
  perform redacta.wymagaj_roli('zatwierdzajacy');
  v_wersja := redacta.wersja_do_zmiany(p_lista, p_numer);
  if v_wersja.stan <> 'opublikowana' then
    perform redacta.odmow('RD409', 'nie_opublikowana');
  end if;
  update redacta.wersje_list set stan = 'wycofana' where id = v_wersja.id;
  perform redacta.dopisz_dziennik('lista.wycofanie', null, v_wersja.id, null, jsonb_build_object(
    'lista', (select nazwa from redacta.listy where id = p_lista), 'numer', p_numer
  ));
end;
$$;

create function redacta.ustaw_wlasne_szkice(p_wlaczone boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_przed boolean;
begin
  perform redacta.wymagaj_administratora();
  if p_wlaczone is null then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
  end if;
  select wlasne_szkice into v_przed from redacta.ustawienia for update;
  update redacta.ustawienia set wlasne_szkice = p_wlaczone;
  perform redacta.dopisz_dziennik(
    'ustawienia.wlasne_szkice', null, null,
    jsonb_build_object('wlasne_szkice', v_przed), jsonb_build_object('wlasne_szkice', p_wlaczone)
  );
end;
$$;

-- Uprawnienia ---------------------------------------------------------------------------------------------------------

revoke execute on all functions in schema redacta from public;
grant execute on function
  redacta.redaguje_listy(),
  redacta.wersja_obowiazujaca(text),
  redacta.ocena_testow(uuid),
  redacta.regulacja_zapisz(uuid, integer, text, text, text, uuid),
  redacta.przepis_zapisz(uuid, integer, uuid, text, text, date, date),
  redacta.lista_dodaj(text, text),
  redacta.szkic_utworz(text),
  redacta.szkic_zapisz(text, text, integer, text, jsonb),
  redacta.umowa_testowa_zapisz(uuid, integer, text, text, boolean, text, jsonb, uuid),
  redacta.test_zapisz(text, text, uuid, text, text, jsonb, jsonb),
  redacta.wersja_opublikuj(text, text, integer, date, text),
  redacta.wersja_wycofaj(text, text),
  redacta.ustaw_wlasne_szkice(boolean)
to authenticated;
