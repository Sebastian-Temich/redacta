-- Sprawdzenia i wzory zapisów (W-04, W-08, ADR-003, ADR-006).
-- Baza dostaje listę, statusy i skrót dokumentu. Nie ma pola na tekst, cytat ani nazwę pliku.
-- Tylko nowe obiekty, więc poprzednia wersja aplikacji działa bez zmian.

-- Klucz organizacji do skrótu dokumentu: bez niego skrótów nie da się porównać między klientami (ADR-006).
create table redacta.klucze_organizacji (
  organizacja_id uuid primary key references redacta.organizacje (id) on delete cascade,
  klucz bytea not null default extensions.gen_random_bytes(32) check (octet_length(klucz) = 32)
);
insert into redacta.klucze_organizacji (organizacja_id) select id from redacta.organizacje;

create function redacta.nadaj_klucz() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into redacta.klucze_organizacji (organizacja_id) values (new.id);
  return null;
end;
$$;
create trigger organizacje_klucz after insert on redacta.organizacje
for each row execute function redacta.nadaj_klucz();

-- Po usunięciu konta wiersz osoby nie ma danych, więc sprawdzenia zostają jako statystyka (W-02 R6).
create table redacta.sprawdzenia (
  osoba_id uuid not null references redacta.osoby (id),
  -- Nadaje go panel, dlatego jest unikalny tylko dla osoby: cudzy identyfikator niczego nie zdradza.
  id uuid not null,
  -- Jednostka z chwili sprawdzenia: po przejściu osoby do innej historia zostaje przy starej (W-04).
  organizacja_id uuid not null,
  jednostka_id uuid not null,
  wersja_id uuid not null references redacta.wersje_list (id),
  zakres text not null check (zakres in ('dokument', 'zaznaczenie')),
  dokument_skrot text not null check (dokument_skrot ~ '^[0-9a-f]{64}$'),
  kiedy timestamptz not null default now(),
  primary key (osoba_id, id),
  foreign key (jednostka_id, organizacja_id) references redacta.jednostki (id, organizacja_id)
);
create index sprawdzenia_jednostka_idx on redacta.sprawdzenia (jednostka_id, organizacja_id, kiedy desc);
create index sprawdzenia_wersja_idx on redacta.sprawdzenia (wersja_id);

create table redacta.wyniki_sprawdzen (
  osoba_id uuid not null,
  sprawdzenie_id uuid not null,
  punkt_id text not null check (punkt_id ~ '^[a-z0-9_-]{1,64}$'),
  stan text not null check (stan in ('jest', 'brak')),
  primary key (osoba_id, sprawdzenie_id, punkt_id),
  foreign key (osoba_id, sprawdzenie_id) references redacta.sprawdzenia (osoba_id, id) on delete cascade
);

-- Dostęp ------------------------------------------------------------------------------------------

create function redacta.moja_osoba() returns uuid
language sql stable security definer set search_path = '' as $$
  select o.id from redacta.osoby o where o.user_id = (select auth.uid()) and o.stan = 'aktywna';
$$;

-- Wzory, historia i zapis sprawdzeń są tylko przy ważnej licencji, także 14 dni po terminie (W-04 R4, R5).
create function redacta.ma_licencje() returns boolean
language sql stable security definer set search_path = '' as $$
  select redacta.moj_dostep() ->> 'stan' in ('probna', 'aktywna', 'zalegla_platnosc');
$$;

create function redacta.wymagaj_listy(p_lista text) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_dostep constant jsonb := redacta.moj_dostep();
begin
  if not redacta.ma_licencje() then
    perform redacta.odmow('RD403', case v_dostep ->> 'stan' when 'wygasla' then 'licencja_wygasla' else 'brak_dostepu' end);
  end if;
  if not v_dostep -> 'listy' ? p_lista then
    perform redacta.odmow('RD403', 'lista_spoza_licencji');
  end if;
end;
$$;

alter table redacta.klucze_organizacji enable row level security;
alter table redacta.sprawdzenia enable row level security;
alter table redacta.wyniki_sprawdzen enable row level security;

-- Klucz wychodzi tylko przez funkcję, dlatego tabela nie ma uprawnień ani polityki.
grant select on redacta.sprawdzenia, redacta.wyniki_sprawdzen to authenticated;
create policy sprawdzenia_odczyt on redacta.sprawdzenia for select to authenticated
  using (osoba_id = (select redacta.moja_osoba()) and jednostka_id = (select redacta.moja_jednostka()));
-- Podzapytanie też przechodzi przez RLS sprawdzeń.
create policy wyniki_sprawdzen_odczyt on redacta.wyniki_sprawdzen for select to authenticated
  using (osoba_id = (select redacta.moja_osoba()) and exists (
    select 1 from redacta.sprawdzenia s
    where s.osoba_id = wyniki_sprawdzen.osoba_id and s.id = wyniki_sprawdzen.sprawdzenie_id
  ));

-- Operacje ------------------------------------------------------------------------------------------

-- NULL bez ważnej licencji.
create function redacta.klucz_skrotu() returns text
language sql stable security definer set search_path = '' as $$
  select encode(k.klucz, 'hex') from redacta.klucze_organizacji k
  where k.organizacja_id = (select redacta.moja_organizacja()) and (select redacta.ma_licencje());
$$;

-- Ponowienie z tym samym id i treścią zwraca czas pierwszego zapisu, a z inną treścią jest konfliktem.
-- Wersja mogła zostać wycofana po rozpoczęciu sprawdzenia, które kończy się na wersji ze startu (W-06/K4).
create function redacta.sprawdzenie_zapisz(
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

-- Ostatnie 50 sprawdzeń osoby w jej obecnej jednostce; bez ważnej licencji pusta tablica (W-04 R5).
create function redacta.sprawdzenia_moje() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'lista', w.lista_id, 'wersja', w.numer, 'zakres', s.zakres, 'skrot', s.dokument_skrot,
    'kiedy', s.kiedy, 'wyniki', r.wyniki
  ) order by s.kiedy desc), '[]')
  from (
    select * from redacta.sprawdzenia
    where osoba_id = (select redacta.moja_osoba()) and jednostka_id = (select redacta.moja_jednostka())
      and (select redacta.ma_licencje())
    order by kiedy desc limit 50
  ) s
  join redacta.wersje_list w on w.id = s.wersja_id
  cross join lateral (
    select jsonb_object_agg(p.punkt_id, p.stan) as wyniki from redacta.wyniki_sprawdzen p
    where p.osoba_id = s.osoba_id and p.sprawdzenie_id = s.id
  ) r;
$$;

-- Wzór z wersji, na której zrobiono sprawdzenie. NULL: punkt nie ma wzoru.
-- Punkt jest wyłączony po korekcie listy: jego wersję wycofano albo obowiązująca wersja już go nie ma (W-08).
create function redacta.wzor_punktu(p_lista text, p_wersja text, p_punkt text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_szukany constant jsonb := jsonb_build_array(jsonb_build_object('id', p_punkt));
  v_wersja redacta.wersje_list;
begin
  perform redacta.wymagaj_listy(p_lista);
  select * into v_wersja from redacta.wersje_list
  where lista_id = p_lista and numer = p_wersja and stan <> 'szkic' and obowiazuje_od <= now()
    and tresc -> 'punkty' @> v_szukany;
  if not found then
    perform redacta.odmow('RD404', 'nie_znaleziono');
  end if;
  if v_wersja.stan = 'wycofana' or not exists (
    select 1 from redacta.wersje_list where id = redacta.wersja_obowiazujaca(p_lista) and tresc -> 'punkty' @> v_szukany
  ) then
    perform redacta.odmow('RD409', 'punkt_wylaczony');
  end if;
  return (
    select p.punkt ->> 'wzor' from jsonb_array_elements(v_wersja.tresc -> 'punkty') as p (punkt)
    where p.punkt ->> 'id' = p_punkt
  );
end;
$$;

revoke execute on function
  redacta.nadaj_klucz(), redacta.moja_osoba(), redacta.ma_licencje(), redacta.wymagaj_listy(text),
  redacta.klucz_skrotu(), redacta.sprawdzenie_zapisz(uuid, text, text, text, text, jsonb), redacta.sprawdzenia_moje(),
  redacta.wzor_punktu(text, text, text)
from public;
grant execute on function
  redacta.moja_osoba(), redacta.klucz_skrotu(), redacta.sprawdzenie_zapisz(uuid, text, text, text, text, jsonb),
  redacta.sprawdzenia_moje(), redacta.wzor_punktu(text, text, text)
to authenticated;
