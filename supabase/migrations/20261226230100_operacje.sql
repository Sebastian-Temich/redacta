-- Operacje na klientach, kontach i urządzeniach (W-02, W-03, W-05).
-- Odmowa ma stan SQL „RD” i kod HTTP (RD403, RD404, RD409, RD422, RD429), a w treści kod dla aplikacji.

create function redacta.odmow(p_stan text, p_kod text, p_szczegoly text default null) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = p_stan, message = p_kod, detail = coalesce(p_szczegoly, '');
end;
$$;

create function redacta.wymagaj_sesji() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not redacta.sesja_aktywna() then
    perform redacta.odmow('RD401', 'brak_sesji');
  end if;
  return auth.uid();
end;
$$;

create function redacta.wymagaj_administratora() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform redacta.wymagaj_sesji();
  if not redacta.sesja_aktywna(true) then
    perform redacta.odmow('RD403', 'brak_drugiego_skladnika');
  end if;
  if not redacta.ma_role_iskt('administrator') then
    perform redacta.odmow('RD403', 'brak_roli');
  end if;
end;
$$;

create function redacta.dopisz_dziennik(
  p_zdarzenie text, p_organizacja uuid, p_obiekt uuid, p_przed jsonb, p_po jsonb, p_kto uuid default auth.uid()
) returns void
language sql security definer set search_path = '' as $$
  insert into redacta.dziennik (kto, zdarzenie, organizacja_id, obiekt_id, przed, po)
  select p_kto, p_zdarzenie, p_organizacja, p_obiekt, p_przed, p_po
  where p_przed is distinct from p_po;
$$;

-- Osoba w dzienniku bez nazwiska i adresu: po usunięciu konta wpis nie może jej wskazywać.
create function redacta.opis_osoby(p_osoba redacta.osoby) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('stan', p_osoba.stan, 'rola', p_osoba.rola, 'jednostka_id', p_osoba.jednostka_id);
$$;

-- Wołać po zablokowaniu wiersza jednostki. Zaproszona osoba też zajmuje stanowisko (W-05 R5).
create function redacta.zajete_stanowiska(p_jednostka uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from redacta.osoby where jednostka_id = p_jednostka and stan in ('zaproszona', 'aktywna');
$$;

create function redacta.zajmij_stanowisko(p_jednostka uuid) returns redacta.jednostki
language plpgsql security definer set search_path = '' as $$
declare
  v_jednostka redacta.jednostki;
begin
  select * into v_jednostka from redacta.jednostki where id = p_jednostka for update;
  if not found then
    perform redacta.odmow('RD404', 'nie_znaleziono');
  end if;
  if redacta.zajete_stanowiska(p_jednostka) >= v_jednostka.stanowiska then
    perform redacta.odmow('RD409', 'brak_stanowisk');
  end if;
  return v_jednostka;
end;
$$;

-- Organizacja jest zawsze blokowana przed jednostką, tak jak w organizacja_zapisz. Bez tego klucz obcy
-- zablokowałby ją dopiero przy zapisie osoby albo dziennika i równoczesne zapisy mogłyby się zakleszczyć.
create function redacta.zablokuj_organizacje(p_organizacja uuid) returns void
language sql security definer set search_path = '' as $$
  select from redacta.organizacje where id = p_organizacja for key share;
$$;

-- Warunek na is_sso_user pozwala użyć częściowego indeksu Supabase Auth na adresie; logowania SSO nie ma.
create function redacta.konto_potwierdzone(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from auth.users where email = p_email and not is_sso_user and email_confirmed_at is not null;
$$;

-- Organizacja i jednostki ---------------------------------------------------------------------------

create function redacta.zapisz_jednostke(p_organizacja uuid, p_dane jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := nullif(p_dane ->> 'id', '')::uuid;
  v_nazwa text := btrim(p_dane ->> 'nazwa');
  v_stanowiska integer;
  v_przed redacta.jednostki;
begin
  if v_nazwa is null or char_length(v_nazwa) not between 2 and 200 then
    perform redacta.odmow('RD422', 'jednostka');
  end if;
  if coalesce(p_dane ->> 'stanowiska', '3') !~ '^[0-9]{1,5}$' then
    perform redacta.odmow('RD422', 'stanowiska');
  end if;
  v_stanowiska := coalesce(p_dane ->> 'stanowiska', '3')::integer;
  if v_stanowiska not between 1 and 10000 then
    perform redacta.odmow('RD422', 'stanowiska');
  end if;

  if v_id is null then
    insert into redacta.jednostki (organizacja_id, nazwa, stanowiska)
    values (p_organizacja, v_nazwa, v_stanowiska) returning id into v_id;
  else
    select * into v_przed from redacta.jednostki where id = v_id and organizacja_id = p_organizacja for update;
    if not found then
      perform redacta.odmow('RD404', 'nie_znaleziono');
    end if;
    if redacta.zajete_stanowiska(v_id) > v_stanowiska then
      perform redacta.odmow('RD409', 'osob_wiecej_niz_stanowisk');
    end if;
    update redacta.jednostki set nazwa = v_nazwa, stanowiska = v_stanowiska where id = v_id;
  end if;
  perform redacta.dopisz_dziennik(
    'jednostka.zapis', p_organizacja, v_id,
    case when v_przed.id is not null then
      jsonb_build_object('nazwa', v_przed.nazwa, 'stanowiska', v_przed.stanowiska)
    end,
    jsonb_build_object('nazwa', v_nazwa, 'stanowiska', v_stanowiska)
  );
end;
$$;

-- Nowa organizacja (p_id NULL) powstaje ze szkicem licencji, który nie daje dostępu (W-05 R3).
-- p_jednostki: [{"id", "nazwa", "stanowiska"}]; bez id to nowa jednostka, pominięte zostają bez zmian.
create function redacta.organizacja_zapisz(
  p_id uuid, p_wersja integer, p_nazwa text, p_nip text, p_typ text, p_kontakt jsonb, p_jednostki jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_przed redacta.organizacje;
  v_po redacta.organizacje;
  v_jednostka jsonb;
  v_ograniczenie text;
begin
  perform redacta.wymagaj_administratora();
  if p_nazwa is null or char_length(btrim(p_nazwa)) not between 2 and 200 then
    perform redacta.odmow('RD422', 'nazwa');
  end if;
  if not redacta.nip_poprawny(p_nip) then
    perform redacta.odmow('RD422', 'nip');
  end if;
  if p_typ is null or p_typ not in ('samorzad', 'firma') then
    perform redacta.odmow('RD422', 'typ');
  end if;

  v_po.kontakt_nazwa := nullif(btrim(p_kontakt ->> 'kontakt_nazwa'), '');
  v_po.kontakt_email := nullif(lower(btrim(p_kontakt ->> 'kontakt_email')), '');
  v_po.informatyk_nazwa := nullif(btrim(p_kontakt ->> 'informatyk_nazwa'), '');
  v_po.informatyk_email := nullif(lower(btrim(p_kontakt ->> 'informatyk_email')), '');

  if p_id is null then
    if jsonb_typeof(p_jednostki) is distinct from 'array' or p_jednostki = '[]'::jsonb then
      perform redacta.odmow('RD422', 'jednostka');
    end if;
    insert into redacta.organizacje
      (nazwa, nip, typ, kontakt_nazwa, kontakt_email, informatyk_nazwa, informatyk_email)
    values
      (btrim(p_nazwa), p_nip, p_typ, v_po.kontakt_nazwa, v_po.kontakt_email, v_po.informatyk_nazwa, v_po.informatyk_email)
    returning * into v_po;
    insert into redacta.licencje (organizacja_id) values (v_po.id);
  else
    select * into v_przed from redacta.organizacje where id = p_id for update;
    if not found then
      perform redacta.odmow('RD404', 'nie_znaleziono');
    end if;
    if v_przed.wersja is distinct from p_wersja then
      perform redacta.odmow('RD409', 'konflikt_wersji');
    end if;
    update redacta.organizacje set
      nazwa = btrim(p_nazwa), nip = p_nip, typ = p_typ,
      kontakt_nazwa = v_po.kontakt_nazwa, kontakt_email = v_po.kontakt_email,
      informatyk_nazwa = v_po.informatyk_nazwa, informatyk_email = v_po.informatyk_email,
      wersja = wersja + 1
    where id = p_id returning * into v_po;
  end if;

  perform redacta.dopisz_dziennik(
    'organizacja.zapis', v_po.id, v_po.id,
    case when p_id is not null then to_jsonb(v_przed) - array['id', 'wersja', 'utworzono'] end,
    to_jsonb(v_po) - array['id', 'wersja', 'utworzono']
  );
  if jsonb_typeof(p_jednostki) = 'array' then
    for v_jednostka in select e from jsonb_array_elements(p_jednostki) as t (e) loop
      perform redacta.zapisz_jednostke(v_po.id, v_jednostka);
    end loop;
  end if;
  return v_po.id;
exception
  when unique_violation then
    get stacked diagnostics v_ograniczenie = constraint_name;
    perform redacta.odmow(
      'RD409', case v_ograniczenie when 'organizacje_nip_unikalny' then 'nip_istnieje' else 'jednostka_istnieje' end
    );
  when check_violation then
    -- Pozostałe pola są sprawdzone wyżej.
    perform redacta.odmow('RD422', 'kontakt');
end;
$$;

-- Licencja ------------------------------------------------------------------------------------------

create function redacta.licencja_zapisz(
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
  if not redacta.listy_poprawne(v_listy) or (p_rodzaj <> 'szkic' and v_listy = '{}') then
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

create function redacta.licencja_zablokuj(p_organizacja uuid, p_powod text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform redacta.wymagaj_administratora();
  if p_powod is null or char_length(btrim(p_powod)) not between 3 and 500 then
    perform redacta.odmow('RD422', 'powod');
  end if;
  if not exists (select 1 from redacta.organizacje where id = p_organizacja) then
    perform redacta.odmow('RD404', 'nie_znaleziono');
  end if;
  insert into redacta.blokady (organizacja_id, powod) values (p_organizacja, btrim(p_powod));
  perform redacta.dopisz_dziennik(
    'licencja.blokada', p_organizacja, p_organizacja,
    jsonb_build_object('zablokowana', false), jsonb_build_object('zablokowana', true, 'powod', btrim(p_powod))
  );
exception
  when unique_violation then
    perform redacta.odmow('RD409', 'juz_zablokowana');
end;
$$;

create function redacta.licencja_odblokuj(p_organizacja uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_powod text;
begin
  perform redacta.wymagaj_administratora();
  delete from redacta.blokady where organizacja_id = p_organizacja returning powod into v_powod;
  if not found then
    perform redacta.odmow('RD409', 'nie_zablokowana');
  end if;
  perform redacta.dopisz_dziennik(
    'licencja.odblokowanie', p_organizacja, p_organizacja,
    jsonb_build_object('zablokowana', true, 'powod', v_powod), jsonb_build_object('zablokowana', false)
  );
end;
$$;

-- Osoby -----------------------------------------------------------------------------------------------

-- Zwraca {"osoba_id", "stan", "zaproszenie_id"}. Osoba z potwierdzonym kontem ma dostęp od razu, bez zaproszenia.
create function redacta.osoba_dodaj(
  p_jednostka uuid, p_imie_nazwisko text, p_email text, p_rola text, p_token_skrot text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_imie constant text := btrim(p_imie_nazwisko);
  v_email constant text := lower(btrim(p_email));
  v_organizacja uuid;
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

  select organizacja_id into v_organizacja from redacta.jednostki where id = p_jednostka;
  if not found then
    perform redacta.odmow('RD404', 'nie_znaleziono');
  end if;
  perform redacta.zablokuj_organizacje(v_organizacja);
  perform 1 from redacta.jednostki where id = p_jednostka for update;
  select * into v_osoba from redacta.osoby where email = v_email;
  if found and v_osoba.organizacja_id = v_organizacja then
    perform redacta.odmow('RD409', 'osoba_istnieje');
  elsif found then
    perform redacta.odmow(
      'RD409', 'osoba_w_innej_organizacji', (select nazwa from redacta.organizacje where id = v_osoba.organizacja_id)
    );
  end if;
  perform redacta.zajmij_stanowisko(p_jednostka);

  v_konto := redacta.konto_potwierdzone(v_email);
  insert into redacta.osoby (organizacja_id, jednostka_id, user_id, imie_nazwisko, email, rola, stan)
  values (
    v_organizacja, p_jednostka, v_konto, v_imie, v_email, p_rola,
    case when v_konto is null then 'zaproszona' else 'aktywna' end
  ) returning * into v_osoba;
  if v_konto is null then
    insert into redacta.zaproszenia (osoba_id, token_skrot) values (v_osoba.id, p_token_skrot)
    returning id into v_zaproszenie;
  end if;
  perform redacta.dopisz_dziennik('osoba.dodanie', v_organizacja, v_osoba.id, null, redacta.opis_osoby(v_osoba));
  return jsonb_build_object('osoba_id', v_osoba.id, 'stan', v_osoba.stan, 'zaproszenie_id', v_zaproszenie);
exception
  -- Równoczesne dodanie tego samego adresu.
  when unique_violation then
    perform redacta.odmow('RD409', 'osoba_istnieje');
end;
$$;

create function redacta.osoba_do_zmiany(p_osoba uuid) returns redacta.osoby
language plpgsql security definer set search_path = '' as $$
declare
  v_osoba redacta.osoby;
begin
  perform redacta.wymagaj_administratora();
  select * into v_osoba from redacta.osoby where id = p_osoba and stan <> 'usunieta' for update;
  if not found then
    perform redacta.odmow('RD404', 'nie_znaleziono');
  end if;
  perform redacta.zablokuj_organizacje(v_osoba.organizacja_id);
  return v_osoba;
end;
$$;

create function redacta.osoba_cofnij(p_osoba uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_przed redacta.osoby := redacta.osoba_do_zmiany(p_osoba);
  v_po redacta.osoby;
begin
  if v_przed.stan = 'cofnieta' then
    perform redacta.odmow('RD409', 'juz_cofnieta');
  end if;
  update redacta.osoby set stan = 'cofnieta', cofnieto = now() where id = p_osoba returning * into v_po;
  perform redacta.dopisz_dziennik(
    'osoba.cofniecie', v_po.organizacja_id, p_osoba, redacta.opis_osoby(v_przed), redacta.opis_osoby(v_po)
  );
end;
$$;

-- Dowiązuje też konto potwierdzone w chwili dodawania osoby, gdy żadna strona nie widziała jeszcze drugiej.
create function redacta.osoba_przywroc(p_osoba uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_przed redacta.osoby := redacta.osoba_do_zmiany(p_osoba);
  v_po redacta.osoby;
  v_konto constant uuid := coalesce(v_przed.user_id, redacta.konto_potwierdzone(v_przed.email));
begin
  if v_przed.stan <> 'cofnieta' then
    perform redacta.odmow('RD409', 'nie_cofnieta');
  end if;
  perform redacta.zajmij_stanowisko(v_przed.jednostka_id);
  update redacta.osoby
  set user_id = v_konto, stan = case when v_konto is null then 'zaproszona' else 'aktywna' end, cofnieto = null
  where id = p_osoba returning * into v_po;
  perform redacta.dopisz_dziennik(
    'osoba.przywrocenie', v_po.organizacja_id, p_osoba, redacta.opis_osoby(v_przed), redacta.opis_osoby(v_po)
  );
end;
$$;

-- Zmiana roli i jednostki w tej samej organizacji.
create function redacta.osoba_zmien(p_osoba uuid, p_jednostka uuid, p_rola text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_przed redacta.osoby := redacta.osoba_do_zmiany(p_osoba);
  v_po redacta.osoby;
begin
  if p_rola is null or p_rola not in ('uzytkownik', 'iod') then
    perform redacta.odmow('RD422', 'rola');
  end if;
  if not exists (
    select 1 from redacta.jednostki where id = p_jednostka and organizacja_id = v_przed.organizacja_id
  ) then
    perform redacta.odmow('RD404', 'nie_znaleziono');
  end if;
  if p_jednostka <> v_przed.jednostka_id and v_przed.stan <> 'cofnieta' then
    perform redacta.zajmij_stanowisko(p_jednostka);
  end if;
  update redacta.osoby set jednostka_id = p_jednostka, rola = p_rola where id = p_osoba returning * into v_po;
  perform redacta.dopisz_dziennik(
    'osoba.zmiana', v_po.organizacja_id, p_osoba, redacta.opis_osoby(v_przed), redacta.opis_osoby(v_po)
  );
end;
$$;

-- Nowe zaproszenie unieważnia poprzednie. NULL: osoba ma już potwierdzone konto (jak w osoba_przywroc),
-- więc zamiast zaproszenia dostaje dostęp.
create function redacta.zaproszenie_ponow(p_osoba uuid, p_token_skrot text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_osoba redacta.osoby := redacta.osoba_do_zmiany(p_osoba);
  v_po redacta.osoby;
  v_konto constant uuid := redacta.konto_potwierdzone(v_osoba.email);
  v_id uuid;
begin
  if v_osoba.stan <> 'zaproszona' then
    perform redacta.odmow('RD409', 'nie_zaproszona');
  end if;
  delete from redacta.zaproszenia where osoba_id = p_osoba;
  if v_konto is not null then
    update redacta.osoby set user_id = v_konto, stan = 'aktywna' where id = p_osoba returning * into v_po;
    perform redacta.dopisz_dziennik(
      'osoba.powiazanie', v_po.organizacja_id, p_osoba, redacta.opis_osoby(v_osoba), redacta.opis_osoby(v_po)
    );
    return null;
  end if;
  insert into redacta.zaproszenia (osoba_id, token_skrot) values (p_osoba, p_token_skrot) returning id into v_id;
  perform redacta.dopisz_dziennik(
    'zaproszenie.ponowienie', v_osoba.organizacja_id, p_osoba, null, jsonb_build_object('zaproszenie_id', v_id)
  );
  return v_id;
end;
$$;

create function redacta.zaproszenie_wynik(p_zaproszenie uuid, p_wyslane boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_wysylka constant text := case when p_wyslane then 'wyslane' else 'blad' end;
  v_przed redacta.zaproszenia;
begin
  perform redacta.wymagaj_administratora();
  select * into v_przed from redacta.zaproszenia where id = p_zaproszenie for update;
  if not found then
    perform redacta.odmow('RD404', 'nie_znaleziono');
  end if;
  update redacta.zaproszenia set wysylka = v_wysylka where id = p_zaproszenie;
  perform redacta.dopisz_dziennik(
    'zaproszenie.wynik', (select organizacja_id from redacta.osoby where id = v_przed.osoba_id), v_przed.osoba_id,
    jsonb_build_object('wysylka', v_przed.wysylka), jsonb_build_object('wysylka', v_wysylka)
  );
end;
$$;

-- Role ISKT -------------------------------------------------------------------------------------------

-- Ustawia cały zestaw ról konta; pusta tablica odbiera dostęp do panelu ISKT.
create function redacta.iskt_ustaw_role(p_konto uuid, p_imie_nazwisko text, p_role text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_role constant text[] := coalesce(p_role, '{}');
  v_przed text[];
  v_po text[];
begin
  perform redacta.wymagaj_administratora();
  if exists (
    select 1 from unnest(v_role) as r (rola)
    where r.rola is null or r.rola not in ('administrator', 'ekspert', 'zatwierdzajacy')
  ) then
    perform redacta.odmow('RD422', 'rola');
  end if;
  if p_imie_nazwisko is not null and char_length(btrim(p_imie_nazwisko)) not between 2 and 120 then
    perform redacta.odmow('RD422', 'imie_nazwisko');
  end if;
  if not exists (select 1 from auth.users where id = p_konto) then
    perform redacta.odmow('RD404', 'nie_znaleziono');
  end if;
  -- Dwóch administratorów nie może w tym samym czasie odebrać roli sobie nawzajem.
  lock table redacta.role_iskt in share row exclusive mode;
  if not 'administrator' = any (v_role) and redacta.ostatni_administrator(p_konto) then
    perform redacta.odmow('RD409', 'ostatni_administrator');
  end if;

  if p_imie_nazwisko is not null then
    insert into redacta.konta as k (user_id, imie_nazwisko) values (p_konto, btrim(p_imie_nazwisko))
    on conflict (user_id) do update set imie_nazwisko = excluded.imie_nazwisko
    where k.imie_nazwisko <> excluded.imie_nazwisko;
    -- Bez samego nazwiska: po usunięciu konta dziennik nie może wskazywać osoby.
    if found then
      perform redacta.dopisz_dziennik(
        'iskt.nazwisko', null, p_konto, null, jsonb_build_object('zmieniono', 'imie_nazwisko')
      );
    end if;
  end if;
  select coalesce(array_agg(rola order by rola), '{}') into v_przed from redacta.role_iskt where user_id = p_konto;
  delete from redacta.role_iskt where user_id = p_konto and rola <> all (v_role);
  insert into redacta.role_iskt (user_id, rola) select p_konto, r.rola from unnest(v_role) as r (rola)
  on conflict do nothing;
  select coalesce(array_agg(rola order by rola), '{}') into v_po from redacta.role_iskt where user_id = p_konto;
  perform redacta.dopisz_dziennik(
    'iskt.role', null, p_konto, jsonb_build_object('role', v_przed), jsonb_build_object('role', v_po)
  );
end;
$$;

create function redacta.ostatni_administrator(p_konto uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from redacta.role_iskt where user_id = p_konto and rola = 'administrator')
    and not exists (select 1 from redacta.role_iskt where user_id <> p_konto and rola = 'administrator');
$$;

-- Jednorazowe polecenie programisty (W-05 Z2), tylko rola systemowa.
create function redacta.pierwszy_administrator(p_konto uuid, p_imie_nazwisko text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  lock table redacta.role_iskt in share row exclusive mode;
  if exists (select 1 from redacta.role_iskt where rola = 'administrator') then
    perform redacta.odmow('RD409', 'administrator_istnieje');
  end if;
  insert into redacta.konta (user_id, imie_nazwisko) values (p_konto, btrim(p_imie_nazwisko))
  on conflict (user_id) do update set imie_nazwisko = excluded.imie_nazwisko;
  insert into redacta.role_iskt (user_id, rola) values (p_konto, 'administrator');
  perform redacta.dopisz_dziennik(
    'iskt.pierwszy_administrator', null, p_konto, null, jsonb_build_object('role', array['administrator']), p_konto
  );
end;
$$;

-- Konto użytkownika -------------------------------------------------------------------------------------

-- Po rejestracji w Supabase Auth. Dla adresu, który ma już konto, Auth zwraca zmyślony identyfikator,
-- więc funkcja nic nie robi i odpowiedź API może być taka sama (W-02 R5).
create function redacta.konto_zarejestruj(p_konto uuid, p_imie_nazwisko text, p_wersja_regulaminu text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.users where id = p_konto and email_confirmed_at is null) then
    return;
  end if;
  insert into redacta.konta (user_id, imie_nazwisko) values (p_konto, btrim(p_imie_nazwisko))
  on conflict (user_id) do update set imie_nazwisko = excluded.imie_nazwisko;
  insert into redacta.akceptacje_regulaminu (user_id, wersja) values (p_konto, p_wersja_regulaminu)
  on conflict do nothing;
end;
$$;

-- Supabase Auth ma jeden czas ważności dla kodu i linku (godzina). Kod z rejestracji działa 15 minut (W-02 R2).
create function redacta.kod_konta_swiezy(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users
    where email = lower(btrim(p_email)) and not is_sso_user and confirmation_sent_at > now() - interval '15 minutes'
  );
$$;

create function redacta.zaproszenie_sprawdz(p_token_skrot text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('email', o.email, 'imie_nazwisko', o.imie_nazwisko, 'organizacja', org.nazwa)
  from redacta.zaproszenia z
  join redacta.osoby o on o.id = z.osoba_id
  join redacta.organizacje org on org.id = o.organizacja_id
  where z.token_skrot = p_token_skrot and z.wazne_do > now() and o.stan = 'zaproszona';
$$;

create function redacta.skrot_adresu(p_email text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(lower(btrim(p_email)), 'UTF8')), 'hex');
$$;

create function redacta.konto_usun() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_konto constant uuid := redacta.wymagaj_sesji();
  v_email text;
  v_osoba redacta.osoby;
begin
  lock table redacta.role_iskt in share row exclusive mode;
  if redacta.ostatni_administrator(v_konto) then
    perform redacta.odmow('RD409', 'ostatni_administrator');
  end if;
  select email into v_email from auth.users where id = v_konto;

  select * into v_osoba from redacta.osoby where user_id = v_konto for update;
  if found then
    delete from redacta.zaproszenia where osoba_id = v_osoba.id;
    update redacta.osoby set stan = 'usunieta', imie_nazwisko = null, email = null, user_id = null
    where id = v_osoba.id;
  end if;
  perform redacta.dopisz_dziennik(
    'konto.usuniecie', v_osoba.organizacja_id, v_osoba.id, null, jsonb_build_object('stan', 'usunieta'), null
  );
  delete from redacta.proby_logowania where adres_skrot = redacta.skrot_adresu(v_email);
  -- Dziennik Supabase Auth zapisuje adres przy każdym logowaniu.
  delete from auth.audit_log_entries where payload ->> 'actor_id' = v_konto::text;
  delete from auth.users where id = v_konto;
end;
$$;

-- Limit prób ---------------------------------------------------------------------------------------------

-- Próba liczy się przed sprawdzeniem hasła albo kodu, więc równoległe zapytania nie ominą limitu.
-- Po udanej próbie proba_udana, a po awarii Auth proba_cofnij.
create function redacta.proba_rozpocznij(p_adres_skrot text, p_rodzaj text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from redacta.proby_logowania p using (
    select adres_skrot, rodzaj from redacta.proby_logowania
    where ostatnia < now() - interval '1 day' for update skip locked
  ) stare where p.adres_skrot = stare.adres_skrot and p.rodzaj = stare.rodzaj;

  if exists (
    select 1 from redacta.proby_logowania where adres_skrot = p_adres_skrot and wstrzymane_do > now()
  ) then
    return false;
  end if;
  insert into redacta.proby_logowania as p (adres_skrot, rodzaj, bledne) values (p_adres_skrot, p_rodzaj, 1)
  on conflict (adres_skrot, rodzaj) do update set
    bledne = case when p.wstrzymane_do is null and p.ostatnia > now() - interval '15 minutes' then p.bledne + 1 else 1 end,
    wstrzymane_do = case
      when p.wstrzymane_do is null and p.ostatnia > now() - interval '15 minutes' and p.bledne >= 4
      then now() + interval '15 minutes'
    end,
    ostatnia = now()
  where p.wstrzymane_do is null or p.wstrzymane_do <= now();
  return found;
end;
$$;

create function redacta.proba_udana(p_adres_skrot text, p_rodzaj text) returns void
language sql security definer set search_path = '' as $$
  delete from redacta.proby_logowania where adres_skrot = p_adres_skrot and rodzaj = p_rodzaj;
$$;

create function redacta.proba_cofnij(p_adres_skrot text, p_rodzaj text) returns void
language sql security definer set search_path = '' as $$
  update redacta.proby_logowania set bledne = greatest(bledne - 1, 0), wstrzymane_do = null
  where adres_skrot = p_adres_skrot and rodzaj = p_rodzaj;
$$;

-- Urządzenia (W-03, ADR-002) -------------------------------------------------------------------------------

-- Zapisuje urządzenie konta i mówi, czy jest potwierdzone.
create function redacta.urzadzenie_zapisz(p_znacznik_skrot text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_potwierdzono timestamptz;
begin
  if p_znacznik_skrot is null or p_znacznik_skrot !~ '^[0-9a-f]{64}$' then
    perform redacta.odmow('RD422', 'urzadzenie');
  end if;
  insert into redacta.urzadzenia (user_id, znacznik_skrot) values (redacta.wymagaj_sesji(), p_znacznik_skrot)
  on conflict (user_id, znacznik_skrot) do update set ostatnio = now()
  returning potwierdzono into v_potwierdzono;
  return v_potwierdzono is not null;
end;
$$;

-- Zwraca kod do wysłania w wiadomości; w bazie zostaje jego skrót. Nowy kod unieważnia poprzedni.
create function redacta.urzadzenie_wydaj_kod(p_znacznik_skrot text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_konto constant uuid := redacta.wymagaj_sesji();
  v_kod constant text := lpad(
    ((('x' || encode(extensions.gen_random_bytes(7), 'hex'))::bit(56)::bigint) % 1000000)::text, 6, '0'
  );
begin
  if redacta.urzadzenie_zapisz(p_znacznik_skrot) then
    perform redacta.odmow('RD409', 'urzadzenie_potwierdzone');
  end if;
  if exists (
    select 1 from redacta.proby_logowania
    where adres_skrot = (select redacta.skrot_adresu(email) from auth.users where id = v_konto)
      and wstrzymane_do > now()
  ) then
    perform redacta.odmow('RD429', 'za_duzo_prob');
  end if;
  update redacta.urzadzenia set
    kod_skrot = extensions.crypt(v_kod, extensions.gen_salt('bf', 8)),
    kod_wazny_do = now() + interval '15 minutes'
  where user_id = v_konto and znacznik_skrot = p_znacznik_skrot;
  return v_kod;
end;
$$;

-- Wynik: ok, bledny_kod albo za_duzo_prob. Bez wyjątku, bo błędna próba musi się zapisać.
create function redacta.urzadzenie_potwierdz(p_znacznik_skrot text, p_kod text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_konto constant uuid := redacta.wymagaj_sesji();
  v_adres constant text := (select redacta.skrot_adresu(email) from auth.users where id = v_konto);
  v_urzadzenie redacta.urzadzenia;
begin
  if not redacta.proba_rozpocznij(v_adres, 'kod') then
    return 'za_duzo_prob';
  end if;
  select * into v_urzadzenie from redacta.urzadzenia
  where user_id = v_konto and znacznik_skrot = p_znacznik_skrot for update;
  if v_urzadzenie.kod_skrot is null or p_kod is null or v_urzadzenie.kod_wazny_do <= now()
    or extensions.crypt(p_kod, v_urzadzenie.kod_skrot) <> v_urzadzenie.kod_skrot
  then
    return 'bledny_kod';
  end if;
  update redacta.urzadzenia set potwierdzono = now(), kod_skrot = null, kod_wazny_do = null
  where id = v_urzadzenie.id;
  perform redacta.proba_udana(v_adres, 'kod');
  return 'ok';
end;
$$;

-- Kontrola zapytania --------------------------------------------------------------------------------------

-- Wołana przy każdym zapytaniu z tokenem. „sesja”: ok, brak albo wygasla.
create function redacta.sesja_sprawdz(p_znacznik_skrot text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'sesja', case
      when redacta.sesja_aktywna() then 'ok'
      when exists (
        select 1 from auth.sessions s
        where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid and s.user_id = (select auth.uid())
      ) then 'wygasla'
      else 'brak'
    end,
    'drugi_skladnik', redacta.sesja_aktywna(true),
    'urzadzenie', exists (
      select 1 from redacta.urzadzenia u
      where u.user_id = (select auth.uid()) and u.znacznik_skrot = p_znacznik_skrot and u.potwierdzono is not null
    ),
    'role', coalesce(
      (select jsonb_agg(r.rola order by r.rola) from redacta.role_iskt r where r.user_id = (select auth.uid())), '[]'
    )
  );
$$;

-- Dostęp zalogowanej osoby. Stany „czeka” i „cofniety” dotyczą osoby, pozostałe licencji (W-03, W-04).
create function redacta.moj_dostep() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_konto constant uuid := redacta.wymagaj_sesji();
  v_wynik jsonb;
begin
  select case
    when o.stan = 'cofnieta' then jsonb_build_object('stan', 'cofniety')
    when s.stan = 'zablokowana' then jsonb_build_object('stan', 'zablokowana')
    when s.stan = 'szkic' then null
    else jsonb_build_object(
      'stan', s.stan,
      'plan', case l.rodzaj when 'pokazowa' then 'pokazowy' else 'organizacja' end,
      'listy', l.listy,
      'wazna_do', l.wazna_do,
      'pelny_dostep_do', case l.rodzaj when 'pokazowa' then l.wazna_do else l.wazna_do + 14 end,
      'organizacja', org.nazwa,
      'jednostka', j.nazwa
    )
  end into v_wynik
  from redacta.osoby o
  join redacta.organizacje org on org.id = o.organizacja_id
  join redacta.jednostki j on j.id = o.jednostka_id
  join redacta.licencje l on l.organizacja_id = o.organizacja_id
  left join redacta.blokady b on b.organizacja_id = o.organizacja_id
  cross join lateral (
    select redacta.licz_stan(l.rodzaj, l.wazna_od, l.wazna_do, b.organizacja_id is not null) as stan
  ) s
  where o.user_id = v_konto;

  return jsonb_build_object(
    'plan', null, 'listy', '[]'::jsonb, 'wazna_do', null, 'pelny_dostep_do', null, 'organizacja', null, 'jednostka', null
  ) || coalesce(v_wynik, jsonb_build_object('stan', 'czeka'));
end;
$$;

-- Uprawnienia ------------------------------------------------------------------------------------------------

revoke execute on all functions in schema redacta from public;

grant execute on function
  redacta.organizacja_zapisz(uuid, integer, text, text, text, jsonb, jsonb),
  redacta.licencja_zapisz(uuid, integer, text, date, date, date, text[]),
  redacta.licencja_zablokuj(uuid, text),
  redacta.licencja_odblokuj(uuid),
  redacta.osoba_dodaj(uuid, text, text, text, text),
  redacta.osoba_cofnij(uuid),
  redacta.osoba_przywroc(uuid),
  redacta.osoba_zmien(uuid, uuid, text),
  redacta.zaproszenie_ponow(uuid, text),
  redacta.zaproszenie_wynik(uuid, boolean),
  redacta.iskt_ustaw_role(uuid, text, text[]),
  redacta.konto_usun(),
  redacta.urzadzenie_zapisz(text),
  redacta.urzadzenie_wydaj_kod(text),
  redacta.urzadzenie_potwierdz(text, text),
  redacta.sesja_sprawdz(text),
  redacta.moj_dostep()
to authenticated;

-- Operacje przed zalogowaniem. Rola systemowa nie ma dostępu do tabel, tylko do tych funkcji.
grant execute on function
  redacta.pierwszy_administrator(uuid, text),
  redacta.konto_zarejestruj(uuid, text, text),
  redacta.kod_konta_swiezy(text),
  redacta.zaproszenie_sprawdz(text),
  redacta.proba_rozpocznij(text, text),
  redacta.proba_udana(text, text),
  redacta.proba_cofnij(text, text)
to service_role;
