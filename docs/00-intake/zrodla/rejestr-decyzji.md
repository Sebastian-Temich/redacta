# Redacta: decyzje przed startem programowania

> Kopia z 26 grudnia 2026 bez fragmentów o cenach, sprzedaży i konkurencji, bo repozytorium jest publiczne. Diagramy są zapisane jako tekst.

26 gru 2026 · @ST

Można zaczynać: żadna otwarta decyzja nie wstrzymuje już testu w Wordzie i wersji pokazowej. Zostało 10 decyzji: siedem przed budową szkieletu aplikacji (etap A2) i trzy przed kolejnymi modułami. Przy każdej jest rekomendacja, którą można po prostu przyjąć.

Zestawienie powstało z koncepcji, planu budowy, opisu procesów, ścieżki użytkownika, makiet i porównania z koncepcją z ChatGPT.

## Decyzje, które wstrzymywały start

| Nr | Decyzja z 26 grudnia | Co zostaje do uzupełnienia |
| --- | --- | --- |
| 1 | Listy kontrolne zatwierdza ST | Zastępca, liczba godzin miesięcznie i to, czy listy sprawdzi też radca lub IOD; potrzebne przed etapem A3 |
| 2 | Aplikację programuje i utrzymuje ST z software house na iMacu | Repozytorium na kod (rekomendacja: prywatne na GitHubie) i osoba do testów w Wordzie na Windows i Macu |
| 3 | Budujemy przed podpisaniem umów i będzie to wersja pokazowa | Kiedy ruszają prace po wersji pokazowej (rekomendacja: po pierwszej podpisanej umowie) |

## Czy Redacta zadziała na indywidualnym koncie Word

Taki jest cel pierwszej wersji od 26 grudnia 2026. Logowanie do Redacty nie wymaga konta Microsoft, przeszkodą jest instalacja. Dlatego pierwsza wersja musi trafić do Microsoft Marketplace. Bez niego zainstalują ją tylko klienci z planem Microsoft 365 dla firm, szkół lub administracji i pocztą Exchange Online.

| Co ma użytkownik | Bez Marketplace | Po publikacji w Microsoft Marketplace |
| --- | --- | --- |
| Microsoft 365 Business Basic, Standard lub Premium, także dla jednej osoby | Tak, jeśli sam jest administratorem i ma aktywną skrzynkę Exchange Online | Tak |
| Microsoft 365 Personal lub Family | Nie | Prawdopodobnie tak, do sprawdzenia na takim koncie |
| Office 2024 kupiony jednorazowo | Nie | Prawdopodobnie tak, ale bez podkreśleń w tekście |
| Microsoft 365 Apps bez poczty Exchange Online | Nie | Prawdopodobnie tak |
| Bezpłatny Word w przeglądarce | Nie | Tylko jeśli dorobimy obsługę Worda w przeglądarce |

Podstawy tej oceny:

- Wdrożenie centralne wymaga planu dla firm, szkół lub administracji i aktywnej skrzynki Exchange Online ([Microsoft](https://learn.microsoft.com/microsoft-365/admin/manage/centralized-deployment-of-add-ins)).
- Ręczne wgranie pliku wtyczki służy tylko do testów, a publicznie rozprowadza się ją przez Marketplace ([Microsoft](https://learn.microsoft.com/en-us/office/dev/add-ins/publish/publish)).
- Marketplace jest przeznaczony dla konsumentów i firm ([Microsoft](https://learn.microsoft.com/en-us/partner-center/marketplace-offers/submit-to-appsource-via-partner-center)). Dokumentacja nie opisuje osobno planów Personal i Family, stąd potrzebny test.
- Podkreślenia wymagają subskrypcji Microsoft 365 ([Microsoft](https://learn.microsoft.com/en-us/office/dev/add-ins/word/annotations)).

**Co ta decyzja zmienia w planie budowy.** Marketplace przechodzi z etapu 3 do pierwszej wersji. Płatność będzie na razie tylko zasymulowana, a osoby indywidualne dostaną tryb demo. Start się przez Marketplace opóźni. W teście A1 trzeba dodatkowo sprawdzić:

- instalację na koncie Personal lub Family i w Office 2024,
- Worda w przeglądarce, bo Microsoft wymaga, aby dodatki z Marketplace [działały w przeglądarce i na Macu](https://learn.microsoft.com/en-us/legal/marketplace/certification-policies), jeśli obsługują one użyte funkcje Worda,
- co pokazać w przeglądarce zamiast bezpiecznej kopii, która według planu otwiera się tylko w Wordzie na Windows i Macu.

## Przed budową szkieletu (A2)

| Nr | Decyzja | Rekomendacja |
| --- | --- | --- |
| 5 | Dostawca modelu AI, region i umowa powierzenia | Porównać w etapie 0 Claude Haiku 5.5 w Amazon Bedrock (UE) z jednym innym dostawcą; wybrać po teście jakości i kosztu |
| 6 | Pozostałe zmiany z planu budowy: klasyczny plik instalacyjny XML, podkreślenia tylko w Microsoft 365, raport jako pobrany PDF, przycisk „Dodaj zaznaczenie” | Przyjąć w całości |
| 7 | Zasady konta: hasło od 12 znaków, kod na nowym komputerze, sesja 30 dni, zmiany osób tylko od osoby kontaktowej, kwartalne potwierdzanie listy | Przyjąć w całości |
| 8 | Kto jest administratorem danych konta: ISKT czy klient | Zapytać radcę; makieta rejestracji już wpisuje ISKT, choć nikt tego nie zatwierdził |
| 9 | Limity i wygasła licencja: 3 stanowiska i 30 sprawdzeń na jednostkę, 14 dni po terminie płatności (limit demo jest już ustalony: 5 użyć) | Przyjąć 14 dni; limit sprawdzeń potwierdzić po zmierzeniu kosztu; po wygaśnięciu i po wykorzystaniu demo zostawić tylko funkcje lokalne, bez oceny AI; jako użycie demo liczyć jedną ocenę AI dokumentu, bez limitu dni |
| 10 | Co organizacja może ustawić: wyłączenie AI, wymuszenie listy, własne reguły, blokada pomijania, własny czas przechowywania raportów | W pierwszej wersji tylko wyłączenie wysyłki do oceny AI, reszta później |
| 11 | Wygląd: kolory z makiet, ISKT Design System czy zieleń z logo Redacty | Układ z makiet, kolory dopasowane do logo |

## Przed kolejnymi modułami

| Nr | Decyzja | Rekomendacja | Przed etapem |
| --- | --- | --- | --- |
| 12 | Języki dokumentów i największy rozmiar dokumentu | Tylko polski; limit stron ustalić po teście na umowie 60-stronicowej | A3 |
| 13 | Co zostaje po zamknięciu Worda | Statusy i decyzje tak, cytaty nie; ścieżka użytkownika i plan budowy opisują to dziś inaczej | A5 |
| 14 | Czas przechowywania danych: klucz do „Przywróć dane”, konta, dziennik, kopie zapasowe | Klucz 30 dni z przyciskiem usunięcia; pozostałe terminy z opisu procesów po potwierdzeniu przez radcę | A2 dla bazy, A6 dla klucza |

## Mogą poczekać do pierwszego klienta

Te sprawy nie blokują kodu, ale blokują sprzedaż lub uruchomienie:

- klasyfikacja Redacty według AI Act i treść zastrzeżeń,
- regulamin, umowa powierzenia, ocena skutków i pozostałe dokumenty,
- program fakturowy zgodny z KSeF,
- czasy odpowiedzi wsparcia,
- sprawdzenie, czy nazwa i logo Redacta nie są podobne do zarejestrowanych znaków,
- podłączenie płatności przez Easytools,
- potwierdzenie przez radcę zasad odstąpienia od umowy dla jednoosobowych firm.

## Co trzeba poprawić w dokumentach

- **Koncepcja produktu** opisywała logowanie kontem Microsoft, z którego zrezygnowano 22 grudnia.

## Już ustalone

Pierwsza wersja także dla osób indywidualnych, na razie w trybie demo na 5 użyć z zasymulowaną płatnością, a później z płatnością przez Easytools. Na razie sprzedaż tylko do pracy zawodowej. Listy zatwierdza ST, aplikację buduje i utrzymuje ST z software house, a wersja pokazowa powstaje przed podpisaniem umów. Nazwa i logo, zakres analizy dokumentu, trzy listy na start, „Przywróć dane” w pierwszej wersji, własna rejestracja zamiast konta Microsoft i brak panelu klienta.
