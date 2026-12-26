# ADR-003: Role, oddzielenie klientów, licencje i dane osobowe

Status: proponowana
Data: 2026-12-26

## Kontekst

W jednej bazie są dane wielu organizacji. O dostępie decyduje serwer, a dostęp pokazowy ma działać bez deklarowania umowy, której nie podpisano (W-04, W-05, W-14).

## Decyzja

- Tabele leżą w schemacie nieudostępnianym przez REST. Każda ma włączone RLS i domyślną odmowę; rola `anon` nie ma uprawnień.
- API wykonuje zapytania w transakcji z rolą i tożsamością użytkownika, więc RLS obowiązuje także przy błędzie w API. Klucz `service_role` służy tylko do operacji Supabase Auth.
- Operacje administracyjne to funkcje SQL, które same sprawdzają rolę i drugi składnik oraz w tej samej transakcji piszą do dziennika.
- Role ISKT: administrator, ekspert, zatwierdzający; można je łączyć. Użytkownik organizacji nie ma dostępu do panelu ISKT.
- Stan licencji wylicza jedna funkcja SQL z dat w strefie Europe/Warsaw: Próbna, Aktywna, Zaległa płatność przez 14 dni, Wygasła, Zablokowana.
- „Próbna” to dostęp pokazowy do 30 dni bez okresu 14 dni. Ograniczenie bazy nie pozwala ustawić „Aktywna” bez daty podpisania umowy powierzenia.
- Po wygaśnięciu API wydaje same reguły lokalne. Wzory i historia dostają 403, a cofnięty lub zablokowany dostęp dostaje 403 na wszystko.
- Limit stanowisk pilnuje transakcja z blokadą wiersza jednostki.
- Baza nie zawiera treści, cytatów ani nazw dokumentów. Usunięcie konta kasuje dane osoby i zostawia statystyki bez powiązania z nią.
- Retencja: osoba po cofnięciu i dziennik 12 miesięcy, konto bez dostępu 30 dni, sprawdzenia do końca umowy i 30 dni. W tej wersji usuwa je ręcznie ISKT.

## Rozważane opcje

- Kontrola dostępu tylko w API: jeden błąd odsłoniłby dane innego klienta.
- Osobna baza dla klienta: zbędna przy tej skali.

## Konsekwencje

- Każda nowa tabela potrzebuje polityk i testów pgTAP.
- Limit sprawdzeń i ocena AI dojdą jako nowe tabele, bez zmiany istniejących.

Minimalne dowody w zadaniach:

- pgTAP dla każdej tabeli: własne dane widać, cudzych nie, `anon` nie widzi nic;
- testy granic: ostatni dzień, dzień 14 i 15 po terminie, północ i zmiana czasu, dzień 30 i 31 dostępu pokazowego;
- dwa równoczesne zapisy na ostatnie stanowisko: udaje się jeden;
- usunięcie konta i skan logów na dane osobowe.
