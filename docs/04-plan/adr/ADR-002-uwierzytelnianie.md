# ADR-002: Logowanie, nowe urządzenie i drugi składnik

Status: proponowana
Data: 2026-12-26

## Kontekst

Użytkownik ma własne konto bez Microsoftu. Nowy komputer wymaga kodu, logowanie wygasa po 30 dniach, a cofnięcie dostępu i zmiana hasła działają od następnego zapytania. Panel ISKT wymaga drugiego składnika (W-02, W-03, W-05).

## Decyzja

- Hasła, kody i sesje obsługuje Supabase Auth. Hasło ma co najmniej 12 znaków, kod 6 cyfr i 15 minut ważności.
- Aplikacje rozmawiają tylko z `/api/`, także przy logowaniu. Lokalny serwer nie udostępnia adresu Supabase Auth.
- API przy każdym zapytaniu sprawdza podpis tokenu, istnienie sesji w bazie, jej wiek do 30 dni i stan osoby. Dzięki temu wylogowanie i zmiana hasła działają mimo ważnego tokenu.
- Panel Worda ma losowy znacznik urządzenia. Baza trzyma jego skrót SHA-256. Bez potwierdzonego urządzenia API odpowiada `403 kod_wymagany`.
- Pięć błędnych haseł lub kodów wstrzymuje próby na 15 minut. Licznik jest w bazie, dla skrótu adresu.
- Konto ISKT wymaga TOTP i sesji `aal2`, sprawdzanej w API i w bazie.
- Pierwsze konto administratora zakłada jednorazowe polecenie, które odmawia, gdy administrator już istnieje.

## Rozważane opcje

- Własna obsługa haseł: odrzucona, bo zwiększa ryzyko bez korzyści.
- Bezpośrednie połączenie panelu z Supabase Auth: prostsze, ale pozwala ominąć limit prób i kontrolę urządzenia.

## Konsekwencje

- Odstępstwo: `otp_expiry` w `supabase/config.toml` to godzina, a nie 15 minut. Supabase Auth ma jedno pole dla kodu i linku, a link do zmiany hasła działa godzinę (W-02). 15 minut ważności kodu z rejestracji sprawdza API (`redacta.kod_konta_swiezy`), a kodu urządzenia baza.
- Każde zapytanie czyta sesję z bazy. Przy tej skali koszt jest pomijalny.
- W chmurze adres Supabase Auth będzie publiczny, więc limit prób trzeba wtedy rozwiązać ponownie.

Minimalne dowody w zadaniach:

- testy pozytywne i negatywne: bez sesji, bez urządzenia, sesja po 30 dniach, wylogowanie, zmiana hasła, brak drugiego składnika;
- ta sama odpowiedź rejestracji dla nowego i istniejącego adresu;
- brak adresu, hasła i kodu w logach.
