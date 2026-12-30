-- „Powiadom mnie” w trzech krótkich transakcjach zamiast jednej z wysyłką poczty w środku (W-24, review #59):
-- przygotowanie, wysyłka w API bez otwartej transakcji, potwierdzenie albo wycofanie.
-- redacta.zapis_moj_dodaj zostaje dla poprzedniej wersji API; usunie go kolejne wydanie.

-- Rezerwuje identyfikator, bo link „Wypisz się” musi go mieć przed wysyłką. Nowy wiersz jest niepotwierdzony, więc nie
-- liczy się jako zapis, a przerwana próba znika po 7 dniach. Istniejącego wiersza nie zmienia.
create function redacta.zapis_moj_przygotuj(p_strona text, p_zgoda_wersja text, p_token_skrot text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_email constant text := redacta.moj_adres();
  v_id uuid;
  v_potwierdzono timestamptz;
begin
  if v_email is null or redacta.moj_dostep() ->> 'plan' is distinct from 'demo' then
    perform redacta.odmow('RD403', 'brak_dostepu');
  end if;
  perform redacta.wyczysc_przeterminowane();
  insert into redacta.zapisy_na_start (email, miejsce, strona, zgoda_wersja, token_skrot)
  values (v_email, 'samodzielnie', p_strona, p_zgoda_wersja, p_token_skrot)
  on conflict (email) do nothing
  returning id into v_id;
  if v_id is null then
    select id, potwierdzono into v_id, v_potwierdzono from redacta.zapisy_na_start where email = v_email;
  end if;
  -- Wiersz mógł zniknąć między tymi zapytaniami; potwierdzenie założy go z tym identyfikatorem.
  return jsonb_build_object('id', coalesce(v_id, gen_random_uuid()), 'nowy', v_potwierdzono is null);
exception
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
end;
$$;

-- Po udanej wysyłce. Niepotwierdzony formularz mógł wypełnić ktoś obcy, więc jego dane znikają, jak w zapis_moj_dodaj.
-- Wiersz usunięty w trakcie wysyłki wraca z tym samym identyfikatorem, żeby link z wiadomości działał.
create function redacta.zapis_moj_potwierdz(p_id uuid, p_strona text, p_zgoda_wersja text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_email constant text := redacta.moj_adres();
begin
  if v_email is null or redacta.moj_dostep() ->> 'plan' is distinct from 'demo' then
    perform redacta.odmow('RD403', 'brak_dostepu');
  end if;
  insert into redacta.zapisy_na_start as z (id, email, miejsce, strona, zgoda_wersja, potwierdzono)
  values (p_id, v_email, 'samodzielnie', p_strona, p_zgoda_wersja, now())
  on conflict (email) do update set
    organizacja = null, miejsce = 'samodzielnie', prezentacja = false,
    strona = excluded.strona, zgoda_wersja = excluded.zgoda_wersja, zgoda_kiedy = now(), token_skrot = null,
    potwierdzono = now()
  where z.potwierdzono is null;
exception
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
end;
$$;

-- Po nieudanej wysyłce. Skrót ma tylko wiersz z tej próby, więc wcześniejszy zapis zostaje bez zmian.
create function redacta.zapis_moj_wycofaj(p_token_skrot text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_email constant text := redacta.moj_adres();
begin
  delete from redacta.zapisy_na_start where email = v_email and token_skrot = p_token_skrot and potwierdzono is null;
end;
$$;

revoke execute on function
  redacta.zapis_moj_przygotuj(text, text, text),
  redacta.zapis_moj_potwierdz(uuid, text, text),
  redacta.zapis_moj_wycofaj(text)
from public;
grant execute on function
  redacta.zapis_moj_przygotuj(text, text, text),
  redacta.zapis_moj_potwierdz(uuid, text, text),
  redacta.zapis_moj_wycofaj(text)
to authenticated;
