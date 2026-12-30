# Plan: nowy wygląd, typy klientów, demo i zapisy na start

Źródło: `docs/00-intake/specyfikacja.md` w rewizji `c01a862`. Wymagania przywołujemy numerami `W-NN`. Architektura poprzedniego cyklu obowiązuje: [`docs/cykle/M1/04-plan/plan.md`](../cykle/M1/04-plan/plan.md). Niżej tylko zmiany.

## Architektura

Wspólny pakiet wyglądu zasila trzy aplikacje. Baza dostaje nowy typ klienta, licencję demo, prośby o dostęp i zapisy na start. Sprawdzanie dokumentów nadal działa na komputerze użytkownika, a limit demo liczy serwer.

### Moduły i punkty wejścia

Ścieżki designu są względem `docs/00-intake/zrodla/wyglad-v10/`.

| Moduł / funkcja | Punkt wejścia (strona, trasa, komenda, endpoint) | Design (pliki) | Wymagania |
|---|---|---|---|
| Wygląd wspólny | `packages/wyglad`, używany przez trzy aplikacje | ADR-007 | W-25 |
| Strona główna | `/` | `www-Main.png`, `www-Telefon*.png` | W-16 |
| Poradniki | menu i stopka: `/sprawdzenie-dokumentu-rodo-ai-act`, `/anonimizacja-dokumentow-bip`, `/umowa-powierzenia-rodo`, `/klauzula-informacyjna-rodo`, `/polityka-korzystania-z-ai` | `www-Dokument.png`, `www-Anonimizacja.png`, `www-Umowa.png`, `www-Klauzula.png`, `www-Polityka.png` | W-16 |
| Konto | „Zaloguj się” w menu; dotychczasowe trasy i `/instalacja` | `konto-*.png` | W-17 |
| Wybór dostępu i demo | po kodzie i z `/konto`: `/dostep`, `/dostep/demo`, `/dostep/organizacja` | `konto-KontoWybor.png`, `konto-KontoTrybDemo.png`, `konto-KontoWDemo.png` | W-22 |
| Panel w Wordzie | karta „Redacta”, `/panel/` | `word-*.png` | W-20, W-22 |
| Panel ISKT | `/iskt/`, menu u góry | `iskt-*.png` | W-21 |
| Oczekujące | menu ISKT → `/oczekujace` | brak: układ tabeli klientów | W-23 |
| Zapis na start | formularz `#zapis` na stronach publicznych, `/zapis/potwierdz`, `/zapis/wypisz` | formularz na `www-Main.png` | W-24 |
| Zapisy w panelu | menu ISKT → `/zapisy` | brak: układ tabeli klientów | W-24 |

### Model danych

Migracje są zgodne wstecz (expand/contract): poprzednia wersja aplikacji działa na nowym schemacie. Lokalnej bazy nie resetujemy.

- **Organizacje:** typ `osoba`; NIP opcjonalny tylko dla niego.
- **Licencje:** rodzaj `demo` z limitem sprawdzeń, bez daty końca.
- **Użycia demo:** licencja, identyfikator sprawdzenia, czas.
- **Prośby o dostęp:** konto, organizacja, rodzaj, NIP, stan, czas.
- **Zapisy na start:** osobna tabela bez powiązania z kontem.
- **Zgody demo:** wersja i czas, jak akceptacje regulaminu.
- **Ślad wykorzystanego demo:** HMAC adresu na 12 miesięcy.

### Integracje

Bez nowych. Wiadomości trafiają do lokalnej skrzynki.

### Bezpieczeństwo

- Kto i jak dostaje demo, limit i oddzielenie klientów: ADR-008.
- Dane osobowe, retencja, zgoda i tokeny: ADR-009.
- Nowe tabele mają RLS, a funkcje administracyjne wymagają roli i drugiego składnika.
- `.env.example` dostaje nazwę klucza HMAC i publicznych danych ISKT, bez wartości.

### Środowiska i droga na produkcję

| Środowisko | Opis w tym projekcie |
|---|---|
| LOCAL | iMac, bez zmian. Nowe migracje stosuje właściciel przez `shctl db migrate`, bez resetu |
| PREVIEW | Brak |
| STAGING | Brak; job `qa-staging` pomija testy |
| PROD | Brak; osobne zlecenie |

Odstępstwa tego projektu od drogi na produkcję z `proces-v1.md`: jak w poprzednim cyklu, odbiór na wersji lokalnej. Workerzy nie uruchamiają lokalnej bazy; migracje i pgTAP sprawdza job CI `baza`. T21 dodaje do niego drugi krok, test przejścia ze starej wersji: baza na migracjach do `20261227093000`, przykładowe konta, organizacje, licencje, listy i sprawdzenia, potem nowe migracje przez `supabase migration up` i porównanie danych.

### Decyzje

- [ADR-007](adr/ADR-007-wspolny-wyglad.md): wspólny wygląd i czcionki
- [ADR-008](adr/ADR-008-typy-klientow-demo.md): typy klientów i licencja demo
- [ADR-009](adr/ADR-009-dane-rejestracji-zapisow.md): dane rejestracji i zapisów na start
- [ADR-010](adr/ADR-010-warunki-publikacji.md): warunki publikacji strony

## Kamienie milowe

| Nr | Kamień milowy | Rezultat | Wymagania | Warunek startu |
|---|---|---|---|---|
| 5 | Nowy wygląd | Od strony głównej, przez konto i Worda, do panelu ISKT wszystko wygląda jak jeden produkt | W-16, W-17, W-20, W-21, W-25 | Zadania zapisane |
| 6 | Typy klientów i demo | Osoba sama włącza demo, a organizacja dostaje dostęp z listy „Oczekujące” | W-22, W-23 | QA kamienia 5 |
| 7 | Zapisy na start i wydanie | Gość zapisuje się na start, ISKT widzi listę, dokumentacja jest gotowa | W-24 | QA kamienia 6 |

Kamień 5 zaczyna się od pakietu wyglądu; szkielet projektu istnieje. Poza zakresem kamieni: 5 bez nowych funkcji; 6 bez zapisów na start; 7 bez wysyłki do całej listy.

Do T25 nie ma miejsc zależnych od zapisów: w kamieniu 5 strona nie pokazuje sekcji `#zapis`, przycisków i pozycji menu „Zapisz się”, a w kamieniu 6 konto i ekran końca demo nie pokazują „Powiadom mnie”. T25 dodaje je wszystkie.

### Kolejność prac

| Nr | Co powstaje | Kamień |
|---|---|---|
| T15 | Wspólny wygląd: kolory, czcionki, ramy trzech aplikacji | 5 |
| T16 | Strona główna z menu i stopką | 5 |
| T17 | Pięć poradników | 5 |
| T18 | Konto w nowym wyglądzie i instrukcja instalacji | 5 |
| T19 | Panel w Wordzie w nowym wyglądzie | 5 |
| T20 | Panel ISKT w nowym wyglądzie | 5 |
| T21 | Baza: typy klientów, demo, prośby, zapisy | 6 |
| T22 | Wybór dostępu i demo w serwisie | 6 |
| T23 | „Oczekujące” i typy klientów w panelu ISKT | 6 |
| T24 | Limit demo w Wordzie | 6 |
| T25 | Zapis na start: strona, konto, Word i panel ISKT | 7 |
| T26 | Dokumentacja wydania i scenariusz pokazu | 7 |

## Zadania właściciela

| Zadanie | Przed | Uwagi |
|---|---|---|
| Przegląd specyfikacji, planu i listy „Do potwierdzenia” | odbiorem | Prace idą według propozycji |
| Pełna kopia lokalnej bazy | `shctl db migrate` | Właściciel w Terminalu: `pg_dump` w formacie `-Fc` z kontenera `supabase_db_redacta`, razem z kontami, do `/Users/Shared/sh/stan/redacta-dane/kopie/`, plik tylko dla właściciela; potem `pg_restore --list`. Gotowy blok komend i sposób przywrócenia daje T21, orkiestrator podaje go właścicielowi |
| `shctl db migrate` na lokalnej bazie | ręcznym sprawdzeniem kamienia 6 | Po scaleniu T21 i udanej kopii, bez resetu |
| Próby 8 i 10–12 w Word online | odbiorem | Po kamieniu 5, w nowym wyglądzie |
| Akceptacja treści listy i 22 umów, potem import | odbiorem | Treść jest poza repo |
| Przejście pokazu | odbiorem | Scenariusz z T26 |
| Dane kontaktowe ISKT, regulamin, sprawdzenie treści poradników | publikacją strony | Nie blokuje budowy |
| Konta prod i staging, DNS, `STAGING_DB_URL`, zmienne prod w Vercel | zleceniem z chmurą | Teraz nie dotyczą |

## Ryzyka

| Ryzyko | Skutek | Działanie (ADR, spike, dowody) | Właściciel |
|---|---|---|---|
| Migracja psuje lokalną bazę właściciela | Utrata kont i list | Tylko poszerzanie schematu, krok CI z danymi poprzedniej wersji (T21), pełna kopia przed `migrate` (zadania właściciela), ADR-008 | worker T21 i orkiestrator |
| Obejście limitu demo | Darmowe użycie | Licznik na serwerze, ADR-008 | worker i reviewer |
| Ktoś bez roli widzi prośby lub zapisy | Naruszenie danych | RLS i testy odmowy, ADR-009 | worker i reviewer |
| Nowy wygląd psuje działające funkcje | Regresja | Dotychczasowe testy zachowania zostają | worker i QA |
| Word online inaczej pokazuje style | Nieczytelny panel | Testy 320 i 380 px, próba właściciela | właściciel |
| Strona obiecuje funkcje, których nie ma | Wprowadzenie w błąd | Tylko lokalnie, `noindex`, lista warunków publikacji, ADR-010 | właściciel |
| Niezatwierdzone punkty trafią do repo | Ujawnienie treści | Wybrane plansze, reszta poza repo | orkiestrator |

## Scenariusze odbioru

Na dokumentach fikcyjnych. Kroki w prawdziwym Wordzie wykonuje człowiek.

| Nr | Scenariusz | Kroki | Oczekiwany wynik | Wymagania | Kamień |
|---|---|---|---|---|---|
| O-11 | Strona na komputerze i telefonie | Przejdź ze strony głównej do pięciu poradników i logowania, także przy 390 px | Nowy wygląd, brak martwych odnośników, nic nie wychodzi poza ekran | W-16, W-25 | 5 |
| O-12 | Jeden wygląd od konta do raportu | Załóż konto, zaloguj się w Wordzie, sprawdź umowę, utwórz raport | Te same kolory i pismo, funkcje działają jak dotąd | W-17, W-20 | 5 |
| O-13 | Szukanie klienta | W panelu ISKT wpisz nazwę i wybierz stan | Tylko pasujący klienci | W-21 | 5 |
| O-14 | Demo osoby | Załóż konto, wybierz „Dla siebie”, sprawdź dokument 6 razy | Pięć razy działa, szósty raz ekran końca demo; ostatni raport da się zapisać | W-22 | 6 |
| O-15 | Osoba z organizacji | Załóż konto, wyślij prośbę, przypisz osobę do nowej organizacji | Licznik „Oczekujące” maleje, organizacja ma 14 dni, Word wpuszcza osobę | W-22, W-23 | 6 |
| O-16 | Odrzucenie i typy | Odrzuć prośbę, potem wybierz typ „Osoba indywidualna” | Osoba widzi odmowę i może wybrać demo; lista pokazuje tylko osoby | W-23 | 6 |
| O-17 | Zapis i wypisanie | Zapisz się z poradnika, potwierdź, sprawdź panel ISKT, wypisz się | Zapis pojawia się i znika | W-24 | 7 |
| O-18 | Pokaz bez pomocy | Przejdź cały scenariusz pokazu | Bez błędów i pytań | wszystkie | 7 |

## Zakres autoryzacji

- Na co: kamienie milowe 5–7
- Zakres: W-16, W-17, W-20–W-25, praca lokalna, publiczne repo; bez płatnych usług, chmury i sekretów. Podstawa: polecenie właściciela z 2026-12-30 w `decyzje.md`
- Do kiedy: do odbioru zlecenia
- Wymaga nowej decyzji właściciela: publikacja strony, chmura, anonimizacja, „Sprawdź dokument”, ocena AI, prawdziwe dane, reset lokalnej bazy

## Gotowość środowiska

`shctl doctor --json`, 2026-12-30: 0 błędów. Docker działa, wolne 41 GB. Jedna uwaga bez wpływu na plan: repo `sh-test-adopt` jest oznaczone do usunięcia.

## Następny krok

Orkiestrator rozpisuje zadania w etapie `06-zadania`.
