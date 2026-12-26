# ADR-004: Wersje list, testy i treść poza publicznym repo

Status: proponowana
Data: 2026-12-26

## Kontekst

Klient ma dostawać tylko przetestowane wersje list. Kryteria i wzory zapisów są wartością ISKT, a repo jest publiczne (W-06, W-14).

## Decyzja

- Wersja listy ma stan szkic, opublikowana albo wycofana, treść w JSON zgodną ze schematem z `packages/kontrakt`, numer rewizji i skrót treści.
- Wyzwalacz w bazie blokuje zmianę i usunięcie opublikowanej wersji. Wycofanie zmienia tylko stan i jest w dzienniku.
- Testy uruchamia serwer tym samym silnikiem co panel, po jednym dokumencie na zapytanie. Wynik wiąże się ze skrótem treści szkicu, więc każda zmiana go unieważnia.
- Publikację wykonuje funkcja SQL. Sprawdza rolę, aktualność testów, wszystkie punkty krytyczne, 90% pozostałych oraz uzasadnienie przy własnym szkicu. Zatwierdzanie własnych szkiców wyłącza jedno ustawienie.
- Dwie osoby edytujące szkic rozróżnia numer rewizji; starsza dostaje 409.
- Panel dostaje osobny kształt danych: pytanie, podstawa, waga, zalecenie i frazy. Warunek spełnienia nie wychodzi z serwera do panelu Worda, a wzór wychodzi pojedynczo.
- W repo są tylko fikcyjna lista przykładowa i krótkie fikcyjne umowy. Prawdziwa treść jest w bazie i w eksporcie poza repo (ADR-001).

## Rozważane opcje

- Listy w plikach repo: odrzucone, bo repo jest publiczne, a zmiana wymagałaby programisty.
- Testy w przeglądarce eksperta: wynik można by podrobić.

## Konsekwencje

- Frazy szukania trafiają na komputer użytkownika i można je odczytać. Kryteria i wzory są chronione.
- Test na prawdziwej liście odbywa się w panelu ISKT, a nie w CI.

Minimalne dowody w zadaniach:

- odmowa publikacji przez API i bezpośrednio w SQL bez aktualnych testów;
- odmowa zmiany opublikowanej wersji rolą aplikacji;
- test, że paczka reguł nie ma warunków spełnienia ani wzorów;
- `gitleaks` oraz kontrola, że repo ma tylko dane oznaczone jako przykładowe.
