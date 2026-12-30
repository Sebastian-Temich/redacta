# ADR-009: Dane rejestracji i zapisów na start

Status: proponowana
Data: 2026-12-30

## Kontekst

Prośby o dostęp (W-23) i zapisy na start (W-24) to dane osobowe zbierane od osób spoza listy klientów. Formularz zapisu jest publiczny.

## Decyzja

- Zapisy są w osobnej tabeli, niepowiązanej z kontami. Zakres: e-mail, opcjonalna organizacja, miejsce użycia, prośba o prezentację, strona źródłowa, wersja i czas zgody.
- Zgoda działa po potwierdzeniu linkiem i kliknięciu przycisku. Token potwierdzenia ma 32 losowe bajty, a w bazie jest tylko jego skrót. Token wypisania to HMAC identyfikatora zapisu z kluczem serwera: nie jest zapisany, działa w każdej wiadomości i traci ważność po usunięciu zapisu.
- Zapis z konta demo używa adresu z sesji, więc nie wymaga potwierdzenia, ale dostaje wiadomość z linkiem wypisania. Wypisanie z konta autoryzuje sesja, a z wiadomości token, także po usunięciu konta.
- Wycofanie zgody usuwa wiersz. Zapis niepotwierdzony żyje 7 dni, potwierdzony 12 miesięcy, prośba o dostęp 90 dni, ślad wykorzystanego demo (HMAC z ADR-008) 12 miesięcy.
- Zmienia ADR-003: konto bez dostępu żyje 30 dni od rejestracji, a gdy czeka prośba, 30 dni od jej rozpatrzenia albo wygaśnięcia. Takie konta nadal usuwa ręcznie ISKT; czyszczenie prośby nie usuwa konta.
- Czyszczenie zapisów, próśb i śladów demo to jedna funkcja bazy uruchamiana raz na dobę przez `pg_cron`; gdy lokalny stack go nie ma, przy odczycie list w panelu ISKT i przy nowym zapisie. Odczyty i tak pomijają przeterminowane wiersze.
- Tabele mają RLS bez dostępu dla `anon` i `authenticated`; działają na nich tylko funkcje sprawdzające rolę administratora i drugi składnik albo token.
- Odpowiedź na zapis nie zależy od tego, czy adres już jest. Limit prób używa skrótów, jak przy logowaniu.
- Dziennik i logi mają kod zdarzenia i liczby, bez adresów, organizacji i tokenów. Plik CSV powstaje w odpowiedzi i nie jest zapisywany na serwerze.

Minimalne dowody: test retencji każdego z czterech okresów z przesuniętym czasem, wypisania, identycznych odpowiedzi, odmowy dla każdej innej roli i braku danych w logach.

## Rozważane opcje

1. Własna tabela (wybrana): dane zostają lokalnie, pełna kontrola usuwania.
2. Zewnętrzna usługa formularzy lub newslettera: nowy podmiot przetwarzający i koszt.
3. Sama wiadomość e-mail do ISKT: brak listy, zgody i retencji.

## Konsekwencje

Przed uruchomieniem w internecie prawnik potwierdza treść zgody, okresy i informację o danych. Wysyłka do całej listy wymaga osobnego zlecenia.
