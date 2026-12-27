-- Decyzje przy punktach sprawdzenia (W-11, W-08/K4, ADR-003, ADR-006).
-- Nowa tabela i funkcja. sprawdzenia_moje() dostaje dodatkowe pole, a poprzednia wersja panelu jej nie woła.

create table redacta.decyzje (
  osoba_id uuid not null,
  sprawdzenie_id uuid not null,
  punkt_id text not null,
  -- Numer operacji z panelu: ponowienie i spóźnione żądanie niczego nie nadpiszą.
  numer integer not null check (numer > 0),
  -- NULL: decyzję cofnięto. Wiersz zostaje, bo pamięta numer.
  decyzja text check (decyzja in ('wstawiono', 'komentarz', 'pominieto', 'sprawdzone')),
  powod text check (powod in ('inny_dokument', 'nie_dotyczy', 'uzgodnienie')),
  kiedy timestamptz not null default now(),
  primary key (osoba_id, sprawdzenie_id, punkt_id),
  foreign key (osoba_id, sprawdzenie_id, punkt_id)
    references redacta.wyniki_sprawdzen (osoba_id, sprawdzenie_id, punkt_id) on delete cascade,
  check (powod is null or decyzja is not distinct from 'pominieto')
);

alter table redacta.decyzje enable row level security;
grant select on redacta.decyzje to authenticated;
-- Podzapytanie też przechodzi przez RLS sprawdzeń.
create policy decyzje_odczyt on redacta.decyzje for select to authenticated
  using (osoba_id = (select redacta.moja_osoba()) and exists (
    select 1 from redacta.sprawdzenia s
    where s.osoba_id = decyzje.osoba_id and s.id = decyzje.sprawdzenie_id
  ));

-- Zapis albo cofnięcie (p_decyzja NULL). p_skrot: skrót dokumentu po zmianie zrobionej przez Redactę (ADR-006).
create function redacta.decyzja_zapisz(
  p_sprawdzenie uuid, p_punkt text, p_numer integer, p_decyzja text, p_powod text, p_skrot text
) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_osoba constant uuid := redacta.moja_osoba();
  v_lista text;
  v_waga text;
  v_stan text;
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
    update redacta.sprawdzenia set dokument_skrot = p_skrot where osoba_id = v_osoba and id = p_sprawdzenie;
  end if;
  return v_kiedy;
exception
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
end;
$$;

-- Jak dotąd, a do tego decyzje według punktu.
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

revoke execute on function redacta.decyzja_zapisz(uuid, text, integer, text, text, text) from public;
grant execute on function redacta.decyzja_zapisz(uuid, text, integer, text, text, text) to authenticated;
