# Redacta: dokument startowy

> Kopia z 26 grudnia 2026 bez fragmentów o cenach, sprzedaży i konkurencji, bo repozytorium jest publiczne. Diagramy są zapisane jako tekst.

26 gru 2026 · @ST

Redacta to panel w Wordzie, który sprawdza dokumenty pod kątem RODO i AI Act, wskazuje podstawę prawną i proponuje zapisy. Nie wydaje opinii prawnej i nie stwierdza zgodności z prawem. Decyzję zawsze podejmuje użytkownik.

Budowa może ruszyć: pierwszy etap, czyli test w Wordzie, nie czeka na żadną decyzję.

## Ustalenia

To są decyzje ST obowiązujące 26 grudnia 2026. Propozycje, których ST jeszcze nie zatwierdził, są w ostatnim rozdziale albo mają w tekście oznaczenie „propozycja”.

| Temat | Ustalenie |
| --- | --- |
| Nazwa i znak | Redacta, logo i ikona według projektu ST |
| Dla kogo | Samorządy, firmy i osoby indywidualne, na razie tylko do pracy zawodowej |
| Trzy funkcje | Kontrola dokumentu, propozycje zapisów, przygotowanie bezpiecznej kopii do narzędzi AI |
| Listy na start | Umowa powierzenia, klauzula informacyjna, polityka korzystania z AI |
| Podział pracy | Jak najwięcej działa w Wordzie, na serwer trafia tylko to, co wymaga oceny AI lub kontroli licencji |
| Zmiany w dokumencie | Tylko po kliknięciu użytkownika: śledzona zmiana albo komentarz |
| Co jest sprawdzane | Treść, tabele, nagłówki, stopki, przypisy, komentarze, linki i metadane; przy śledzonych zmianach, polach tekstowych, tekście ukrytym i załącznikach pojawia się ostrzeżenie |
| „Przywróć dane” | Jest w pierwszej wersji: etykiety w dokumencie wracają do prawdziwych danych |
| Logowanie | Własne konto w serwisie Redacty, bez logowania przez Microsoft |
| Dostęp klienta do serwisu | Tylko własne konto; organizacja na początku nie ma swojego panelu |
| Osoby indywidualne | Tryb demo na 5 użyć, płatność zasymulowana; później płatności przez Easytools |
| Listy kontrolne | Zatwierdza ST |
| Wykonanie | Programuje i utrzymuje ST z software house (sh na iMacu) |
| Kolejność | Wersja pokazowa powstaje przed podpisaniem umów |

## Jak działa aplikacja

Użytkownik najpierw dostaje wynik na swoim komputerze, a dopiero potem decyduje, czy chce oceny AI.

*Diagram: Tekst wychodzi z komputera dopiero po ukryciu danych i zgodzie użytkownika (działanie aplikacji · 8 kroków i osobna ścieżka kopii do AI)*

Komputer użytkownika\
Serwer w Unii Europejskiej\
1\. Otwarcie panelu · w Wordzie, konto Redacty\
2\. Wybór zadania · lista kontrolna albo kopia\
„Przygotuj do AI”\
3\. Szybkie sprawdzenie · braki widać do 2 sekund, · bez wysyłania tekstu\
Ocena AI?\
tak\
nie\
4\. Ukrycie danych · użytkownik sprawdza listę · i zgadza się na wysłanie\
5\. Kontrola dostępu · konto, licencja i limit; · przy odmowie zostaje · wynik z kroku 3\
6\. Ocena przez AI · każdy punkt osobno, potem · kontrola, czy cytat istnieje\
7\. Wyniki i decyzje · wstaw zapis, dodaj · komentarz albo pomiń\
8\. Raport PDF · z wersją listy i datą\
Bezpieczna kopia · dane zamienione na etykiety, · oryginał bez zmian\
Praca w narzędziu AI · wybranym przez użytkownika\
„Przywróć dane” · etykiety wracają do danych, · klucz jest tylko tutaj

Ukrycie danych zmniejsza ryzyko, ale go nie usuwa: wysłany tekst nadal może zawierać dane osobowe albo tajemnicę firmy. Dlatego użytkownik przed wysłaniem widzi, co zostało ukryte, i sam dodaje brakujące nazwiska. Cała ocena ma trwać do 60 sekund.

## Technologie i przepływ danych

Cała aplikacja powstaje w TypeScripcie, a serwer i baza działają w jednej usłudze, Supabase. Dzięki temu nie trzeba utrzymywać własnych serwerów.

*Diagram: Treść dokumentu przechodzi przez serwer, ale nie jest na nim zapisywana (technologie i przepływ danych · 10 elementów)*

Komputer użytkownika: Word na Windows, Macu i w przeglądarce\
Serwer Redacty: Supabase, Frankfurt\
Dokument w Wordzie · odczyt i zmiany przez Office.js · pełna treść zostaje tutaj\
Panel Redacta · React, TypeScript, Fluent UI · wyniki, decyzje, raport PDF\
Silnik lokalny · TypeScript, reguły list · ukrywa dane i trzyma klucz · do ich przywrócenia\
e-mail i hasło\
fragmenty z etykietami\
status, cytat, wzór zapisu, reguły list\
Logowanie · Supabase Auth · hasło, kod z e-maila, sesja\
API · Supabase Edge Functions · licencja, limit, ocena punktu · tekst tylko w pamięci\
Baza danych · PostgreSQL · konta, licencje, listy, statusy · bez treści dokumentów\
zakładanie konta\
jeden punkt\
ocena i cytat\
zapis przez API\
Strona www Redacty · Astro, hosting Vercel · rejestracja, włączenie demo\
Model AI · Claude Haiku 5.5 · przez Amazon Bedrock, w UE · dostawcę można zmienić\
Panel administratora ISKT · React, hosting Vercel · klienci, osoby, licencje, · przepisy i listy\
status płatności (później)\
nowe przepisy\
Easytools (później) · płatności osób · indywidualnych\
Źródła prawa · EUR-Lex: RODO, AI Act · ELI Sejmu: polskie ustawy\
droga tekstu dokumentu · usługa zewnętrzna

### Proponowany stack

ST wybrał Vercel i Easytools. Reszta to propozycja do zatwierdzenia.

| Część | Technologia | Dlaczego |
| --- | --- | --- |
| Język | TypeScript | Ten sam kod reguł działa w panelu, w testach i w panelu administratora |
| Panel w Wordzie | Office.js, React, Fluent UI, Vite | Jeden kod na Windows, Maca i przeglądarkę, wygląd zbliżony do Worda |
| Raport i pliki .docx | pdfmake, fflate | Raport i kopia powstają na komputerze użytkownika |
| Serwer | Supabase Edge Functions z biblioteką Hono | Brak serwerów do administrowania |
| Baza danych | PostgreSQL w Supabase, Frankfurt | Reguły w samej bazie oddzielają dane klientów |
| Logowanie | Supabase Auth | Gotowa obsługa haseł i kodów z e-maila |
| Model AI | Claude Haiku 5.5 przez Amazon Bedrock | [Profil dla UE](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-anthropic-claude-haiku-5-5.html) przetwarza dane w regionach unijnych; ostateczny wybór po teście jakości i kosztu |
| Strona www, panel ISKT i pliki panelu w Wordzie | Astro i React na Vercel | Wybór ST z 26 grudnia; na Vercelu są tylko pliki stron, a dane i ocena dokumentów zostają w Supabase |
| Płatności, później | Easytools | Wybór ST; [powiadomienia o płatnościach](https://easy.tools/docs/list-of-webhook-events) mogą włączać i wyłączać licencję |
| Kod, testy, błędy | GitHub, Vitest, Playwright, Sentry w UE | Każda zmiana przechodzi testy przed wdrożeniem |

**Do czego służy model AI.** Reguły w Wordzie sprawdzają, czy zapis w dokumencie jest. Model czyta ten zapis i ocenia, czy spełnia wymóg, na przykład czy punkt o poleceniu administratora nie jest zbyt ogólny. Zwraca status, cytat i krótkie uzasadnienie. Podstawa prawna i wzór zapisu pochodzą z bazy, a nie od modelu.

⚠️ Funkcje Supabase domyślnie działają [w regionie najbliższym użytkownikowi](https://supabase.com/docs/guides/functions/regional-invocation). Aplikacja musi więc przy każdym zapytaniu wskazywać Frankfurt.

### Co jest w bazie danych

| Grupa danych | Zawartość |
| --- | --- |
| Klienci i osoby | Organizacje, jednostki, osoby, role |
| Licencje | Plan, dostępne listy, stanowiska, limit, data ważności |
| Prawo | Przepisy z datami obowiązywania, listy kontrolne i ich wersje |
| Sprawdzenia | Kto, kiedy, na jakiej wersji listy, status i decyzja przy każdym punkcie |
| Dziennik | Logowania, zmiany licencji, publikacje list |

Baza nie zawiera treści dokumentów, nazw plików ani cytatów.

## Etapy budowy

Budowa ma dziesięć kroków. Kroki 1–6 dają wersję pokazową z jedną listą, umową powierzenia. Kroki 7–10 dają wersję 1.0. Każdy krok kończy się czymś, co można uruchomić i ocenić. Podział jest propozycją.

| Krok | Co powstaje | Gotowe, gdy |
| --- | --- | --- |
| 1. Test w Wordzie | Prototyp: odczyt dokumentu, podkreślenie, komentarz, śledzona zmiana, kopia, logowanie | Wiadomo, co działa na Windows, Macu, w przeglądarce, w Office 2024 i na koncie Personal lub Family oraz ile kosztuje jedna ocena |
| 2. Baza danych i konta | Tabele, oddzielenie klientów, rejestracja, logowanie, licencje i limity | Klient nie widzi danych innego klienta, a serwer odmawia oceny bez licencji |
| 3. Panel administratora | Organizacje, osoby, licencje, przepisy i wersje list | ISKT uruchamia klienta bez pomocy programisty |
| 4. Interfejs w Wordzie i sprawdzenie lokalne | Ekrany panelu, wykrywanie danych, reguły list | Braki w umowie testowej widać do 2 sekund, bez wysyłania tekstu |
| 5. Ocena AI | Ukrywanie danych, połączenie z modelem, kontrola cytatów | Pełny wynik jest do 60 sekund, a każdy cytat istnieje w dokumencie |
| 6. Decyzje i raport | Wstaw, skomentuj, pomiń, cofnij; raport PDF; „Moje konto” | Osoba spoza zespołu sama przechodzi od umowy do raportu |
| 7. Pozostałe funkcje | Klauzula informacyjna, polityka AI, „Przygotuj do AI”, „Przywróć dane” | Wszystkie trzy funkcje działają w każdym obsługiwanym Wordzie |
| 8. Testy końcowe | Próba z pięcioma osobami, test bezpieczeństwa, odtworzenie bazy z kopii | Nie ma błędów krytycznych |
| 9. Pierwsi klienci | Instalacja w organizacjach, poprawki po uwagach | Do ustalenia z ST |
| 10. Osoby indywidualne | Tryb demo na 5 użyć, publikacja w Microsoft Marketplace | Osoba bez organizacji sama instaluje Redactę i włącza demo |

Krok 10 może iść równolegle z krokami 7–9, żeby weryfikacja w Marketplace nie wstrzymywała organizacji.

Równolegle z programowaniem trzeba przygotować dwie rzeczy:

- **Treść list:** punkty z podstawą prawną i co najmniej 20 fikcyjnych umów testowych. Bez nich nie da się odebrać kroku 4.
- **Formalności:** umowa z dostawcą AI, regulamin, umowa powierzenia i ocena skutków dla ochrony danych. Muszą być gotowe przed krokiem 9.

**Po wersji 1.0:** płatności przez Easytools, panel dla organizacji, automatyczne śledzenie zmian prawa, a potem rozpoznawanie nazwisk i własne listy klientów. Terminy ustalimy po kroku 1.

Szczegółowe zadania są w [planie budowy](plan-budowy.md).

## Przepisy: dodawanie i synchronizacja

Przepisy i listy kontrolne leżą w bazie, a nie w kodzie. Nowy artykuł RODO lub AI Act dodaje się więc w panelu administratora, bez programisty i bez aktualizowania wtyczki. Przebieg poniżej to propozycja; ustalone jest to, że listy zatwierdza ST.

*Diagram: Nowy przepis trafia do Worda dopiero po testach i zatwierdzeniu przez ST (aktualizacja przepisów i list · 9 kroków, 2 powroty do poprawki)*

1\. Źródła prawa · EUR-Lex, ELI Sejmu, · wytyczne UODO i EROD\
2\. Wykrycie zmiany · na początku człowiek · co tydzień, później · automat codziennie\
3\. Przepis w bazie · nowa wersja artykułu · z datą obowiązywania, · stara zostaje w historii\
4\. Powiązane punkty · system wskazuje punkty list; · „bez wpływu” kończy · sprawę\
5\. Szkic listy · nowa treść punktu; · klienci pracują nadal · na starej wersji\
6\. Testy · porównanie starej i nowej · wersji na dokumentach · testowych\
wynik do poprawki\
uwagi ST\
wynik dobry\
7\. Zatwierdzenie · ST czyta porównanie · i decyduje\
8\. Publikacja · nowy numer wersji, od razu · albo z przyszłą datą\
9\. Word klienta · pobiera nową wersję · przy otwarciu panelu · i pokazuje, co się zmieniło

Każdy punkt listy jest połączony z konkretną wersją przepisu. Dzięki temu po zmianie artykułu od razu widać, które punkty trzeba sprawdzić.

### Skąd biorą się przepisy

| Akt | Źródło | Jak automat znajdzie zmianę |
| --- | --- | --- |
| RODO i AI Act, razem ze zmianami z [rozporządzenia 2026/1744](https://eur-lex.europa.eu/eli/reg/2026/1744/oj/eng/xhtml) | EUR-Lex | [Kanał powiadomień Cellar](https://op.europa.eu/en/web/cellar/cellar-data/rss-and-atom-feeds) z numerami nowych i zmienionych aktów |
| [Ustawa o systemach sztucznej inteligencji](https://eli.gov.pl/eli/DU/2026/1003/ogl/pol), ustawa o ochronie danych osobowych | ELI Sejmu | [Lista aktów zmienionych od podanej daty](https://api.sejm.gov.pl/eli_pl.html) |
| Wytyczne UODO, EROD i Komisji Europejskiej | Strony organów | Na początku ręcznie |

W wersji 1.0 źródła sprawdza raz w tygodniu człowiek. Automat dochodzi później, ale tylko wykrywa zmianę i przygotowuje propozycję. Niczego sam nie publikuje.

### Jak dodać nowy artykuł lub cały akt

1. W panelu administratora wybierz „Dodaj regulację” i podaj nazwę, numer oraz link do źródła.
2. Wczytaj tekst; panel dzieli go na artykuły, ustępy i punkty.
3. Ustaw datę „obowiązuje od”. Artykuł z przyszłą datą czeka i nie wpływa na wyniki.
4. Druga osoba porównuje tekst ze źródłem.
5. Połącz artykuł z punktem istniejącej listy albo dodaj nowy punkt: pytanie, waga, wskazówki dla Worda, warunek spełnienia i wzór zapisu.
6. Uruchom testy i przekaż wersję ST do zatwierdzenia.

Przyszłe daty są potrzebne od początku. Obowiązki dla systemów AI wysokiego ryzyka zaczną się [2 grudnia 2027 i 2 sierpnia 2028](https://eur-lex.europa.eu/eli/reg/2026/1744/oj/eng/xhtml), zależnie od rodzaju systemu.

### Jak zmiana trafia do Worda

Przy każdym otwarciu panel porównuje numer swojej wersji listy z numerem na serwerze i w razie różnicy pobiera nową. Rozpoczęte sprawdzenie kończy się na starej wersji. Dawne raporty zachowują numer wersji, na której powstały. Opublikowanej wersji nie można zmienić, ale błędną można wycofać i wrócić do poprzedniej.

## Użytkownicy i organizacje

W pierwszej wersji organizacja zgłasza zmiany, a wykonuje je administrator Redacty w ISKT. Organizacja nie ma jeszcze własnego panelu. Zasady i liczby dni w tym rozdziale są propozycją.

Żeby pracować w Redakcie, osoba potrzebuje potwierdzonego konta, miejsca na liście osób organizacji (albo włączonego demo) i zainstalowanej wtyczki.

| Czynność | Co robi organizacja | Co robi administrator Redacty | Skutek |
| --- | --- | --- | --- |
| Dodanie organizacji | Podpisuje umowę i wskazuje osobę kontaktową oraz informatyka | Wpisuje nazwę, NIP, jednostki, licencję i datę ważności | Można dodawać osoby |
| Instalacja | Informatyk dodaje wtyczkę w Microsoft 365 i wybiera, kto ją widzi | Wysyła plik i instrukcję | Karta „Redacta” pojawia się w Wordzie |
| Dodanie osoby | Osoba kontaktowa podaje imię, nazwisko, e-mail i jednostkę | Dodaje osobę lub listę z pliku CSV; system wysyła zaproszenie | Osoba zajmuje jedno stanowisko |
| Pierwsze logowanie | Pracownik zakłada konto, wpisuje kod z e-maila i loguje się w Wordzie | Nic | Osoba jest aktywna |
| Zmiana danych | Osoba kontaktowa zgłasza nowe nazwisko, e-mail lub jednostkę | Poprawia dane | Historia zostaje przy osobie |
| Cofnięcie dostępu | Osoba kontaktowa zgłasza odejście, a informatyk zabiera wtyczkę | Klika „Cofnij” | Serwer od razu odmawia ocen, stanowisko jest wolne |
| Przywrócenie | Osoba kontaktowa prosi o przywrócenie | Klika „Przywróć” | Dostęp wraca, jeśli jest wolne stanowisko |
| Usunięcie danych osoby | Zleca usunięcie | Potwierdza; bez zlecenia dane znikają 12 miesięcy po cofnięciu dostępu | Konto znika, statystyki zostają bez nazwiska |
| Zakończenie umowy | Pobiera raporty i przywraca dane w kopiach | Wyłącza dostęp, a po 30 dniach usuwa dane organizacji | Zostają umowa i faktury |

⚠️ Wyłączenie konta Microsoft pracownika nie odbiera mu dostępu do Redacty, bo logowanie jest osobne. Organizacja musi zgłosić odejście. Dodatkowo co kwartał dostaje listę osób do potwierdzenia.

### Co jeszcze robi administrator Redacty

- **Licencje:** zmienia liczbę stanowisk, listy i limity, przedłuża datę ważności po wpłacie, blokuje dostęp przy nadużyciu.
- **Prośby o dostęp:** gdy konto założy ktoś spoza listy, pyta osobę kontaktową o zgodę.
- **Konta ISKT:** nadaje role zespołowi; każde konto jest imienne i ma drugi składnik logowania.
- **Historia zmian:** dziennik zapisuje, kto, kiedy i co zmienił. Administrator nie widzi treści dokumentów.

### Osoba indywidualna

Sama zakłada konto, instaluje wtyczkę z Microsoft Marketplace i włącza demo na 5 użyć. Nie podaje karty. Po wykorzystaniu demo zostają funkcje działające na komputerze.

### Później: panel organizacji

Wyznaczona osoba w organizacji sama doda i usunie pracowników w ramach wykupionych stanowisk oraz zobaczy zużycie i faktury. ISKT zostawi sobie zakładanie organizacji, licencje i blokady. Role i organizacje są w bazie od początku, więc panel nie będzie wymagał jej przebudowy.

Wszystkie procesy krok po kroku są w dokumencie [Redacta: procesy w aplikacji](procesy.md).

## Do zatwierdzenia przez ST

Krok 1 może ruszyć bez tych decyzji. Przed krokiem 2 potrzebne są decyzje 1–6, a przed krokiem 4 decyzja 7.

| Nr | Decyzja | Rekomendacja |
| --- | --- | --- |
| 1 | Stack i podział na etapy | Przyjąć; model AI wybrać po porównaniu z drugim dostawcą w kroku 1 |
| 2 | Czy organizacja od początku sama zarządza osobami | Nie; na początku wystarczy obsługa przez ISKT, panel organizacji dodać po wersji 1.0 |
| 3 | Zasady konta | Hasło od 12 znaków, kod na nowym komputerze, logowanie co 30 dni, zmiany osób tylko od osoby kontaktowej |
| 4 | Limity i zaległa płatność | 3 stanowiska i 30 sprawdzeń na jednostkę do potwierdzenia po kroku 1; 14 dni pełnego dostępu po terminie płatności |
| 5 | Wygląd | Układ z [makiet](makiety/), kolory dopasowane do logo |
| 6 | Kto odpowiada za dane konta: ISKT czy klient | Zapytać radcę przed napisaniem regulaminu |
| 7 | Kto przygotowuje listy i kto zastępuje ST | Projekty pisze Claude, radca lub IOD sprawdza, ST zatwierdza; zastępcę wskazuje ST |

Pozostałe decyzje, które mogą poczekać, są w [rejestrze decyzji](rejestr-decyzji.md).
