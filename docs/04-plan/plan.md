# Plan: redacta

Źródło: `docs/00-intake/specyfikacja.md` w rewizji `3d7e43e`. Wymagania przywołujemy numerami `W-NN`.
Etap `04-plan`: krótka architektura i plan kamieni milowych w jednym dokumencie. Zadania rozpisuje
etap `06-zadania` (`docs/06-zadania/zadania.yaml`).

## Architektura

Panel w Wordzie, serwis i panel ISKT są aplikacjami w jednym repo. Jeden lokalny adres HTTPS podaje je i przekazuje `/api/` do funkcji w lokalnym Supabase. Reguły działają na komputerze użytkownika, a serwer pilnuje kont, licencji i wersji list.

### Moduły i punkty wejścia

Ścieżki designu są względem `docs/00-intake/zrodla/makiety/`.

| Moduł / funkcja | Punkt wejścia (strona, trasa, komenda, endpoint) | Design (pliki) | Wymagania |
|---|---|---|---|
| Próba w Wordzie | karta „Redacta” → „Próba”, ekran `/panel/#/proba`, tylko w trybie deweloperskim | brak: narzędzie techniczne | W-01 |
| Konto w serwisie | `/` z linkami do `/rejestracja` i `/logowanie`; dalej `/potwierdz`, `/haslo`, `/haslo/nowe`, `/konto` | `Serwis.dc.html` | W-02 |
| Logowanie w Wordzie | karta „Redacta” → „Sprawdź zgodność”, `/panel/`, ekran `login` | `Panel.dc.html` | W-03 |
| Licencje i dostęp | `/api/uprawnienia`, `/api/listy`, `/api/wzory/:punkt`, `/api/sprawdzenia` | ekrany `Panel.dc.html` i `Konto.dc.html` | W-04 |
| Klienci i osoby | `/iskt/` → menu: `/klienci`, `/klienci/:id`, `/konta`, `/dziennik` | `PanelOrganizacje.dc.html` | W-05 |
| Przepisy i listy | `/iskt/` → menu: `/przepisy`, `/listy`, `/listy/:id/wersje/:wersja`, `/dokumenty-testowe` | `PanelListy.dc.html` | W-06 |
| Wybór listy i odczyt | panel po zalogowaniu, ekran `start` | `Panel.dc.html` | W-07 |
| Wynik sprawdzenia | `start` → „Sprawdź dokument”, ekran `wyniki` | `WynikiWstepne.dc.html`, `Panel.dc.html` | W-08 |
| Decyzje | `wyniki` → punkt, ekran `szczegol` | `Szczegol.dc.html`, `Pominiecie.dc.html` | W-11 |
| Raport PDF | `wyniki` → „Utwórz raport”, ekran `raport` | `Raport.dc.html` | W-12 |
| Moje konto | nagłówek panelu → „Moje konto”, ekran `konto` | `Konto.dc.html` | W-13 |

W-14 i W-15 dotyczą wszystkich modułów i są w kryteriach każdego kamienia.

### Model danych

Migracje są zgodne wstecz (expand/contract): poprzednia wersja aplikacji działa na nowym schemacie.

- **Klienci:** organizacje, jednostki ze stanowiskami, osoby, licencje, zaproszenia.
- **Konta:** powiązanie osoby z kontem, urządzenia (skrót znacznika), próby logowania, akceptacje regulaminu, role ISKT.
- **Treść:** regulacje, przepisy z okresem obowiązywania, listy, wersje list, umowy testowe, wyniki testów.
- **Praca:** sprawdzenia (osoba, jednostka, wersja listy, data, skrót dokumentu), wyniki punktów, decyzje.
- **Dziennik:** kto, kiedy, co, wartość przed i po.

Baza nie ma pola na treść dokumentu klienta, cytat ani nazwę pliku. Limit sprawdzeń i ocena AI dojdą jako nowe tabele.

### Integracje

- **Word:** Office.js za jednym interfejsem z atrapą do testów (ADR-005).
- **Poczta:** lokalna skrzynka Supabase; wiadomości nie wychodzą z iMaca (ADR-001).
- Office.js ładuje się z serwera Microsoftu, więc Word potrzebuje internetu przy uruchomieniu panelu.

### Bezpieczeństwo

- Logowanie, urządzenia i drugi składnik: ADR-002.
- RLS w każdej tabeli, role, licencje i retencja: ADR-003.
- Treść list poza publicznym repo: ADR-004.
- Sekrety tylko w `.env.local`; w `.env.example` same nazwy. Logi mają kod zdarzenia i identyfikator żądania, bez danych osobowych i treści.
- Serwer aplikacji nasłuchuje tylko na `127.0.0.1`; tryb sieci lokalnej włącza się osobnym poleceniem na czas prób (ADR-001). Wersja jest do pokazów na dokumentach fikcyjnych.

### Środowiska i droga na produkcję

| Środowisko | Opis w tym projekcie |
|---|---|
| LOCAL | iMac: aplikacje pod `https://localhost`, Supabase przez `shctl db`, porty `55621-55629`. Prawdziwy Word na drugim Macu w tej samej sieci, w trybie sieci lokalnej (ADR-001) |
| PREVIEW | Brak; zmiany ocenia CI i próba na iMacu |
| STAGING | Brak; `staging_url` pusty, job `qa-staging` pomija testy, `STAGING_DB_URL` niepotrzebny |
| PROD | Brak; osobne zlecenie z nowym ADR |

Odstępstwa tego projektu od drogi na produkcję z `proces-v1.md`: QA i odbiór odbywają się na wersji z `main` uruchomionej na iMacu, z Wordem na drugim Macu. Testy E2E w CI uruchamiają cały stack z lokalnym Supabase i atrapą Worda.

### Decyzje

- [ADR-001](adr/ADR-001-srodowisko-lokalne.md): praca lokalna, stack i ochrona danych w lokalnej bazie
- [ADR-002](adr/ADR-002-uwierzytelnianie.md): logowanie, nowe urządzenie i drugi składnik
- [ADR-003](adr/ADR-003-izolacja-licencje-dane.md): role, oddzielenie klientów, licencje i dane osobowe
- [ADR-004](adr/ADR-004-wersje-list.md): wersje list, testy i treść poza publicznym repo
- [ADR-005](adr/ADR-005-word-odczyt-zmiany.md): odczyt i zmiany dokumentu w Wordzie
- [ADR-006](adr/ADR-006-silnik-regul.md): silnik reguł i rozpoznanie dokumentu

## Kamienie milowe

| Nr | Kamień milowy | Rezultat | Wymagania | Warunek startu |
|---|---|---|---|---|
| 1 | Szkielet i próba w Wordzie | Aplikacja startuje jednym poleceniem, CI jest zielone, a tabela mówi, co Word na Macu naprawdę potrafi | W-01 | Plan zaakceptowany, lista startowa bez otwartych pozycji |
| 2 | Konto i dostęp | ISKT zakłada organizację i osobę, a ta osoba zakłada konto i loguje się w Wordzie | W-02, W-03, W-04, W-05, W-14 | Decyzja właściciela po próbie w Wordzie |
| 3 | Sprawdzenie umowy | ISKT publikuje przetestowaną listę, a użytkownik widzi w Wordzie braki w umowie | W-06, W-07, W-08 | QA kamienia 2 |
| 4 | Decyzje, raport i wydanie | Użytkownik przechodzi od umowy do raportu PDF bez pomocy; dokumentacja wydania gotowa | W-11, W-12, W-13, W-15 | QA kamienia 3 |

Poza zakresem kamieni: 1 bez kont i bazy klientów; 2 bez sprawdzania dokumentów; 3 bez zmian w dokumencie i raportu; 4 bez AI, chmury i innych list.

### Kolejność prac

Podgląd dla właściciela. Wiążący podział z kryteriami powstanie w etapie `06-zadania`.

| Nr | Co powstaje | Kamień |
|---|---|---|
| T1 | Szkielet: repo, trzy puste aplikacje, lokalny HTTPS, baza, testy i CI | 1 |
| T2 | Próba w Wordzie: odczyt, przejście, wstawienie, cofnięcie, komentarz, PDF, sesja | 1 |
| T3 | Baza klientów, ról i licencji z oddzieleniem organizacji | 2 |
| T4 | Panel ISKT: logowanie, organizacje, osoby, licencje, dziennik | 2 |
| T5 | Serwis: rejestracja, kod, logowanie, hasło, usunięcie konta | 2 |
| T6 | Logowanie w Wordzie, nowy komputer, ekrany dostępu i licencji | 2 |
| T7 | Silnik szukania zapisów i przykładowa lista | 3 |
| T8 | Panel ISKT: przepisy, listy, umowy testowe, publikacja, kopia danych | 3 |
| T9 | Wybór listy i odczyt dokumentu z ostrzeżeniami | 3 |
| T10 | Ekran wyniku, szczegół punktu i wzór zapisu | 3 |
| T11 | Decyzje: wstaw, skomentuj, pomiń, treść wystarcza, cofnij | 4 |
| T12 | Raport PDF | 4 |
| T13 | „Moje konto”, dostępność całości i dokumentacja wydania | 4 |

## Zadania właściciela

| Zadanie | Przed | Uwagi |
|---|---|---|
| Drugi Mac z Wordem co najmniej 16.76, w tej samej sieci co iMac | kamieniem 1 | Wersja: Word → O programie Word. Na iMacu jest 16.66.1 |
| Zaufanie lokalnemu certyfikatowi i instalacja wtyczki | próbą w T2 | Na drugim Macu; gotowe komendy do Terminala poda T2, agent nie zmienia pęku kluczy ani zapory |
| Próba w Wordzie i decyzja: dalej, zmiana zakresu albo stop | kamieniem 2 | Według listy kroków z T2, ok. 1 godziny |
| Zatwierdzenie 12 punktów listy „Umowa powierzenia” | QA kamienia 3 | Szkic przygotowuje Claude, poza repo; właściciel zatwierdza treść prawną |
| Zatwierdzenie co najmniej 20 fikcyjnych umów z oczekiwanym wynikiem | QA kamienia 3 | Szkic przygotowuje Claude, poza repo |
| Wprowadzenie i publikacja prawdziwej listy w panelu ISKT | QA kamienia 3 | Import z pliku poza repo, potem publikacja przez właściciela |
| Adres ISKT dla próśb o dostęp | odbiorem | Do tego czasu adres przykładowy |
| Konta prod i staging, DNS, `STAGING_DB_URL`, zmienne w Vercel | zleceniem z chmurą | Teraz nie dotyczą: wszystko działa lokalnie |

## Ryzyka

| Ryzyko | Skutek | Działanie (ADR, spike, dowody) | Właściciel |
|---|---|---|---|
| Word na Macu nie pozwala na potrzebną czynność | Zmiana ekranów albo zakresu | T2 przed resztą budowy, zamienniki w ADR-005, decyzja właściciela | właściciel |
| Drugi Mac nie łączy się z iMakiem (sieć, zapora, certyfikat) | Opóźniona próba w Wordzie | Sprawdzenie połączenia jako pierwszy krok T2, zapas: tunel SSH, ADR-001 | właściciel i worker T2 |
| Reset lokalnej bazy kasuje listy | Utrata pracy nad treścią | Eksport i import poza repo, ADR-001 | orkiestrator |
| Edge Functions nie działają w układzie `shctl db` | Brak API | Test dymny w T1, zapas: Hono w Node, ADR-001 | worker T1 |
| Obcy widzi dane klienta | Naruszenie danych | RLS i testy każdej tabeli, ADR-003 | worker i reviewer |
| Przejęcie konta albo ominięcie kodu | Obcy dostęp | Kontrola sesji i urządzenia przy każdym zapytaniu, ADR-002 | worker i reviewer |
| Treść list trafia do publicznego repo | Utrata wartości list | Tylko dane przykładowe, ADR-004 | orkiestrator |
| Treść prawna nie jest gotowa na czas | Nie da się odebrać kamienia 3 | Szkic przygotowany wcześnie, zatwierdza właściciel | właściciel |
| Wyniki tylko z Worda na Macu | Inne wersje mogą działać inaczej | Brak obietnic obsługi, próby w osobnym zleceniu | właściciel |

## Scenariusze odbioru

Scenariusze w Wordzie właściciel sprawdza na drugim Macu, a panel ISKT i serwis na iMacu albo drugim Macu, zawsze na dokumentach fikcyjnych. QA zbiorcze sprawdza scenariusze swojego kamienia; kroki w prawdziwym Wordzie wykonuje człowiek.

| Nr | Scenariusz | Kroki | Oczekiwany wynik | Wymagania | Kamień |
|---|---|---|---|---|---|
| O-1 | Co potrafi Word | Wykonaj listę kroków z T2 | Każda czynność ma w tabeli „działa” albo zamiennik | W-01 | 1 |
| O-2 | Nowy klient i osoba | Załóż organizację z dostępem pokazowym na 14 dni i osobę, załóż jej konto kodem z lokalnej skrzynki, zaloguj się w Wordzie | Widać wybór listy i stały pasek dostępu pokazowego, a umowa nie jest oznaczona jako podpisana | W-02, W-03, W-04, W-05 | 2 |
| O-3 | Cofnięcie dostępu | Przy otwartym panelu wybierz „Cofnij” w panelu ISKT i kliknij coś w Wordzie | Odmowa od razu, stanowisko wolne, wpis w dzienniku | W-03, W-05 | 2 |
| O-4 | Oddzielenie klientów | Zaloguj osoby z dwóch organizacji | Żadna nie widzi danych drugiej | W-04, W-14 | 2 |
| O-5 | Publikacja listy | Zmień punkt, spróbuj opublikować, uruchom testy, opublikuj, potem wycofaj | Bez testów odmowa; Word dostaje nową wersję, a po wycofaniu poprzednią | W-06 | 3 |
| O-6 | Braki w umowie | Sprawdź fikcyjną umowę z 2 brakami i śledzoną zmianą | Do 2 sekund od odczytu dokładnie 2 braki oraz ostrzeżenie | W-07, W-08 | 3 |
| O-7 | Decyzje | Wstaw zapis, cofnij, dodaj komentarz, pomiń punkt krytyczny | Zmiana jest śledzona i cofa się, a pominięcie wymaga powodu | W-11 | 4 |
| O-8 | Raport | Utwórz raport i otwórz PDF | Polskie znaki, wersja listy, wyniki, decyzje, części niesprawdzone i zastrzeżenie | W-12 | 4 |
| O-9 | Wygasła licencja | Ustaw datę końca sprzed 15 dni, sprawdź umowę | Braki i raport działają, wzorów nie ma; „Moje konto” pokazuje stan | W-04, W-13 | 4 |
| O-10 | Bez pomocy i bez myszy | Osoba spoza zespołu przechodzi od umowy do raportu; powtórz samą klawiaturą | Kończy bez pomocy, każda czynność jest dostępna | W-15 | 4 |

## Zakres autoryzacji

Po akceptacji orkiestrator zapisuje go w `decyzje.md` przez `shctl decision add --rola wlasciciel`.

- Na co: kamienie milowe 1–4
- Zakres: wymagania W-01–W-08 i W-11–W-15, praca lokalna na iMacu i próby z drugiego Maca w tej samej sieci, publiczne repo projektu; bez płatnych usług i kont w chmurze
- Termin treści: właściciel zdecydował 26 grudnia 2026, że lista i umowy testowe są potrzebne przed QA kamienia 3, a nie przed startem. Listę startową i specyfikację aktualizuje orkiestrator na `main`, na podstawie wpisu w `decyzje.md`
- Do kiedy: do odbioru zlecenia
- Wymaga nowej decyzji właściciela: start kamienia 2 po próbie w Wordzie, zmiana zakresu, płatna usługa, chmura, ocena AI, prawdziwe dane klientów

## Gotowość środowiska

`shctl doctor --json`, 2026-12-26T21:24Z: `ok`, 0 błędów. Docker działa, wolne 52 GB. Dwie uwagi bez wpływu na plan: kopia dokumentów w Obsidianie czeka na odświeżenie, a repo `sh-test-adopt` jest oznaczone do usunięcia.

Brak ważny dla projektu: Word 16.66.1 na iMacu jest starszy niż wymagany 16.76, dlatego próby są na drugim Macu. Jego wersję potwierdza właściciel.

## Następny krok

Orkiestrator rozpisuje zadania w etapie `06-zadania`.
