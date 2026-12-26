-- Dane przykładowe do pracy lokalnej i testów. Prawdziwa lista i umowy testowe nigdy tu nie trafiają (ADR-004).
-- Bez kont: rejestracja przez serwis na adres z listy osób daje dostęp, a pierwszego administratora
-- zakłada osobne polecenie, które działa tylko bez istniejącego administratora.
-- Dostęp pokazowy liczy się od dnia zasilenia bazy, więc dane się nie starzeją.

insert into redacta.organizacje (id, nazwa, nip, typ, kontakt_nazwa, kontakt_email) values
  ('00000000-0000-4000-8000-000000000001', 'Gmina Przykładowa', '1111111111', 'samorzad',
   'Anna Wzorcowa', 'anna.wzorcowa@gmina.example'),
  ('00000000-0000-4000-8000-000000000002', 'Przykładowe Systemy sp. z o.o.', '2222222222', 'firma', null, null);

insert into redacta.jednostki (id, organizacja_id, nazwa, stanowiska) values
  ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', 'Urząd Gminy', 3),
  ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000001', 'Szkoła Przykładowa', 3),
  ('00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000002', 'Biuro', 3);

insert into redacta.licencje (organizacja_id, rodzaj, wazna_od, wazna_do, umowa_data, pokaz_od, listy) values
  ('00000000-0000-4000-8000-000000000001', 'aktywna', current_date - 30, current_date + 335, current_date - 30, null,
   array['umowa_powierzenia']),
  ('00000000-0000-4000-8000-000000000002', 'pokazowa', current_date, current_date + 14, null, current_date,
   array['umowa_powierzenia']);

insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000011', 'Anna Wzorcowa',
   'anna.wzorcowa@gmina.example', 'iod', 'zaproszona'),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000012', 'Jan Testowy',
   'jan.testowy@gmina.example', 'uzytkownik', 'zaproszona'),
  ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000021', 'Ewa Próbna',
   'ewa.probna@firma.example', 'uzytkownik', 'zaproszona');
