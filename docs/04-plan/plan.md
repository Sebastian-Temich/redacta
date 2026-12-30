# Plan: „Sprawdź dokument”

Źródło: `docs/00-intake/specyfikacja.md` w rewizji `6c4f8f5`. Wymagania przywołujemy numerami `W-NN`. Architektura poprzednich cykli obowiązuje: [`M1`](../cykle/M1/04-plan/plan.md), [`M2`](../cykle/M2-nowy-wyglad/04-plan/plan.md). Niżej tylko zmiany.

## Architektura

Lista zapisów dostaje rodzaj: `szczegolowa` (jak dotąd) albo `ogolna` (jedna, dla każdego dokumentu). Panel w Wordzie sprawdza dokument przeglądem ogólnym i, po wyborze „Szczegółowo”, także jedną listą szczegółową. Rozpoznanie rodzaju, sygnały i ukrywanie powtórzeń liczy silnik na komputerze użytkownika.

### Moduły i punkty wejścia

Ścieżki designu są względem `docs/00-intake/zrodla/sprawdz-dokument/`.

| Moduł / funkcja | Punkt wejścia (strona, trasa, komenda, endpoint) | Design (pliki) | Wymagania |
|---|---|---|---|
| Rozpoznanie, sygnały, zastępowanie punktów | `packages/silnik/src/index.ts`, używane przez panel i testy list | brak: obliczenia | W-18, W-19 |
| Reguły i zapis sprawdzenia | `/api/listy?wersja=2`, `/api/sprawdzenia?wersja=2` | brak: API | W-18, W-19 |
| Wybór i wynik w Wordzie | `/panel/`, ekran startowy → „Sprawdź dokument” → wybór → wynik → punkt | `word-PanelStart.png`, `word-PanelLista.png`, `word-PanelNiepewny.png`, `word-PanelInny.png`, `word-PanelBezUwag.png`; reszta opisana w karcie W-18 | W-18 |
| Raport w dwóch częściach | wynik → „Utwórz raport” | `word-PanelRaport.png` | W-18 |
| Przegląd ogólny i rozpoznawanie w panelu ISKT | `/iskt/listy`, `/iskt/dokumenty-testowe` | `iskt-IsktListy.png`; reszta opisana w karcie W-19 | W-19 |
| Wczytanie listy z pliku | polecenie `pnpm dane:dodaj --plik ŚCIEŻKA` | brak: polecenie | W-19 |

### Model danych

Migracje są zgodne wstecz (expand/contract): poprzednia wersja aplikacji działa na nowym schemacie. Lokalnej bazy nie resetujemy.

- **Listy:** `rodzaj` z domyślną wartością `szczegolowa`; baza dopuszcza jedną listę `ogolna`.
- **Treść wersji listy:** pola opcjonalne z ADR-011. Zapisane wersje się nie zmieniają.
- **Sprawdzenia:** opcjonalne `grupa_id`, które łączy przegląd ogólny z listą szczegółową (ADR-012).
- **Dokumenty testowe:** opcjonalny `oczekiwany_rodzaj`.

### Integracje

Bez nowych.

### Bezpieczeństwo

- Tekst dokumentu, tytuł i rozpoznany rodzaj nie wychodzą z komputera. Na serwer idą tylko identyfikatory punktów i stany, jak dotąd.
- Przegląd ogólny dostaje każda osoba, której API oddaje listy, na zasadach z ADR-011; po wygaśnięciu licencji tylko wynik na komputerze. Warunki spełnienia punktów i wzory nie trafiają do reguł panelu.
- Serwer przyjmuje grupę tylko w obrębie jednej osoby i dwóch różnych list. Baza sprawdza uprawnienia tak samo jak przy zwykłym zapisie.
- Treść punktów przeglądu jest poza repozytorium. Testy i przykłady używają wyłącznie zmyślonych punktów, a raporty i logi CI nie cytują prawdziwych.

### Środowiska i droga na produkcję

| Środowisko | Opis w tym projekcie |
|---|---|
| LOCAL | iMac, bez zmian. Nowe migracje stosuje właściciel przez `shctl db migrate` po kopii, bez resetu |
| PREVIEW | Brak |
| STAGING | Brak; job `qa-staging` pomija testy |
| PROD | Brak; osobne zlecenie |

Odstępstwa tego projektu od drogi na produkcję z `proces-v1.md`: jak w poprzednich cyklach, odbiór na wersji lokalnej. Workerzy nie uruchamiają lokalnej bazy; migracje, przejście ze starych danych i pgTAP sprawdza job CI `baza`.

### Decyzje

- [ADR-011](adr/ADR-011-przeglad-ogolny-ksztalt-list.md): rodzaj listy, sygnały i rozpoznawanie dokumentu
- [ADR-012](adr/ADR-012-jedno-sprawdzenie-dwie-listy.md): jedno sprawdzenie z dwiema listami

## Kamienie milowe

| Nr | Kamień milowy | Rezultat | Wymagania | Warunek startu |
|---|---|---|---|---|
| 8 | Sprawdź dokument | ISKT publikuje przegląd ogólny, a użytkownik sprawdza dowolny dokument ogólnie albo szczegółowo i dostaje jeden wynik i raport | W-18, W-19 | Zadania zapisane |

Szkielet projektu istnieje, więc kamień zaczyna się od wspólnego kontraktu i silnika (T28), a kończy dokumentacją wydania (T34). Jeden kamień, bo panel, API i panel ISKT trzeba wydać razem. Poza zakresem: anonimizacja, ocena AI, nowe listy szczegółowe.

### Kolejność prac

| Nr | Co powstaje | Po czym |
|---|---|---|
| T28 | Kontrakt list i zapisu, rozpoznanie i sygnały w silniku | od razu |
| T29 | Baza i API: przegląd ogólny dla każdego, zapis z grupą | T28 |
| T30 | Panel ISKT: przegląd ogólny, frazy rozpoznania, testy rodzaju | T29 |
| T31 | Polecenie wczytania listy, eksport i import nowych pól | T29 |
| T32 | Word: wybór, wynik w dwóch częściach, punkt, historia | T29 |
| T33 | Raport w dwóch częściach | T32 |
| T34 | Dokumentacja wydania i scenariusz pokazu | wszystkie |

T30, T31 i T32 idą równolegle, bo mają osobne pliki. Czekają na T29, bo ich testy E2E w CI używają prawdziwego API i bazy.

## Zadania właściciela

| Zadanie | Przed | Uwagi |
|---|---|---|
| Przegląd specyfikacji, planu i listy „Do potwierdzenia” | odbiorem | Prace idą według propozycji |
| Pełna kopia lokalnej bazy i `shctl db migrate` | ręcznym sprawdzeniem | Gotowe kroki daje T34 na podstawie `docs/wydanie/techniczna/pokaz.md` |
| Wczytanie przeglądu ogólnego i publikacja w panelu ISKT | ręcznym sprawdzeniem w Wordzie | Prywatny plik przygotowuje orkiestrator poza repozytorium |
| Próba w Wordzie, w tym czas na długim dokumencie | odbiorem | Scenariusze O-19–O-25 |
| Konta prod i staging, DNS, `STAGING_DB_URL`, zmienne prod w Vercel | zleceniem z chmurą | Teraz nie dotyczy |

Zadanie orkiestratora: próba W-18/K1 na ośmiu prywatnych dokumentach, na iMacu i poza CI, po scaleniu T28 i ponownie przed odbiorem. W repozytorium zostaje sam wynik w raporcie QA kamienia 8.

## Ryzyka

| Ryzyko | Skutek | Działanie (ADR, spike, dowody) | Właściciel |
|---|---|---|---|
| Migracja psuje lokalną bazę właściciela | Utrata kont i list | Tylko poszerzanie schematu, krok CI z danymi poprzedniej wersji, kopia przed `migrate`; ADR-011, ADR-012 | worker T29 i orkiestrator |
| Starsza karta panelu po aktualizacji API | Błąd wczytania list | Nowy kształt tylko na żądanie `wersja=2`; ADR-011 | worker T29 i reviewer |
| Zła lista dołączona sama | Fałszywe „Brakuje zapisu” | Pewność tylko z tytułu, testy rodzaju przed publikacją; ADR-011 | worker T28 i ekspert ISKT |
| Podwójne liczenie sprawdzeń | Demo kończy się za wcześnie | Jedna grupa to jedno użycie, test równoczesności; ADR-012 | worker T29 |
| Treść punktów trafi do repo | Ujawnienie treści | Zmyślone punkty w testach, kontrola w review | orkiestrator i reviewer |
| Wynik czytany jako potwierdzenie zgodności | Ryzyko prawne użytkownika | Teksty z karty W-18, test słów zakazanych | worker T32, T33 |
| Panel ISKT, Word i polecenie wczytania robione równolegle nie pasują do siebie | Błąd po scaleniu | Wspólne schematy z T28, testy E2E na prawdziwym API, QA kamienia | QA |

## Scenariusze odbioru

Na dokumentach fikcyjnych. Kroki w prawdziwym Wordzie wykonuje człowiek.

| Nr | Scenariusz | Kroki | Oczekiwany wynik | Wymagania | Kamień |
|---|---|---|---|---|---|
| O-19 | Przegląd ogólny w panelu ISKT | Wczytaj szkic z pliku, uruchom testy, opublikuj | Przegląd jest pierwszy na liście, drugiego nie da się założyć | W-19 | 8 |
| O-20 | Umowa powierzenia | Otwórz umowę, wybierz „Sprawdź dokument”, potem „Sprawdź” | Zaznaczone „Szczegółowo”, wynik ma dwie części bez powtórzeń | W-18 | 8 |
| O-21 | Umowa, która tylko wspomina o powierzeniu | Otwórz umowę serwisową i sprawdź | Zaznaczone „Ogólnie”, wynik ma tylko przegląd | W-18 | 8 |
| O-22 | Dokument bez danych osobowych i AI | Sprawdź zwykłe zamówienie | „Przegląd ogólny nic nie wskazał…”, bez słowa o zgodności | W-18 | 8 |
| O-23 | „Zwróć uwagę” | Sprawdź dokument z danymi o zdrowiu, otwórz punkt | Widać fragment i jest zaznaczony w Wordzie | W-18 | 8 |
| O-24 | Jedno sprawdzenie | Sprawdź z dwiema listami, otwórz „Moje konto”, zamknij i otwórz dokument | Licznik rośnie o jeden, wracają obie części | W-18 | 8 |
| O-25 | Raport | Z wyniku z dwiema listami utwórz raport | Dwie części, wersje i stan prawny obu list | W-18 | 8 |

## Zakres autoryzacji

- Na co: kamień milowy 8
- Zakres: W-18 i W-19, praca lokalna, publiczne repo; bez płatnych usług, chmury i sekretów. Podstawa: polecenie właściciela z 2026-12-30 w `decyzje.md`
- Do kiedy: do odbioru zlecenia
- Wymaga nowej decyzji właściciela: anonimizacja, ocena AI, publikacja strony, chmura, prawdziwe dane, reset lokalnej bazy, prawdziwa treść punktów w repozytorium

## Gotowość środowiska

`shctl doctor --json`, 2026-12-30T17:51Z: 0 błędów. Docker działa, wolne 36 GB. Uwagi bez wpływu na plan: kopia notatek redacta w Obsidianie czeka na odświeżenie, repo `sh-test-adopt` jest oznaczone do usunięcia.

## Następny krok

Orkiestrator rozpisuje zadania w etapie `06-zadania`.
