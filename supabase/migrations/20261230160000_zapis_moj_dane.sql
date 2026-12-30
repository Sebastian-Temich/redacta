-- „Powiadom mnie” przejmuje niepotwierdzony zapis tego adresu (W-24, uwaga z review #55). Formularz mógł wypełnić ktoś
-- obcy, więc konto potwierdza tylko swój adres: organizacja, miejsce i prośba o prezentację z formularza znikają.
-- Podpis i uprawnienia funkcji zostają.
create or replace function redacta.zapis_moj_dodaj(p_strona text, p_zgoda_wersja text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_email constant text := redacta.moj_adres();
  v_id uuid;
begin
  if v_email is null or redacta.moj_dostep() ->> 'plan' is distinct from 'demo' then
    perform redacta.odmow('RD403', 'brak_dostepu');
  end if;
  perform redacta.wyczysc_przeterminowane();
  insert into redacta.zapisy_na_start as z (email, miejsce, strona, zgoda_wersja, potwierdzono)
  values (v_email, 'samodzielnie', p_strona, p_zgoda_wersja, now())
  on conflict (email) do update set
    organizacja = null, miejsce = 'samodzielnie', prezentacja = false,
    strona = excluded.strona, zgoda_wersja = excluded.zgoda_wersja, zgoda_kiedy = now(), token_skrot = null,
    potwierdzono = now()
  where z.potwierdzono is null
  returning z.id into v_id;
  if v_id is not null then
    return jsonb_build_object('id', v_id, 'nowy', true);
  end if;
  select id into v_id from redacta.zapisy_na_start where email = v_email;
  return jsonb_build_object('id', v_id, 'nowy', false);
exception
  when check_violation or not_null_violation then
    perform redacta.odmow('RD422', 'niepoprawne_dane');
end;
$$;
