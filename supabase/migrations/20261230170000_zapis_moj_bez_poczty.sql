-- „Powiadom mnie” w krótkich transakcjach zamiast jednej z wysyłką poczty w środku (W-24, review #59):
-- przygotowanie, wysyłka w API bez otwartej transakcji, potwierdzenie albo wycofanie. Wypisanie w trakcie wysyłki
-- zawsze wygrywa: wiersz zakłada tylko przygotowanie.
-- redacta.zapis_moj_dodaj zostaje dla poprzedniej wersji API; usunie go kolejne wydanie.

-- Skróty prób „Powiadom mnie”, których wiadomość jest w drodze.
alter table redacta.zapisy_na_start add column wysylki text[] not null default '{}';

-- Rezerwuje identyfikator, bo link „Wypisz się” musi go mieć przed wysyłką. Nowy wiersz jest niepotwierdzony, więc nie
-- liczy się jako zapis, a przerwana próba znika po 7 dniach. Równoczesna próba dopisuje się do tego samego wiersza,
-- a zapis z formularza na stronie zostaje bez zmian.
create function redacta.zapis_moj_przygotuj(p_strona text, p_zgoda_wersja text, p_proba text) returns jsonb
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
  insert into redacta.zapisy_na_start as z (email, miejsce, strona, zgoda_wersja, token_skrot, wysylki)
  values (v_email, 'samodzielnie', p_strona, p_zgoda_wersja, p_proba, array[p_proba])
  on conflict (email) do update set wysylki = array_append(z.wysylki, p_proba)
  where z.potwierdzono is null and z.strona in ('konto', 'word')
  returning z.id into v_id;
  if v_id is null then
    -- Konflikt zablokował wiersz do końca transakcji, więc nie zniknie przed tym odczytem.
    select id, potwierdzono into v_id, v_potwierdzono from redacta.zapisy_na_start where email = v_email;
  end if;
  return jsonb_build_object('id', v_id, 'nowy', v_potwierdzono is null);
exception
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
end;
$$;

-- Po udanej wysyłce. Niepotwierdzony formularz mógł wypełnić ktoś obcy, więc jego dane znikają, jak w zapis_moj_dodaj.
-- Brak wiersza znaczy, że osoba się wypisała. Wynik: czy adres jest teraz na liście.
-- Rola systemowa, bo konto mogło zniknąć w trakcie wysyłki, a jego usunięcie nie usuwa zapisu.
create function redacta.zapis_moj_potwierdz(p_id uuid, p_email text, p_strona text, p_zgoda_wersja text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update redacta.zapisy_na_start set
    organizacja = null, miejsce = 'samodzielnie', prezentacja = false,
    strona = p_strona, zgoda_wersja = p_zgoda_wersja, zgoda_kiedy = now(), token_skrot = null,
    potwierdzono = now(), wysylki = '{}'
  where id = p_id and potwierdzono is null;
  return exists (select 1 from redacta.zapisy_na_start where email = lower(p_email) and potwierdzono is not null);
end;
$$;

-- Po nieudanej wysyłce. Wiersz znika, gdy założyło go „Powiadom mnie” i nie czeka na niego inna wiadomość.
-- Zapis potwierdzony i zapis z formularza na stronie zostają.
create function redacta.zapis_moj_wycofaj(p_id uuid, p_proba text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update redacta.zapisy_na_start set wysylki = array_remove(wysylki, p_proba)
  where id = p_id and potwierdzono is null and p_proba = any (wysylki);
  if found then
    delete from redacta.zapisy_na_start where id = p_id and wysylki = '{}' and strona in ('konto', 'word');
  end if;
end;
$$;

revoke execute on function
  redacta.zapis_moj_przygotuj(text, text, text),
  redacta.zapis_moj_potwierdz(uuid, text, text, text),
  redacta.zapis_moj_wycofaj(uuid, text)
from public;
grant execute on function redacta.zapis_moj_przygotuj(text, text, text) to authenticated;
grant execute on function
  redacta.zapis_moj_potwierdz(uuid, text, text, text),
  redacta.zapis_moj_wycofaj(uuid, text)
to service_role;
