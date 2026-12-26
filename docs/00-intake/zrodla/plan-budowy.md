# Redacta: architektura, działanie i plan budowy aplikacji

> Kopia z 26 grudnia 2026 bez fragmentów o cenach, sprzedaży i konkurencji, bo repozytorium jest publiczne. Diagramy są zapisane jako tekst.

22 gru 2026 · @ST

## Najważniejsze rozstrzygnięcia

Redacta powstaje jako panel w Wordzie na Windows, na Maca i w przeglądarce, z niewielkim serwerem w Unii Europejskiej. Pierwsza wersja jest dla organizacji i dla osób indywidualnych. Najpierw jedna lista, umowa powierzenia, ma działać w całości: od logowania do raportu. Klauzula informacyjna, polityka AI i „Przygotuj do AI” dochodzą na tym samym fundamencie.

Dokument rozwija [koncepcję produktu](koncepcja-produktu.md) i [makiety](makiety/). Obowiązują wcześniejsze decyzje: nazwa Redacta, zakres analizy dokumentu i brak dostępu klienta do serwisu www.

### Co trzeba zmienić w dotychczasowych założeniach

Osiem miejsc z koncepcji i makiet się zmienia. Dwa ST już zdecydował: rejestrację w serwisie Redacty zamiast konta Microsoft i pierwszą wersję także dla osób indywidualnych. Pozostałe sześć to propozycje do akceptacji: trzy wynikają z ograniczeń opisanych przez Microsoft, trzy z działania panelu i ochrony danych.

| Miejsce | Było | Propozycja | Powód |
| --- | --- | --- | --- |
| Kto może zacząć | Microsoft 365 albo Office 2024 | Organizacje i osoby indywidualne. Organizacje instalują przez centrum Microsoft 365, pozostali przez Microsoft Marketplace | Decyzja ST z 26 grudnia 2026. Microsoft 365 Personal i Family oraz Office 2024 nie mają wdrożenia centralnego, więc potrzebny jest Marketplace |
| Plik instalacyjny (manifest) | Ujednolicony manifest | Klasyczny manifest XML | Ujednolicony [nie działa w wersjach wieczystych Office](https://learn.microsoft.com/en-us/office/dev/add-ins/develop/unified-manifest-overview), czyli także w Office 2024 |
| Word w przeglądarce | Do ustalenia | W pierwszej wersji; bezpieczną kopię pobiera się tam jako plik | [Dodatek z Marketplace musi działać w przeglądarce](https://learn.microsoft.com/en-us/legal/marketplace/certification-policies), jeśli obsługuje ona użyte funkcje Worda. Otwieranie kopii działa [tylko na Windows i Macu](https://learn.microsoft.com/en-us/javascript/api/requirement-sets/word/word-api-1.5-hidden-document-requirement-set?view=word-js-1.6), a [zgłoszony błąd komentarzy](https://learn.microsoft.com/en-us/answers/questions/5909705/word-online-insertcomment-api-error-notallowed) sprawdzi A1 |
| Logowanie | Konto Microsoft albo link w wiadomości | Konto zakładane w serwisie Redacty, w Wordzie logowanie e-mailem i hasłem | Decyzja ST z 22 grudnia 2026. Nie wymaga konta Microsoft ani zgody informatyka na logowanie |
| Podświetlenia w tekście | Zawsze | Podkreślenia tylko z Microsoft 365; w Office 2024 samo przejście z panelu do miejsca w tekście | Podkreślenia, które nie zmieniają dokumentu, [wymagają subskrypcji](https://learn.microsoft.com/en-us/office/dev/add-ins/word/annotations) |
| Zapis raportu | „Zapisany obok dokumentu” | Zwykłe pobranie pliku PDF | Panel nie ma dostępu do folderów na komputerze |
| Dodawanie nazwisk | Kliknięcie nazwiska | Zaznaczenie tekstu i przycisk „Dodaj zaznaczenie” | Pewniejsze przy nazwiskach dwuczłonowych |
| Klucz do odtworzenia danych | Zostaje na komputerze | Zostaje na komputerze najwyżej 30 dni, z przyciskiem wcześniejszego usunięcia | „Przywróć dane” wymaga klucza, ale klucz zawiera dane osobowe, więc nie powinien leżeć bez terminu |

## Architektura

Panel wykonuje wszystko, co jest regułą, a serwer tylko to, co wymaga modelu albo kontroli licencji.

*Diagram: Treść dokumentu trafia na serwer tylko do oceny i nie jest tam zapisywana (architektura · 8 elementów, 2 strefy)*

Komputer użytkownika\
Serwer Redacty, region UE\
Dokument w Wordzie · Źródło treści i cytatów · Zmiany śledzone i komentarze · tylko po decyzji użytkownika\
Panel Redacta · Wykrywa dane i je ukrywa · Sprawdza reguły listy · Pokazuje wyniki · Tworzy raport i kopię\
Strona www Redacty · Rejestracja i zmiana hasła · Włączenie trybu demo · Bez panelu klienta\
fragmenty z etykietami\
status, cytat, uzasadnienie\
API · Przed każdą oceną sprawdza · tożsamość, licencję i limit\
Ocena zapisów · Jeden punkt na zapytanie · Sprawdza, czy cytat istnieje · Nie zapisuje tekstu\
Baza danych · Konta, licencje, listy · Zużycie, statusy punktów · Bez treści dokumentów\
Model językowy · Przetwarzanie w UE · Dostawcę można wymienić\
Panel ISKT · Klienci, osoby, licencje · Listy zatwierdza radca

Panel wysyła osobne, krótkie zapytanie dla każdego punktu listy. Dzięki temu serwer nie potrzebuje kolejki z tekstem dokumentu, wyniki pojawiają się po kolei, a błąd jednego punktu nie przerywa reszty.

| Warstwa | Wybór | Uwagi do budowy |
| --- | --- | --- |
| Panel | Office.js, React, TypeScript, komponenty Fluent UI ze stylem Redacty | Pliki statyczne pod własną domeną, aktualizacja bez reinstalacji |
| Minimalna wersja Worda | [WordApi 1.6](https://learn.microsoft.com/javascript/api/requirement-sets/word/word-api-requirement-sets): Microsoft 365 od wersji 2308, Mac od 16.76, Office 2024 i Word w przeglądarce | Starszy Word dostaje ekran z wyjaśnieniem, a nie błąd |
| Silnik lokalny | Osobny pakiet TypeScript bez zależności od Worda | Ten sam kod działa w panelu, w testach i w panelu ISKT |
| Odczyt pliku | Treść i miejsca w tekście przez API Worda; plik .docx rozpakowany w panelu | Pakiet .docx pozwala wykryć tekst ukryty, pola tekstowe, metadane i załączniki |
| Serwer | Supabase w regionie UE: Postgres i funkcje serwerowe | Panel nigdy nie łączy się z bazą bezpośrednio |
| Model językowy | Jeden interfejs, dostawca do wyboru; kandydat: Claude Haiku 5.5 przez Amazon Bedrock z [profilem geograficznym UE](https://docs.aws.amazon.com/bedrock/latest/userguide/models-region-compatibility.html) | Wybór po teście jakości, kosztu i umowy powierzenia |
| Panel ISKT i strona www | Dwie małe aplikacje webowe w tym samym repozytorium | Panel ISKT tylko z drugim składnikiem logowania |

### Języki i stos technologiczny

Cała aplikacja powstaje w jednym języku, TypeScript. Dodatki do Worda i tak wymagają technologii webowych, a wspólny język pozwala użyć tego samego kodu w panelu, na serwerze i w testach. Jedna osoba może wtedy utrzymać całość. Poza nim są tylko SQL w bazie i YAML jako format list do przeglądu i kopii.

| Część | Technologia | Dlaczego |
| --- | --- | --- |
| Język | TypeScript 7 | Błędy typów wychodzą przed uruchomieniem, także na styku panelu z serwerem |
| Panel w Wordzie | Office.js, React 19, Fluent UI 9, Vite | Wygląd i zachowanie znane z Worda, szybkie budowanie |
| Logowanie | Supabase Auth: e-mail i hasło, potwierdzenie adresu, kod na nowym komputerze | Gotowy, sprawdzony mechanizm; ISKT nie widzi haseł i nie pisze ich obsługi od zera |
| Pliki i raport | fflate do pakietu .docx, pdfmake do PDF | Działają w panelu, więc dokument nie trafia na serwer |
| Reguły list | JSON w bazie sprawdzany przez Zod, eksport do YAML | Błędna lista nie przejdzie zapisu, a radca może ją przeczytać poza systemem |
| Serwer | Supabase Edge Functions, Hono | Brak serwerów do administrowania; Hono porządkuje adresy API |
| Baza | PostgreSQL w Supabase, region Frankfurt | Reguły dostępu do wierszy oddzielają klientów już w bazie |
| Model AI | Claude Haiku 5.5 przez Amazon Bedrock, za własną warstwą pośrednią | Zmiana modelu nie dotyka reszty kodu |
| Panel ISKT i strona www | React i Vite dla panelu, Astro dla strony | Panel używa tych samych komponentów, a strona www ładuje się szybko |
| Pliki panelu i stron | Vercel | Decyzja ST z 26 grudnia 2026. Vercel podaje same pliki; tekst dokumentu idzie z panelu prosto do Supabase. Darmowy plan jest tylko do użytku osobistego lub niekomercyjnego ([regulamin Vercel](https://vercel.com/legal/terms)), więc potrzebny jest płatny |
| Testy | Vitest, Playwright, ręczne scenariusze w Wordzie | Playwright sprawdza panel w przeglądarce, prawdziwego Worda sprawdza człowiek |
| Kod i wdrożenia | GitHub, GitHub Actions, pnpm, Node.js 24 LTS | Każda zmiana przechodzi testy przed wdrożeniem |
| Błędy i dostępność | Sentry w regionie UE, z wyłączonym zapisem treści | Alarm przychodzi przed telefonem klienta |
| Płatności osób indywidualnych | Teraz tryb demo bez płatności, później Easytools | Decyzja ST z 26 grudnia 2026. Easytools ma [subskrypcje i portal klienta](https://easy.tools/solutions/sell-saas-and-licences) i [wysyła powiadomienia](https://easy.tools/docs/list-of-webhook-events), które włączą lub wyłączą licencję |

**Dwa ograniczenia serwera**

- Funkcje Supabase domyślnie uruchamiają się [w regionie najbliższym użytkownikowi](https://supabase.com/docs/guides/functions/regional-invocation), a nie zawsze w UE. Panel musi więc wskazywać Frankfurt przy każdym zapytaniu, a serwer odrzucać zapytania uruchomione gdzie indziej.
- Jedna funkcja może użyć [najwyżej 2 sekund procesora](https://supabase.com/docs/guides/functions/limits). Czekanie na model się do tego nie liczy, dlatego osobne zapytanie na każdy punkt się mieści. Ciężka praca na pliku zostaje w panelu.

**Czego nie używać:** dodatek w C# (VSTO) nie działa na Macu. Drugi język na serwerze, na przykład Python, rozdzieliłby kod wspólny z panelem. Kubernetes i mikrousługi dołożyłyby pracy bez korzyści przy tej skali.

### Podział kodu

Wszystko leży w jednym repozytorium:

- `apps/panel`: panel w Wordzie
- `apps/iskt`: panel ISKT
- `apps/www`: strona publiczna
- `packages/silnik`: wykrywanie danych, etykiety i reguły, bez zależności od Worda
- `packages/kontrakt`: wspólny opis danych i API
- `supabase`: baza, reguły dostępu i funkcje serwerowe
- `testy/dokumenty`: fikcyjne dokumenty z oczekiwanym wynikiem

## Funkcje

Pierwsza wersja składa się z czternastu modułów. Kolumna „Gotowe, gdy” jest warunkiem odbioru, a etap odsyła do planu budowy niżej.

Obsługę organizacji, użytkowników, regulacji i aktualizacji krok po kroku opisuje osobny dokument: [Redacta: procesy w aplikacji](procesy.md).

| Moduł | Co robi | Gotowe, gdy | Etap |
| --- | --- | --- | --- |
| Logowanie | Rejestracja i zmiana hasła w serwisie, w Wordzie logowanie e-mailem i hasłem | Osoby z trzech różnych organizacji zakładają konto i wchodzą do panelu, a osoba spoza listy widzi „Konto czeka na dostęp” | A2 |
| Licencja i limity | Serwer rozpoznaje osobę, jednostkę, plan i liczbę sprawdzeń | Zmodyfikowany panel nie dostanie oceny bez ważnej licencji | A2 |
| Tryb demo | Osoba bez organizacji sama włącza demo w serwisie. Licencja należy do osoby i daje 5 sprawdzeń | Osoba bez organizacji włącza demo i sprawdza dokument bez pomocy ISKT, a po limicie nic nie jest pobierane | A9 |
| Panel ISKT | Zakładanie klienta, jednostek, osób i daty ważności; publikacja list | ISKT uruchamia klienta bez udziału programisty | A2 |
| Odczyt dokumentu | Treść, tabele, nagłówki, stopki, przypisy, komentarze, linki, metadane | Ostrzega o śledzonych zmianach, polach tekstowych, tekście ukrytym i załącznikach | A3 |
| Wykrywanie danych | PESEL, NIP, REGON, IBAN, e-mail i telefon; nazwiska zaznacza użytkownik | To samo nazwisko dostaje tę samą etykietę w całym dokumencie, także w innej formie po ręcznym dodaniu | A3 |
| Sprawdzenie lokalne | Reguły listy pokazują braki od razu | Pierwszy wynik do 2 sekund | A3 |
| Ocena zapisów | Model ocenia każdy znaleziony zapis osobno | Pełny wynik do 60 sekund, każdy cytat istnieje w dokumencie | A4 |
| Decyzje | Wstaw zapis, dodaj komentarz, pomiń, cofnij | Dokument zmienia się tylko po kliknięciu, a pominięcie wyniku krytycznego wymaga powodu | A5 |
| Raport PDF | Wyniki, decyzje, wersja listy i stan prawny | ST uznaje raport za użyteczny, polskie znaki są poprawne | A5 |
| Pytania AI Act | Sześć pytań przed listą „Polityka korzystania z AI” | Wynik ma cztery części i nigdy nie mówi „zgodne z AI Act” | A6 |
| Przygotuj do AI | Nowy dokument z etykietami i bez metadanych | Szukanie oryginalnych danych w pliku kopii nic nie znajduje | A6 |
| Przywróć dane | Rozpoznaje etykiety w otwartym dokumencie i zamienia je z powrotem na dane z klucza | Wszystkie etykiety z odpowiedzi AI wracają do właściwych danych, a kontrola ruchu sieciowego potwierdza, że klucz nie opuścił komputera | A6 |
| Moje konto | Plan, ważność, zużycie, zmiany w listach, kontakt z ISKT | Liczby zgadzają się z panelem ISKT | A5 |

### Poza pierwszą wersją

- Excel, Outlook i PowerPoint oraz Word na iPadzie i telefonie
- Automatyczne rozpoznawanie nazwisk
- Panel klienta w serwisie www i płatności online przez Easytools
- Własne listy klienta i automatyczny monitoring prawa

## Przebieg sprawdzenia

*Diagram: Użytkownik widzi braki, zanim cokolwiek opuści komputer (przebieg sprawdzenia · 10 kroków, 3 uczestników)*

Użytkownik\
Panel w Wordzie\
Serwer\
1\. Wybiera listę i klika · „Sprawdź dokument”\
2\. Czyta dokument · i sprawdza reguły listy\
3\. Pokazuje braki · do 2 sekund, bez wysyłania\
4\. Chce oceny zapisów, · zatwierdza ukryte dane\
5\. Zamienia dane na etykiety · i dzieli tekst na punkty\
6\. Sprawdza tożsamość, · licencję i limit\
7\. Ocenia każdy punkt · i weryfikuje cytat\
8\. Przywraca dane w cytatach · i dopisuje kolejne wyniki\
9\. Wstawia zapis, · komentuje albo pomija\
10\. Zmienia dokument · i tworzy raport PDF

Gdy w kroku 6 zabraknie licencji albo limitu, użytkownik zachowuje wyniki lokalne z kroku 3.

### Stany pojedynczego wyniku

Każdy punkt listy ma jeden stan techniczny i osobno decyzję użytkownika. Panel, raport i baza używają tych samych nazw.

| Stan w panelu | Kiedy powstaje | Dokąd może przejść |
| --- | --- | --- |
| Brakuje zapisu | Reguła lokalna albo model nie znalazły zapisu | Decyzja użytkownika |
| Zapis jest, czeka na ocenę | Reguła lokalna znalazła zapis | Spełniony, niepełny, sprawdź samodzielnie |
| Zapis niepełny | Model wskazał, czego brakuje, i podał cytat | Decyzja użytkownika |
| Spełniony | Model potwierdził zapis i podał cytat | Koniec, widoczny w raporcie |
| Sprawdź samodzielnie | Brak cytatu, niska pewność, błąd albo przekroczony czas | Ponowna ocena albo decyzja użytkownika |
| Nie dotyczy | Odpowiedzi użytkownika wykluczyły punkt | Koniec, widoczny w raporcie |

Gdy użytkownik zmieni sprawdzony akapit, wynik dostaje oznaczenie „tekst zmieniony” i propozycję ponownej oceny. Ponawiane są tylko zmienione punkty, a całość liczy się jako jedno sprawdzenie.

## Ekrany i przejścia

*Diagram: Jedna główna ścieżka prowadzi od startu do raportu (mapa ekranów panelu · 13 ekranów)*

Logowanie · e-mail i hasło\
Brak dostępu · konto, limit albo licencja\
Start · wybór listy\
Moje konto · dostępne z każdego ekranu\
Sześć pytań · tylko dla polityki AI\
Pierwszy wynik · braki, bez wysyłania tekstu\
Bezpieczna kopia · kopia i „Przywróć dane”\
Ukrycie danych · zatwierdzenie przed wysłaniem\
Ocena w toku · wyniki dochodzą po kolei\
Brak internetu · wynik lokalny i ponowienie\
Pełne wyniki · krytyczne na górze, filtry\
Jeden wynik · wstaw, skomentuj albo pomiń\
Powód pominięcia · tylko wynik krytyczny\
następny wynik\
Raport · pobranie PDF

Raport można utworzyć także z pierwszego wyniku; wtedy pierwsza strona mówi, że treść zapisów nie była oceniana. Polityka AI ma na końcu własny układ wyniku: ryzyka, pytania, działania i elementy poza zakresem.

Każde kliknięcie pokazuje osobno [ścieżka użytkownika](sciezka-uzytkownika.html). Dochodzą w niej trzy ekrany, których nie ma w makietach: konto bez dostępu, wyczerpany limit i ostrzeżenie o śledzonych zmianach. Drogę osoby indywidualnej pokazuje jej część [„Kupuję dla siebie”](sciezka-uzytkownika.html#dla-siebie-1).

### Reguły przejść

| Sytuacja | Co robi panel |
| --- | --- |
| Użytkownik wraca do poprzedniego ekranu | Zachowuje wyniki, filtry i podjęte decyzje |
| Zamyka panel w trakcie oceny | Punkty już ocenione zostają na serwerze jako statusy; po powrocie panel proponuje dokończenie |
| Zamyka i otwiera dokument | Pokazuje datę ostatniego sprawdzenia i przycisk „Sprawdź ponownie”; cytatów nie przechowuje |
| Otwiera drugi dokument | Każdy dokument ma własny panel i własny wynik |
| Licencja wygasa w trakcie pracy | Kończy rozpoczęte sprawdzenie, a kolejne rusza w trybie darmowym |
| Sesja logowania wygasa | Odnawia ją w tle; jeśli się nie uda, prosi o logowanie i wraca do tego samego miejsca |
| Dokument jest chroniony lub tylko do odczytu | Sprawdza i tworzy raport, ale wyłącza „Wstaw zapis” i „Dodaj komentarz” z wyjaśnieniem |
| Dokument jest pusty lub za długi | Mówi, jaki jest limit, i proponuje sprawdzenie zaznaczonego fragmentu |
| Dokument ma etykiety, ale na tym komputerze nie ma klucza | Wyjaśnia, że kopia powstała na innym komputerze albo klucz usunięto, i nie zmienia tekstu |

## UX i UI

Użytkownik ma w każdej chwili wiedzieć trzy rzeczy: co znaleziono, co ma zrobić i co opuszcza komputer.

### Zasady

1. Na ekranie jest jedna główna czynność, zawsze w tym samym miejscu na dole panelu.
2. Pierwszy wynik pojawia się przed prośbą o wysłanie czegokolwiek.
3. Każda zmiana w dokumencie ma „Cofnij” w tym samym miejscu, w którym była decyzja.
4. Status ma ikonę, słowo i kolor, nigdy sam kolor.
5. Komunikat o błędzie mówi, co się stało, co zostało zachowane i co kliknąć.
6. Wynik nigdy nie brzmi „dokument zgodny z prawem”.

### Doświadczenie klienta od zakupu do odnowienia

| Moment | Co robi klient | Co robi ISKT | Czego nie może zabraknąć |
| --- | --- | --- | --- |
| Zakup przez organizację | Podpisuje umowę, podaje listę osób | Zakłada klienta i licencję w panelu ISKT | Umowa powierzenia i lista podwykonawców |
| Start osoby indywidualnej | Zakłada konto, instaluje wtyczkę z Marketplace, loguje się i włącza tryb demo | Nic; demo włącza się samo | Jasny limit i pewność, że demo samo nie zamieni się w płatny plan |
| Instalacja | Informatyk dodaje wtyczkę w centrum administracyjnym Microsoft 365 | Wysyła plik instalacyjny i instrukcję na jedną stronę | Zapas czasu, bo wtyczka może pojawić się dopiero po dobie lub później |
| Instalacja bez Exchange Online | Każdy użytkownik sam instaluje Redactę z Microsoft Marketplace | Daje link do Marketplace i krótką instrukcję | Sprawdzenie konta i wersji Worda przed zapłatą |
| Pierwsze użycie | Loguje się i sprawdza przykładową umowę z brakami | Dostarcza przykład | Pierwszy wynik bez szkolenia |
| Codzienna praca | Sprawdza dokumenty i pobiera raporty | Odpowiada na pytania | Licznik zużycia bez niespodzianek |
| Zmiana listy | Widzi, które punkty się zmieniły | Publikuje listę po akceptacji ST | Wcześniejsze raporty zachowują swoją wersję |
| Odnowienie | Widzi datę ważności z wyprzedzeniem | Wystawia fakturę, przesuwa datę | Łagodne przejście w tryb darmowy |

### Interfejs

| Element | Ustalenie |
| --- | --- |
| Szerokość panelu | Projekt na 372 px, poprawne działanie od 320 px |
| Znak | Logo i ikona przygotowane przez ST |
| Kolory | Zapisane jako zmienne, więc zmiana makiet na ISKT Design System nie wymaga przebudowy ekranów |
| Pismo | Pliki czcionek w aplikacji, bez pobierania z zewnątrz |
| Komponenty | Przycisk główny i poboczny, karta listy, wiersz wyniku, znacznik statusu, filtr, pole wyboru, komunikat, pasek postępu, okno potwierdzenia |
| Stany każdego ekranu | Ładowanie, pusty, wynik, błąd, brak internetu, brak uprawnień |
| Dostępność | WCAG 2.1 AA: obsługa z klawiatury, widoczny fokus, kontrast 4,5:1, komunikaty czytane przez czytnik ekranu, powiększenie do 200% |
| Język | Polski; wszystkie teksty w jednym pliku, aby radca mógł je przejrzeć |

## Dane, API i bezpieczeństwo

Serwer przechowuje to, co potrzebne do licencji i statystyki, a nie to, co było w dokumencie.

### Dane

| Tabela | Zawiera | Uwagi |
| --- | --- | --- |
| Klienci | Nazwa, NIP, typ: samorząd, firma albo osoba indywidualna | Płatnik, np. gmina; osoba indywidualna ma jedną jednostkę i jedno stanowisko |
| Jednostki | Nazwa, klient, domeny służbowych adresów e-mail | Domena tylko podpowiada jednostkę; dostępu nigdy nie daje sama |
| Osoby | E-mail, jednostka, rola, identyfikator konta Redacty | Konto łączy się z osobą po potwierdzeniu adresu; później decyduje identyfikator, nie e-mail |
| Licencje | Plan, listy, stanowiska, limit, data ważności, stan | Progi i limity to dane, nie kod, więc cennik można zmienić bez programisty |
| Listy i wersje | Punkty, reguły, kryteria, wzory zapisów, daty obowiązywania, autor | Opublikowanej wersji nie można edytować |
| Sprawdzenia | Osoba, lista i wersja, data, skrót identyfikujący dokument | Bez nazwy pliku i bez treści |
| Wyniki punktów | Status, pewność, decyzja, powód pominięcia z listy | Bez cytatów i uzasadnień |
| Dziennik zdarzeń | Logowania, zmiany licencji, publikacje list | Bez treści dokumentów |

### API

| Wywołanie | Do czego służy | Zasada |
| --- | --- | --- |
| Uprawnienia | Kim jestem, jaki mam plan i limit | Panel pamięta odpowiedź do 24 godzin, serwer i tak sprawdza ponownie |
| Włączenie dostępu osoby | Teraz tworzy licencję demo na 5 sprawdzeń; później przyjmie powiadomienie z Easytools | Jedno demo na konto; zmiana źródła płatności nie zmienia reszty aplikacji |
| Listy | Pobiera reguły lokalne i numer wersji | Kryteria oceny i wzory zapisów nie trafiają do panelu z góry |
| Nowe sprawdzenie | Nadaje numer i zużywa jedno sprawdzenie | Ten sam numer ponowienia nie nalicza drugiego sprawdzenia |
| Ocena punktu | Przyjmuje fragmenty z etykietami, zwraca status, cytat, uzasadnienie i wzór zapisu | Do 4 zapytań naraz, limit 25 sekund, jedno ponowienie |
| Decyzja | Zapisuje wybór użytkownika | Powód pominięcia tylko z listy, bez wolnego tekstu |

Limity czasu i liczba zapytań to wartości startowe do sprawdzenia w testach.

### Zabezpieczenia

- Hasło ma co najmniej 12 znaków, a seria błędnych prób wstrzymuje logowanie. Serwer sprawdza sesję i dostęp przy każdym zapytaniu, więc cofnięcie działa od razu.
- Panel nie ma dostępu do bazy, a reguły w bazie domyślnie odmawiają odczytu.
- Tekst dokumentu istnieje na serwerze tylko w pamięci, na czas jednego zapytania.
- Logi i narzędzie do śledzenia błędów mają zablokowane wysyłanie treści zapytań; pilnuje tego test automatyczny.
- Klucz do „Przywróć dane” leży tylko na komputerze użytkownika. Nie trafia na serwer, do pliku kopii ani do logów.
- Tekst dokumentu jest dla modelu danymi, a nie poleceniem. Testy zawierają umowy z ukrytymi instrukcjami, które próbują zmienić wynik.
- Model zwraca tylko ustalony format, a podstawa prawna zawsze pochodzi z bazy list.
- Umowa z dostawcą modelu wyklucza uczenie na danych i określa czas ich przechowywania.
- Kopie zapasowe są codzienne, a odtworzenie bazy jest przećwiczone przed pierwszym klientem.

## Zależności

*Diagram: Trzy prace można zacząć od razu i równolegle (zależności · 13 prac, 3 tory)*

Treść prawna\
Aplikacja\
Umowy i formalności\
M1. Właściciel list · zatwierdza ST\
A1. Test wykonalności · Windows, Mac, przeglądarka\
F1. Dostawca modelu · umowa powierzenia, region UE\
A2. Szkielet · logowanie, licencja, panel ISKT\
M2. Umowa powierzenia · lista i dokumenty testowe\
A3. Sprawdzenie lokalne · odczyt, dane, reguły\
A4. Ocena zapisów · model i kontrola cytatów\
A5. Decyzje i raport · pierwsza lista działa w całości\
M3. Dwie kolejne listy · klauzula i polityka AI\
A6. Komplet funkcji · listy, pytania AI, kopia\
A7. Próba generalna · użytkownicy, bezpieczeństwo\
F2. Dokumenty sprzedaży · DPIA, regulamin, umowy\
A9. Osoby indywidualne · demo i Marketplace\
A8. Pierwsi klienci · uruchomienie i faktura

Największe ryzyko opóźnienia leży poza programowaniem. Listy zatwierdza ST, ale ktoś musi je najpierw przygotować razem z testami. Bez nich etapu A3 nie da się odebrać.

## Etapy rozwoju

Redacta rozwija się w pięciu etapach. Trzy pierwsze prowadzą do wersji 1.0 dla organizacji i osób indywidualnych, a kolejne ruszają dopiero wtedy, gdy pojawi się powód. Etapy 0 i 1 powstają przed podpisaniem umów, bo ST chce mieć wersję pokazową; etap 2 proponuję zacząć po pierwszej podpisanej umowie. Oznaczenia A, M i F odsyłają do zadań w następnej części.

| Etap | Co powstaje | Zadania | Koniec etapu |
| --- | --- | --- | --- |
| 0. Sprawdzenie | Prototyp w Wordzie, także na koncie indywidualnym i w przeglądarce, wybór dostawcy modelu | A1, M1, F1 | Wiadomo, które funkcje z makiet działają i ile kosztuje jedno sprawdzenie |
| 1. Wersja pokazowa | Rejestracja i logowanie, licencje, panel ISKT i lista „Umowa powierzenia” od otwarcia do raportu | A2–A5, M2 | Osoba spoza zespołu sama kończy sprawdzenie; można pokazywać produkt klientom |
| 2. Wersja 1.0 | Klauzula informacyjna, polityka AI, „Przygotuj do AI”, „Przywróć dane”, testy bezpieczeństwa, dokumenty, tryb demo dla osób indywidualnych, Microsoft Marketplace | A6–A9, M3, F2 | Osoba indywidualna sama instaluje Redactę i włącza demo |
| 3. Mniej pracy ręcznej | Płatności osób indywidualnych przez Easytools, panel klienta, automatyczne wykrywanie zmian prawa | Po 1.0 | Klient sam dodaje osoby, a ISKT dostaje listę zmienionych aktów |
| 4. Nowe zastosowania | Rozpoznawanie nazwisk, własne listy klienta, kolejne typy dokumentów | Po 1.0 | Każda funkcja ma co najmniej dwóch klientów, którzy o nią prosili |

**Kiedy ruszają późniejsze etapy**

- Etap 3: gdy zmiany osób, faktury i przegląd prawa zabierają ISKT więcej niż jeden dzień w tygodniu. Easytools może wejść wcześniej, gdy użytkownicy demo zaczną pytać o zakup.
- Etap 4: gdy o funkcję poproszą klienci. Kolejność ustalają oni, nie ten plan.

**Kto jest potrzebny w etapach 0–2:** ST programuje i utrzymuje aplikację ze swoim software house’em (iMac) i sam zatwierdza listy. Dochodzą osoba do prób w Wordzie na Windows i Macu oraz niezależny tester bezpieczeństwa pod koniec etapu 2.

**Rezerwa na termin:** osoby indywidualne dokładają do wersji 1.0 tryb demo, Marketplace i Worda w przeglądarce, więc całość będzie gotowa później niż przy starcie z samymi organizacjami. Dlatego proponuję uruchamiać pierwsze organizacje od razu po A7, bez czekania na Marketplace.

## Kroki budowy

Każdy etap kończy się czymś, co można uruchomić i ocenić. Następny etap zaczyna się dopiero po spełnieniu warunku odbioru. Terminy ustalimy po A1, gdy będzie znany wynik testu.

### Tor treści prawnej

- [ ] M1: ustalić, kto przygotowuje listy do zatwierdzenia przez ST i kto zastępuje ST
- [ ] M2: spisać punkty listy „Umowa powierzenia” z podstawą prawną, wagą, regułami, kryteriami i wzorem zapisu
- [ ] M2: przygotować co najmniej 20 fikcyjnych umów z oczekiwanym wynikiem każdego punktu: poprawne, z brakami, graniczne i mylące
- [ ] M3: powtórzyć to dla klauzuli informacyjnej i polityki korzystania z AI
- [ ] M3: oprzeć listę AI na AI Act po zmianie [rozporządzeniem 2026/1744](https://eur-lex.europa.eu/eli/reg/2026/1744/oj/eng/xhtml) i na [ustawie o systemach sztucznej inteligencji](https://eli.gov.pl/eli/DU/2026/1003/ogl/pol)

### Tor umów i formalności

- [ ] F1: porównać dwóch dostawców modelu pod kątem regionu UE, umowy powierzenia, przechowywania danych, jakości i kosztu
- [ ] F1: założyć konta firmowe ISKT: Supabase, Vercel, dostawca modelu, poczta do zaproszeń i kodów, domena oraz konto wydawcy w Microsoft Partner Center, które Microsoft musi zatwierdzić
- [ ] F2: wykonać ocenę skutków dla ochrony danych i potwierdzić klasyfikację Redacty według AI Act
- [ ] F2: przygotować regulamin, umowę powierzenia, listę podwykonawców, opis zabezpieczeń i pozostałe dokumenty z koncepcji
- [ ] F2: ustalić z radcą warunki dla osób indywidualnych: regulamin trybu demo tylko do pracy zawodowej i umowę powierzenia zawieraną online; przed Easytools także zasady odstąpienia i faktury

### A1. Test wykonalności

Jednorazowy prototyp odpowiada na pytanie, czy Word pozwoli zrobić to, co obiecują makiety.

- [ ] Odczytać umowę liczącą 60 stron, z tabelami, przypisami, stopkami i komentarzami, i zmierzyć czas
- [ ] Przejść z panelu do cytatu, także gdy zdanie ma różne formatowanie
- [ ] Pokazać i usunąć podkreślenie bez zmiany pliku
- [ ] Wstawić zapis jako śledzoną zmianę, cofnąć go i przywrócić wcześniejsze ustawienie śledzenia
- [ ] Dodać i usunąć komentarz
- [ ] Utworzyć bezpieczną kopię z pliku .docx i sprawdzić, czy zachowuje układ
- [ ] Zapisać klucz na komputerze, odczytać go po ponownym uruchomieniu Worda i zamienić etykiety w innym dokumencie
- [ ] Pobrać PDF z polskimi znakami; jeśli pobieranie zawodzi, otworzyć raport jako nowy dokument Worda
- [ ] Zalogować się w panelu e-mailem i hasłem i utrzymać sesję po ponownym uruchomieniu Worda
- [ ] Ocenić 10 zapisów modelem i policzyć koszt jednego sprawdzenia
- [ ] Na koncie Microsoft 365 Personal lub Family i w Office 2024 zainstalować dowolny gotowy dodatek z Marketplace, sprawdzić, czy wymaga to konta Microsoft, i uruchomić tam prototyp w trybie testowym
- [ ] Powtórzyć wszystkie próby w Wordzie w przeglądarce i pobrać bezpieczną kopię jako plik .docx; jeśli to zawiedzie, skopiować bezpieczny tekst do schowka

**Odbiór:** tabela wyników dla Microsoft 365 na Windows i na Macu, konta Personal lub Family, Office 2024 i Worda w przeglądarce. Przy każdym niepowodzeniu jest wybrany zamiennik.

### A2. Szkielet

- [ ] Założyć repozytorium z częściami: panel, panel ISKT, strona www, silnik lokalny, wspólny opis API, serwer
- [ ] Przygotować trzy środowiska: robocze, testowe i produkcyjne, z automatycznymi testami przed każdym wdrożeniem
- [ ] Zbudować bazę, reguły dostępu i test, że klient nie widzi danych innego klienta
- [ ] Zbudować rejestrację i zmianę hasła na stronie www, logowanie w panelu oraz ekrany: konto czeka na dostęp, wyczerpany limit, licencja wygasła
- [ ] Zbudować licencje, limity i pięć stanów z koncepcji, także licencję dla jednej osoby bez organizacji
- [ ] Zbudować panel ISKT: klienci, jednostki, osoby, licencje, wersje list
- [ ] Zainstalować pusty panel przez centrum administracyjne Microsoft 365

**Odbiór:** ISKT zakłada klienta, jego pracownik zakłada konto z zaproszenia, loguje się w Wordzie i widzi swój plan, a po cofnięciu licencji traci dostęp do oceny.

### A3. Sprawdzenie lokalne

- [ ] Odczyt dokumentu z zapamiętaniem miejsca każdego fragmentu
- [ ] Ostrzeżenia o częściach, których Redacta nie sprawdza
- [ ] Wykrywanie danych z sumami kontrolnymi i ręczne dodawanie nazwisk
- [ ] Silnik reguł i pobieranie wersji listy
- [ ] Ekrany: Start, Pierwszy wynik, Jeden wynik
- [ ] Automatyczne sprawdzenie wszystkich dokumentów testowych z M2

**Odbiór:** braki w umowie testowej widać do 2 sekund, a kontrola ruchu sieciowego potwierdza, że tekst nie opuścił komputera.

### A4. Ocena zapisów

- [ ] Ekran „Ukrycie danych” i zamiana danych na etykiety
- [ ] Wybór fragmentów pasujących do każdego punktu
- [ ] Wywołania API z limitem, ponowieniem i naliczaniem jednego sprawdzenia
- [ ] Ocena modelem i techniczne sprawdzenie cytatu
- [ ] Ekrany: Ocena w toku, Pełne wyniki, Brak internetu
- [ ] Raport jakości na dokumentach testowych, uruchamiany przy każdej zmianie listy lub modelu

**Odbiór:** pełny wynik do 60 sekund, wszystkie pokazane cytaty istnieją w dokumencie, a ST akceptuje raport jakości.

### A5. Decyzje i raport

- [ ] „Wstaw zapis”, „Dodaj komentarz”, „Pomiń” i „Cofnij”
- [ ] Powód pominięcia wyniku krytycznego
- [ ] Raport PDF ze stopką wersji listy i zastrzeżeniem
- [ ] Moje konto i informacja o zmianach w listach
- [ ] Zachowanie przy zmianie tekstu po sprawdzeniu

**Odbiór:** jedna osoba spoza zespołu przechodzi od otwarcia umowy do raportu bez pomocy. Od tego momentu można pokazywać działający produkt klientom.

### A6. Komplet funkcji

- [ ] Klauzula informacyjna i polityka korzystania z AI z zestawami testowymi
- [ ] Sześć pytań i wynik w czterech częściach
- [ ] „Przygotuj do AI”: kopia bez danych, komentarzy, historii zmian i metadanych
- [ ] Test, który szuka oryginalnych danych we wszystkich częściach pliku kopii
- [ ] „Przywróć dane”: klucz tworzony razem z kopią, zamiana etykiet w tekście, „Cofnij” i usuwanie klucza
- [ ] Przypomnienie o sprawdzeniu odmiany nazwisk po przywróceniu
- [ ] Lista narzędzi AI zatwierdzonych w organizacji, wprowadzana przez ISKT

**Odbiór:** trzy scenariusze z koncepcji działają w całości we wszystkich środowiskach z A1.

### A7. Próba generalna

- [ ] Test z pięcioma osobami: urzędnik, IOD, prawnik pracujący na koncie indywidualnym, pracownik szkoły, pracownik firmy
- [ ] Test dostępności z klawiaturą i czytnikiem ekranu
- [ ] Niezależny test bezpieczeństwa oraz próby oszukania modelu treścią dokumentu
- [ ] Ćwiczenie odtworzenia bazy i procedury incydentu
- [ ] Strona www, instrukcja instalacji i przykładowa umowa z brakami

**Odbiór:** brak otwartych błędów krytycznych, a co najmniej czterech z pięciu użytkowników kończy sprawdzenie samodzielnie.

### A8. Pierwsi klienci

- [ ] Uruchomić pierwszego klienta, zebrać uwagi i poprawić instalację
- [ ] Uruchomić drugiego klienta
- [ ] Co tydzień przeglądać błędy, czas, koszt i odsetek wyników „Sprawdź samodzielnie”
- [ ] Po pierwszym okresie rozliczeniowym porównać wyniki z kryteriami sukcesu z koncepcji

**Odbiór:** do ustalenia z ST. Następne w kolejce są rozpoznawanie nazwisk i monitoring prawa, a o ich kolejności decydują uwagi klientów.

### A9. Osoby indywidualne i Marketplace

Tryb demo można budować od A5, równolegle z A6 i A7. Zgłoszenie do Marketplace rusza po A7 i nie wstrzymuje A8. ST zdecydował 26 grudnia 2026: na razie bez prawdziwej płatności i tylko do pracy zawodowej, później płatności przez Easytools.

- [ ] Zbudować ekran „Włącz tryb demo”: potwierdzenie pracy zawodowej, regulamin, umowa powierzenia; bez karty, adresu i NIP
- [ ] Oddzielić włączanie licencji od źródła płatności, żeby Easytools zastąpił demo bez przebudowy panelu
- [ ] Dodać w Wordzie ekran „Wtyczka działa. Brakuje tylko licencji”, oznaczenie „Tryb demo”, licznik i ekran końca demo
- [ ] Przejść całość na Windows, na Macu i w przeglądarce, na koncie Personal lub Family i w Office 2024
- [ ] Przygotować zgłoszenie: opis, ikonę, politykę prywatności, adres wsparcia i konto testowe z ważną licencją dla Microsoftu; informację o płatnej usłudze dodać przed włączeniem Easytools
- [ ] Wysłać zgłoszenie i poprawić uwagi; [Microsoft podaje 3–5 dni roboczych](https://learn.microsoft.com/en-us/partner-center/marketplace-offers/submit-to-appsource-via-partner-center) na jedną weryfikację

**Odbiór:** osoba bez organizacji instaluje Redactę z Marketplace, włącza demo i kończy sprawdzenie bez pomocy ISKT. Po limicie serwer odrzuca kolejne oceny, a funkcje lokalne nadal działają.

## Kontrola jakości i decyzje

### Co musi przejść przed każdym wydaniem

| Test | Co sprawdza | Kiedy |
| --- | --- | --- |
| Silnik lokalny | Sumy kontrolne, wykrywanie danych, reguły list | Każda zmiana kodu |
| Jakość list | Zgodność z oczekiwanym wynikiem na dokumentach testowych | Zmiana listy, modelu lub instrukcji dla modelu |
| Izolacja klientów | Brak dostępu do cudzych danych | Każda zmiana serwera |
| Brak wycieku treści | Kontrolne zdanie z dokumentu nie pojawia się w bazie, logach ani zgłoszeniach błędów | Każda zmiana serwera |
| Prawdziwy Word | Trzy scenariusze na Windows, na Macu i w przeglądarce | Przed wydaniem |

Panel aktualizuje się u wszystkich naraz, dlatego wydanie trafia najpierw do ISKT, a powrót do poprzedniej wersji ma być jedną czynnością.

### Decyzje

Etap 0 może ruszyć. Cztery pierwsze decyzje muszą zapaść przed A2, a ostatnia przed A6.

- [ ] Kto przygotowuje listy do zatwierdzenia przez ST i kto zastępuje ST
- [ ] Akceptacja sześciu pozostałych zmian z początku dokumentu
- [ ] Wygląd: kolory z makiet czy ISKT Design System
- [ ] Limity: 3 stanowiska i 30 sprawdzeń na jednostkę to na razie propozycja
- [ ] Jak długo komputer przechowuje klucz do „Przywróć dane”; propozycja to 30 dni i przycisk usunięcia

### Najważniejsze ryzyka

| Ryzyko | Pierwszy sygnał | Odpowiedź |
| --- | --- | --- |
| Instalacja z Marketplace nie działa na koncie Personal lub Family albo w Office 2024 | Wyniki A1 | Sprzedaż tylko osobom z Microsoft 365 Business z pocztą Exchange Online i ponowna decyzja ST o zakresie |
| Microsoft odrzuca zgłoszenie do Marketplace | Uwagi z weryfikacji, zwłaszcza o Wordzie w przeglądarce | Zgłoszenie od razu po A7 i zapas na poprawki; organizacje startują bez Marketplace |
| Lista daje dużo fałszywych alarmów | Raport jakości w A4 | Mniej punktów, ale pewnych; reszta jako „Sprawdź samodzielnie” |
| Word na Macu zachowuje się inaczej | Wyniki A1 | Mac po Windowsie, jeśli pierwsi klienci go nie używają |
| Informatyk klienta nie zgadza się dodać wtyczki | Rozmowa z informatykiem | Opis na jedną stronę: co wtyczka czyta w dokumencie, co wysyła i czego nie zapisuje |
| Zaproszenia i kody nie dochodzą na skrzynki urzędów | Konta bez potwierdzonego adresu po uruchomieniu | Własna domena nadawcy z poprawną konfiguracją i prośba do informatyka o dodanie jej do zaufanych |
| ST nie nadąża z przeglądem list | Przeterminowane daty przeglądu punktów | Zakres zostaje przy trzech listach |

## Źródła

Sprawdzone 22 grudnia 2026, zasady Marketplace 26 grudnia 2026.

Instalacja u klienta: [wymagania wdrożenia centralnego](https://learn.microsoft.com/microsoft-365/admin/manage/centralized-deployment-of-add-ins) i [sposoby publikacji dodatków](https://learn.microsoft.com/en-us/office/dev/add-ins/publish/publish).

- Microsoft: [wersje Worda i zestawy API](https://learn.microsoft.com/javascript/api/requirement-sets/word/word-api-requirement-sets), [podkreślenia w dokumencie](https://learn.microsoft.com/en-us/office/dev/add-ins/word/annotations), [tworzenie nowego dokumentu](https://learn.microsoft.com/en-us/javascript/api/word/word.application), [ujednolicony manifest](https://learn.microsoft.com/en-us/office/dev/add-ins/develop/unified-manifest-overview)
- Logowanie: [zasady Microsoftu dla dodatków](https://learn.microsoft.com/en-us/office/dev/add-ins/develop/overview-authn-authz), [e-mail i hasło w Supabase](https://supabase.com/docs/guides/auth/passwords)
- Amazon: [dostępność modeli w regionach](https://docs.aws.amazon.com/bedrock/latest/userguide/models-region-compatibility.html)
- Prawo: [rozporządzenie 2026/1744](https://eur-lex.europa.eu/eli/reg/2026/1744/oj/eng/xhtml), [ustawa z 3 lipca 2026 r. o systemach sztucznej inteligencji](https://eli.gov.pl/eli/DU/2026/1003/ogl/pol)
- Marketplace: zasady certyfikacji (punkty 1100 i 1120) i zgłoszenie przez Partner Center, oba połączone linkami w tekście
