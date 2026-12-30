-- Prośby o dostęp przez organizację i ich rozpatrzenie przez ISKT (W-22/K7, W-23, ADR-008, ADR-009).

create table redacta.prosby_o_dostep (
  id uuid primary key default gen_random_uuid(),
  -- Jedna prośba na konto; ponowna nadpisuje dane.
  user_id uuid not null constraint prosby_konto_unikalne unique references auth.users (id) on delete cascade,
  organizacja text not null check (organizacja = btrim(organizacja) and char_length(organizacja) between 2 and 200),
  rodzaj text not null check (rodzaj in ('samorzad', 'firma')),
  nip text check (nip is null or redacta.nip_poprawny(nip)),
  stan text not null default 'czeka' check (stan in ('czeka', 'przypisana', 'odrzucona')),
  -- Od kiedy osoba czeka. Poprawienie danych nie zmienia miejsca w kolejce ani nie przedłuża 90 dni.
  zlozono timestamptz not null default now(),
  rozpatrzono timestamptz,
  constraint prosby_rozpatrzenie check ((stan = 'czeka') = (rozpatrzono is null))
);
-- Czyszczenie po 90 dniach.
create index prosby_wiek_idx on redacta.prosby_o_dostep ((coalesce(rozpatrzono, zlozono)));

alter table redacta.prosby_o_dostep enable row level security;

create function redacta.prosba_aktualna(p_prosba redacta.prosby_o_dostep) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(p_prosba.rozpatrzono, p_prosba.zlozono) > now() - interval '90 days';
$$;

-- Osoba --------------------------------------------------------------------------------------------

create function redacta.prosba_zloz(p_organizacja text, p_rodzaj text, p_nip text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_konto constant uuid := redacta.wymagaj_sesji();
  v_email constant text := redacta.zablokuj_konto(v_konto);
  v_nazwa constant text := btrim(p_organizacja);
  v_nip constant text := nullif(regexp_replace(p_nip, '[\s-]', '', 'g'), '');
begin
  if v_email is null then
    perform redacta.odmow('RD403', 'brak_dostepu');
  end if;
  if redacta.w_organizacji(v_konto, v_email) then
    perform redacta.odmow('RD409', 'dostep_organizacji');
  end if;
  if v_nazwa is null or char_length(v_nazwa) not between 2 and 200 then
    perform redacta.odmow('RD422', 'organizacja');
  end if;
  if p_rodzaj is null or p_rodzaj not in ('samorzad', 'firma') then
    perform redacta.odmow('RD422', 'rodzaj');
  end if;
  if v_nip is not null and not redacta.nip_poprawny(v_nip) then
    perform redacta.odmow('RD422', 'nip');
  end if;

  insert into redacta.prosby_o_dostep as p (user_id, organizacja, rodzaj, nip) values (v_konto, v_nazwa, p_rodzaj, v_nip)
  on conflict (user_id) do update set
    organizacja = excluded.organizacja, rodzaj = excluded.rodzaj, nip = excluded.nip, stan = 'czeka', rozpatrzono = null,
    zlozono = case when p.stan = 'czeka' and redacta.prosba_aktualna(p) then p.zlozono else now() end;
end;
$$;

-- Prośba zalogowanej osoby; NULL, gdy jej nie ma albo minęło 90 dni.
create function redacta.moja_prosba() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'organizacja', p.organizacja, 'rodzaj', p.rodzaj, 'nip', p.nip, 'stan', p.stan, 'zlozono', p.zlozono
  )
  from redacta.prosby_o_dostep p
  where p.user_id = redacta.wymagaj_sesji() and redacta.prosba_aktualna(p);
$$;

-- Dodanie osoby ------------------------------------------------------------------------------------

-- Jak dotąd, a do tego: osoba z demo przechodzi do organizacji (W-22 R5), jej prośba jest rozpatrzona,
-- a do klienta indywidualnego nikogo się nie dodaje (W-23 R8).
create or replace function redacta.osoba_dodaj(
  p_jednostka uuid, p_imie_nazwisko text, p_email text, p_rola text, p_token_skrot text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_imie constant text := btrim(p_imie_nazwisko);
  v_email constant text := lower(btrim(p_email));
  v_organizacja uuid;
  v_typ text;
  v_osoba redacta.osoby;
  v_konto uuid;
  v_zaproszenie uuid;
begin
  perform redacta.wymagaj_administratora();
  if v_imie is null or char_length(v_imie) not between 2 and 120 then
    perform redacta.odmow('RD422', 'imie_nazwisko');
  end if;
  if v_email is null or not redacta.email_poprawny(v_email) then
    perform redacta.odmow('RD422', 'email');
  end if;
  if p_rola is null or p_rola not in ('uzytkownik', 'iod') then
    perform redacta.odmow('RD422', 'rola');
  end if;

  select j.organizacja_id, org.typ into v_organizacja, v_typ
  from redacta.jednostki j join redacta.organizacje org on org.id = j.organizacja_id where j.id = p_jednostka;
  if not found then
    perform redacta.odmow('RD404', 'nie_znaleziono');
  end if;
  if v_typ = 'osoba' then
    perform redacta.odmow('RD409', 'osoba_indywidualna');
  end if;
  -- Konto przed organizacją, tak jak w przypisaniu i usunięciu konta.
  v_konto := redacta.konto_potwierdzone(v_email);
  if v_konto is not null and redacta.zablokuj_konto(v_konto) is null then
    v_konto := null;
  end if;
  perform redacta.zablokuj_organizacje(v_organizacja);
  perform 1 from redacta.jednostki where id = p_jednostka for update;
  select o.* into v_osoba from redacta.osoby o join redacta.organizacje org on org.id = o.organizacja_id
  where o.email = v_email and org.typ <> 'osoba';
  if found and v_osoba.organizacja_id = v_organizacja then
    perform redacta.odmow('RD409', 'osoba_istnieje');
  elsif found then
    perform redacta.odmow(
      'RD409', 'osoba_w_innej_organizacji', (select nazwa from redacta.organizacje where id = v_osoba.organizacja_id)
    );
  end if;
  perform redacta.zajmij_stanowisko(p_jednostka);

  perform redacta.demo_zakoncz(v_email);
  -- Konto potwierdzone w trakcie, jak w poprzedniej wersji: odczyt tuż przed zapisem.
  v_konto := coalesce(v_konto, redacta.konto_potwierdzone(v_email));
  insert into redacta.osoby (organizacja_id, jednostka_id, user_id, imie_nazwisko, email, rola, stan)
  values (
    v_organizacja, p_jednostka, v_konto, v_imie, v_email, p_rola,
    case when v_konto is null then 'zaproszona' else 'aktywna' end
  ) returning * into v_osoba;
  if v_konto is null then
    insert into redacta.zaproszenia (osoba_id, token_skrot) values (v_osoba.id, p_token_skrot)
    returning id into v_zaproszenie;
  else
    update redacta.prosby_o_dostep set stan = 'przypisana', rozpatrzono = now() where user_id = v_konto and stan = 'czeka';
  end if;
  perform redacta.dopisz_dziennik('osoba.dodanie', v_organizacja, v_osoba.id, null, redacta.opis_osoby(v_osoba));
  return jsonb_build_object('osoba_id', v_osoba.id, 'stan', v_osoba.stan, 'zaproszenie_id', v_zaproszenie);
exception
  -- Równoczesne dodanie tego samego adresu.
  when unique_violation then
    perform redacta.odmow('RD409', 'osoba_istnieje');
end;
$$;

-- Administrator ISKT ---------------------------------------------------------------------------------

-- Nierozpatrzone prośby (także osób z demo) i potwierdzone konta bez dostępu i bez wyboru, najdłużej czekające
-- pierwsze (W-23 R2). Konta ISKT bez prośby nie czekają na dostęp.
create function redacta.oczekujace() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform redacta.wymagaj_administratora();
  perform redacta.wyczysc_przeterminowane();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'konto', w.konto, 'imie_nazwisko', w.imie_nazwisko, 'email', w.email, 'od', w.od, 'ma_demo', w.ma_demo,
      'prosba', case when w.organizacja is not null then jsonb_build_object(
        'organizacja', w.organizacja, 'rodzaj', w.rodzaj, 'nip', w.nip,
        -- Klient z tym NIP już istnieje: formularz go podpowiada.
        'organizacja_id', (select org.id from redacta.organizacje org where org.nip = w.nip)
      ) end
    ) order by w.od, w.konto), '[]')
    from (
      select u.id as konto, k.imie_nazwisko, u.email, coalesce(p.zlozono, u.email_confirmed_at) as od,
        org.typ is not null as ma_demo, p.organizacja, p.rodzaj, p.nip
      from auth.users u
      join redacta.konta k on k.user_id = u.id
      left join redacta.prosby_o_dostep p on p.user_id = u.id
      left join redacta.osoby o on o.user_id = u.id
      left join redacta.organizacje org on org.id = o.organizacja_id
      where u.email_confirmed_at is not null
        and (org.typ is null or org.typ = 'osoba')
        and (p.stan = 'czeka' or (
          p.id is null and org.typ is null and not exists (select 1 from redacta.role_iskt r where r.user_id = u.id)
        ))
    ) w
  );
end;
$$;

-- Dokładnie jedno: p_jednostka istniejącej organizacji albo p_nowa {"nazwa", "typ", "nip", "jednostka", "stanowiska"}.
-- Wszystko w jednej transakcji, więc odmowa w połowie nie zostawia organizacji bez osoby (W-23/K2).
create function redacta.oczekujacy_przypisz(p_konto uuid, p_jednostka uuid, p_nowa jsonb, p_rola text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_dzis constant date := (now() at time zone 'Europe/Warsaw')::date;
  v_email text;
  v_imie text;
  v_prosba redacta.prosby_o_dostep;
  v_listy text[];
  v_organizacja uuid;
  v_jednostka uuid := p_jednostka;
  v_osoba uuid;
begin
  perform redacta.wymagaj_administratora();
  if (p_jednostka is null) = (p_nowa is null) or (p_nowa is not null and jsonb_typeof(p_nowa) <> 'object') then
    perform redacta.odmow('RD422', 'organizacja');
  end if;
  -- Drugi administrator czeka tu na pierwszego i widzi już jego decyzję.
  v_email := redacta.zablokuj_konto(p_konto);
  select imie_nazwisko into v_imie from redacta.konta where user_id = p_konto;
  if v_email is null or v_imie is null then
    perform redacta.odmow('RD404', 'nie_znaleziono');
  end if;
  select * into v_prosba from redacta.prosby_o_dostep p where p.user_id = p_konto and redacta.prosba_aktualna(p);
  -- Bez prośby na liście jest tylko konto, które niczego nie wybrało, więc też nie demo.
  if redacta.w_organizacji(p_konto, v_email) or v_prosba.stan <> 'czeka'
    or (v_prosba.id is null and exists (select 1 from redacta.osoby where user_id = p_konto))
  then
    perform redacta.odmow('RD409', 'juz_rozpatrzona');
  end if;

  if p_nowa is not null then
    v_listy := redacta.opublikowane_listy();
    if v_listy = '{}' then
      perform redacta.odmow('RD409', 'brak_list');
    end if;
    v_organizacja := redacta.organizacja_zapisz(
      null, null, p_nowa ->> 'nazwa', p_nowa ->> 'nip', p_nowa ->> 'typ', null,
      jsonb_build_array(jsonb_build_object('nazwa', p_nowa ->> 'jednostka', 'stanowiska', p_nowa -> 'stanowiska'))
    );
    perform redacta.licencja_zapisz(v_organizacja, 1, 'pokazowa', v_dzis, v_dzis + 14, null, v_listy);
    select id into v_jednostka from redacta.jednostki where organizacja_id = v_organizacja;
  end if;
  -- Kończy demo i oznacza prośbę. Konto jest potwierdzone, więc token zaproszenia nie jest potrzebny.
  v_osoba := (redacta.osoba_dodaj(v_jednostka, v_imie, v_email, p_rola, null) ->> 'osoba_id')::uuid;
  select organizacja_id into v_organizacja from redacta.osoby where id = v_osoba;
  perform redacta.dopisz_dziennik(
    'oczekujace.przypisanie', v_organizacja, v_osoba, null,
    jsonb_build_object('nowa_organizacja', p_nowa is not null, 'jednostka_id', v_jednostka, 'rola', p_rola)
  );
  return jsonb_build_object(
    'osoba_id', v_osoba, 'organizacja_id', v_organizacja,
    'stan', redacta.stan_licencji(v_organizacja),
    'wazna_do', (select wazna_do from redacta.licencje where organizacja_id = v_organizacja)
  );
end;
$$;

-- Konto i demo zostają (W-23 R5, K8).
create function redacta.oczekujacy_odrzuc(p_konto uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_prosba redacta.prosby_o_dostep;
begin
  perform redacta.wymagaj_administratora();
  if redacta.zablokuj_konto(p_konto) is null then
    perform redacta.odmow('RD404', 'nie_znaleziono');
  end if;
  update redacta.prosby_o_dostep p set stan = 'odrzucona', rozpatrzono = now()
  where p.user_id = p_konto and p.stan = 'czeka' and redacta.prosba_aktualna(p) returning * into v_prosba;
  if not found then
    perform redacta.odmow('RD409', 'juz_rozpatrzona');
  end if;
  perform redacta.dopisz_dziennik(
    'oczekujace.odrzucenie', null, v_prosba.id, jsonb_build_object('stan', 'czeka'), jsonb_build_object('stan', 'odrzucona')
  );
end;
$$;

-- Uprawnienia ------------------------------------------------------------------------------------------

revoke execute on all functions in schema redacta from public;
grant execute on function
  redacta.prosba_zloz(text, text, text),
  redacta.moja_prosba(),
  redacta.oczekujace(),
  redacta.oczekujacy_przypisz(uuid, uuid, jsonb, text),
  redacta.oczekujacy_odrzuc(uuid)
to authenticated;
