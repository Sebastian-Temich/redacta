# Plan: anonimizacja i niedokończone miejsca

Źródło: `docs/00-intake/specyfikacja.md` w rewizji `23a1e5b`. Wymagania przywołujemy numerami `W-NN`. Architektura poprzednich cykli obowiązuje: [`M1`](../cykle/M1/04-plan/plan.md), [`M2`](../cykle/M2-nowy-wyglad/04-plan/plan.md), [`M3`](../cykle/M3-sprawdz-dokument/04-plan/plan.md). Niżej tylko zmiany.

## Architektura

Wszystko działa w panelu, na komputerze użytkownika. Nowy pakiet szuka danych regułami, panel pokazuje listę i tworzy kopię z pliku .docx, a klucz do przywracania zostaje w magazynie przeglądarki. Model na razie nie wchodzi (decyzja właściciela z 2027-01-02).

### Moduły i punkty wejścia

Ścieżki designu są względem `docs/00-intake/zrodla/anonimizacja/`.

| Moduł / funkcja | Punkt wejścia (strona, trasa, komenda, endpoint) | Design (pliki) | Wymagania |
|---|---|---|---|
| Wykrywanie danych, formy nazwisk, etykiety | `packages/anonimizacja/src/index.ts`, używane przez panel; pomiar: `pnpm porownanie` | brak: obliczenia | W-09 |
| Kopia z pakietu .docx i jej kontrola | `apps/panel/src/kopia/`, używane przez ekran anonimizacji | brak: obliczenia | W-26 |
| Lista danych i utworzenie kopii | `/panel/`, ekran startowy → „Anonimizuj dokument” (`#/anonimizacja`) → gotowa kopia | `word-PanelStart.png`, `word-PanelAnonimizacja.png`, `word-PanelKopiaAI.png`, `word-PanelKopiaBIP.png` | W-09, W-26 |
| Przywracanie i usuwanie klucza | ekran startowy → „Przywróć dane” (`#/przywracanie`); także z ekranu gotowej kopii | `word-PanelStart.png`, `word-PanelPrzywroc.png`; usuwanie klucza opisane w karcie | W-26 |
| Informacja o licencjach | „Moje konto” → „Licencje” | brak: lista z istniejących komponentów | W-09 |
| Niedokończone miejsca | „Sprawdź dokument” → wynik, sekcja pod wynikami; przypomnienie w „Utwórz raport” | `word-PanelRaport.png`; sekcja opisana w karcie | W-27 |

### Model danych

Baza i API się nie zmieniają, nie ma migracji. Zasada zostaje: migracje są zgodne wstecz (expand/contract), a lokalnej bazy nie resetujemy.

Jedyny nowy zapis to klucz w magazynie panelu: etykiety, dane, nazwa oryginału, konto i czas, na 30 dni (ADR-015).

### Integracje

Bez nowych. Reguły Let It Be (Apache 2.0) są częścią naszego kodu.

### Bezpieczeństwo

- Tekst, lista danych, klucz i kopia nie wychodzą z komputera. Log ma najwyżej kod błędu i rodzaj danych.
- Kopia powstaje tylko po potwierdzeniu listy i po kontroli zapisanego pliku (ADR-014).
- Obie funkcje działają po wygaśnięciu licencji i bez limitu w demo, ale po zalogowaniu (W-26 Z4).
- Teksty nie obiecują pełnej anonimizacji.
- Testy i przykłady używają wyłącznie zmyślonych danych.

### Środowiska i droga na produkcję

| Środowisko | Opis w tym projekcie |
|---|---|
| LOCAL | iMac, bez zmian; aktualizacja nie rusza bazy |
| PREVIEW | Brak |
| STAGING | Brak; job `qa-staging` pomija testy |
| PROD | Brak; osobne zlecenie |

Odstępstwa tego projektu od drogi na produkcję z `proces-v1.md`: jak w poprzednich cyklach, odbiór na wersji lokalnej.

### Decyzje

- [ADR-013](adr/ADR-013-wykrywanie-danych.md): wykrywanie samymi regułami, poprawa i próg
- [ADR-014](adr/ADR-014-kopia-dokumentu.md): kopia dokumentu i jej kontrola
- [ADR-015](adr/ADR-015-klucz-i-przywracanie.md): klucz i przywracanie danych

## Kamienie milowe

| Nr | Kamień milowy | Rezultat | Wymagania | Warunek startu |
|---|---|---|---|---|
| 9 | Wykrywanie danych | Porównanie reguł i modelu z decyzją właściciela (T35, #115): zakończone 2027-01-02 | W-09/K13 | spełniony |
| 10 | Anonimizacja dokumentu | Użytkownik tworzy kopię bez danych do pracy z AI albo do publikacji, przywraca dane w odpowiedzi z AI i widzi niedokończone miejsca w sprawdzanym dokumencie | W-09, W-26, W-27 | Plan zaakceptowany |

Szkielet projektu istnieje, więc kamień 10 zaczyna się od wykrywania i kopii (T36, T37), a kończy dokumentacją wydania (T41). Jeden kamień, bo lista danych bez kopii nic użytkownikowi nie daje. Poza zakresem: model, ocena AI, skany i obrazy, chmura.

### Kolejność prac

| Nr | Co powstaje | Po czym |
|---|---|---|
| T36 | Pakiet wykrywania: przeniesione i poprawione reguły, łączenie form, pomiar na nowych umowach | od razu |
| T37 | Kopia z pakietu .docx i kontrola zapisanego pliku | od razu |
| T38 | Ekran listy danych, obie kopie, zapis klucza, licencje | T36, T37, T40 |
| T39 | „Przywróć dane” i usuwanie kluczy | T38 |
| T40 | Niedokończone miejsca w wyniku i raporcie; trzecia część testów E2E w CI | od razu |
| T41 | Dokumentacja wydania i scenariusz pokazu | wszystkie |

T36, T37 i T40 idą równolegle, bo mają osobne pliki. Testy E2E w CI są blisko limitu czasu, dlatego T40 dzieli je na trzy części, zanim dojdą testy T38.

## Zadania właściciela

| Zadanie | Przed | Uwagi |
|---|---|---|
| Akceptacja planu | startem T36, T37 i T40 | Razem z nowym tekstem o etykietach, których Word nie zamienił (ADR-015) |
| Decyzja o progu 10% | odbiorem | Tylko gdy poprawione reguły go nie spełnią (ADR-013) |
| Próba obu kopii i przywracania w Wordzie na Macu i w przeglądarce | odbiorem | Scenariusze O-26–O-33, około godziny |
| Próba w Wordzie na Windows | pierwszym klientem | Wymaga komputera z Windows |
| Konta prod i staging, DNS, `STAGING_DB_URL`, zmienne prod w Vercel | zleceniem z chmurą | Teraz nie dotyczy |

Zadanie orkiestratora: co najmniej 20 nowych fikcyjnych umów, napisanych przez osobną sesję bez wglądu w reguły. Worker T36 dostaje je po zapisaniu poprawionych reguł.

## Ryzyka

| Ryzyko | Skutek | Działanie (ADR, spike, dowody) | Właściciel |
|---|---|---|---|
| Same reguły nadal pomijają więcej niż 10% osób | Dane zostają w kopii, jeśli użytkownik ich nie doda | Poprawa i uczciwy pomiar na nowych umowach, stały komunikat o niepełnej liście, decyzja właściciela przed odbiorem; ADR-013 | worker T36 i właściciel |
| Dane zostają w ukrytej części pliku | Ujawnienie danych po publikacji | Tabela części, niezależna kontrola, testy na rozpakowanym pliku; ADR-014 | worker T37 i reviewer |
| Przywrócenie danych z innej kopii | Dane obcej osoby w dokumencie | Znacznik kopii, podgląd przed zamianą; ADR-015 | worker T39 |
| Word nie zamieni części etykiet | Niepełne przywrócenie | Ponowny odczyt całego pliku i lista etykiet, które zostały, próba w Wordzie; ADR-015 | worker T39 i właściciel |
| Klucz na wspólnym komputerze | Dostęp innej osoby do danych | Klucz tylko dla konta, 30 dni, usuwanie na żądanie; ADR-015 | worker T38, T39 |
| Prawdziwy Word nie otworzy kopii | Funkcja bezużyteczna | Testy struktury pliku, druga droga przez pobranie, próba przed odbiorem | worker T37 i właściciel |
| Cudzy kod z błędem albo bez oznaczenia licencji | Błędy, naruszenie licencji | Zwykłe review kodu, licencja i lista zmian; ADR-013 | worker T36 i reviewer |

## Scenariusze odbioru

Na dokumentach fikcyjnych. Kroki w prawdziwym Wordzie wykonuje człowiek.

| Nr | Scenariusz | Kroki | Oczekiwany wynik | Wymagania | Kamień |
|---|---|---|---|---|---|
| O-26 | Lista danych | Otwórz umowę, wybierz „Anonimizuj dokument”, dodaj jedną osobę zaznaczeniem, połącz dwie pozycje | Lista ma dane z treści i nagłówka, mówi, że może być niepełna, a dodana osoba jest ukryta wszędzie | W-09 | 10 |
| O-27 | Kopia do pracy z AI | Potwierdź listę, wybierz „Do pracy z AI” i „Utwórz kopię” | Nowy dokument ma etykiety i ten sam układ, oryginał się nie zmienił | W-26 | 10 |
| O-28 | Przywrócenie danych | W kopii zmień jedno zdanie, wybierz „Przywróć dane” | Wracają dane; niezmienione akapity są takie jak w oryginale | W-26 | 10 |
| O-29 | Odpowiedź w nowym dokumencie | Wklej tekst z etykietami i nieznaną etykietą do pustego dokumentu, wybierz „Przywróć dane” i właściwą kopię | Znane etykiety wracają, nieznana jest wymieniona | W-26 | 10 |
| O-30 | Kopia do publikacji | Utwórz kopię „Do publikacji” z umowy z komentarzem i śledzoną zmianą, sprawdź właściwości pliku | Jest „[…]”, nie ma komentarzy, autora ani historii, danych nie da się przywrócić | W-26 | 10 |
| O-31 | Usuwanie kluczy | Zrób dwie kopie, usuń klucz jednej, potem wszystkie | Po pierwszym usunięciu działa tylko druga kopia, po drugim żadna | W-26 | 10 |
| O-32 | Po wygaśnięciu licencji | Zaloguj się na konto z wygasłą licencją, utwórz kopię | Anonimizacja i przywracanie działają | W-26 | 10 |
| O-33 | Niedokończone miejsca | Sprawdź umowę z „[data]”, „____” i linią na podpis, kliknij miejsce, utwórz raport | Są dwa miejsca, Word przechodzi do wybranego, raport podaje liczbę | W-27 | 10 |

## Zakres autoryzacji

- Na co: kamień milowy 10
- Zakres: W-09 bez K3, K4 i K6, W-26 i W-27; praca lokalna, publiczne repo; bez modelu, płatnych usług, chmury, zmian bazy i sekretów
- Do kiedy: do odbioru zlecenia
- Wymaga nowej decyzji właściciela: zmiana progu 10%, dodanie modelu, przywracanie przez nowy dokument zamiast w otwartym, ocena AI, publikacja, prawdziwe dane

## Gotowość środowiska

`shctl doctor --json`, 2027-01-02: 0 błędów. Docker działa, wolne 41 GB. Uwagi bez wpływu na plan: kopia notatek redacta w Obsidianie czeka na odświeżenie, repo `sh-test-adopt` jest oznaczone do usunięcia.

## Następny krok

Właściciel akceptuje plan.
