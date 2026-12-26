# Wtyczka zgodności RODO i AI Act do Worda – pełna koncepcja aplikacji

> Kopia z 26 grudnia 2026 bez fragmentów o cenach, sprzedaży i konkurencji, bo repozytorium jest publiczne. Diagramy są zapisane jako tekst.

21 gru 2026 · @ST

## W skrócie

Redacta jest asystentem zgodności dokumentów w Wordzie. Wykrywa ryzyka, wskazuje podstawę prawną, proponuje działania i tworzy ślad audytowy. Nie wydaje wiążącej opinii prawnej, nie certyfikuje zgodności i nie podejmuje decyzji za użytkownika.

Produkt ma trzy funkcje:

1. **Kontrola dokumentu.** Czy dokument zawiera wymagane elementy i jakie niesie ryzyka, według listy kontrolnej RODO albo AI Act.
2. **Wsparcie redakcyjne.** Propozycje zapisów, komentarze i zmiany śledzone.
3. **Bezpieczne przygotowanie do AI.** Pseudonimizacja i utworzenie bezpiecznej kopii dokumentu.

Redacta nie jest kancelarią prawną, narzędziem DLP ani zwykłym anonimizatorem. Użytkownik klika jeden przycisk i nie pisze promptów.

Koncepcja stoi na pięciu zasadach:

- **Produktem są listy kontrolne, model językowy jest tylko wykonawcą.** Każdy punkt listy wskazuje konkretny przepis i ma autora, wersję oraz datę przeglądu.
- **Najpierw Word, potem serwer.** Wszystko, co jest regułą, działa lokalnie w ułamku sekundy. Na serwer trafia tylko ocena znaczenia zapisów.
- **Bezpośrednie identyfikatory są pseudonimizowane lokalnie.** Tekst wysyłany do oceny może nadal zawierać dane osobowe, informacje pośrednio identyfikujące lub tajemnicę przedsiębiorstwa.
- **Maszyna wykrywa zmianę prawa, człowiek ją zatwierdza.** Żadna zmiana listy nie trafia do klientów bez akceptacji radcy prawnego.
- **O licencji decyduje wyłącznie serwer.** Wtyczka pokazuje tylko to, co serwer jej przekaże.

Wtyczka daje sygnały, a nie poradę prawną, i mówi to wprost przy każdym wyniku.

## Dla kogo i jaki problem rozwiązuje

Urzędnik, inspektor ochrony danych albo prawnik dostaje dokument i musi ocenić, czy zawiera wszystko, czego wymaga RODO lub AI Act. Dziś robi to z pamięci albo z własnej listy w Excelu, a dokumentu nie może wkleić do publicznego czatu AI, bo zawiera dane osobowe.

| Grupa | Typowy dokument | Co zyskuje |
| --- | --- | --- |
| Jednostki samorządu terytorialnego | Umowa powierzenia, klauzula informacyjna, polityka korzystania z AI | Sprawdzenie w Wordzie z lokalną pseudonimizacją i raport dla IOD |
| Firmy | Umowa z dostawcą AI, regulamin, polityka wewnętrzna | Szybki przegląd przed podpisem albo audytem |
| Firmy świadczące outsourcing IOD | Dokumenty dziesiątek obsługiwanych podmiotów | Jednolity standard przeglądu i dowód należytej staranności |
| Kancelarie | Umowy klientów | Pierwszy przegląd w kilka minut, zgodny z zaleceniem KIRP o anonimizacji |

## Scenariusze użycia

Trzy ścieżki pokrywają trzy funkcje produktu i wyznaczają zakres pierwszej wersji.

### Umowa powierzenia

1. Prawnik otwiera umowę w Wordzie.
2. Wybiera listę „Umowa powierzenia”.
3. Redacta wykrywa wymagane i brakujące elementy.
4. Użytkownik klika wynik.
5. Wtyczka pokazuje podstawę prawną, cytat z dokumentu i proponowany zapis.
6. Użytkownik dodaje komentarz albo wstawia zmianę w trybie śledzenia zmian.
7. Powstaje raport PDF z wersją listy i wynikami.

### Dokument do zewnętrznego AI

1. Użytkownik wybiera „Przygotuj do AI”.
2. Redacta wykrywa dane bezpośrednio identyfikujące i dane wrażliwe.
3. Użytkownik przegląda i zatwierdza listę wykrytych danych.
4. Wtyczka tworzy bezpieczną kopię dokumentu.
5. Osoby, firmy, e-maile i telefony otrzymują spójne pseudonimy.
6. Użytkownik dostaje informację, czy dokument można przekazać do zatwierdzonego narzędzia AI.

### Polityka korzystania z AI

1. Compliance officer otwiera politykę AI.
2. Wybiera listę „Polityka korzystania z AI”.
3. Redacta ocenia obecność wymaganych zasad.
4. Przy każdym braku wskazuje, jaki obszar wymaga decyzji organizacji.
5. Użytkownik dodaje proponowany zapis jako śledzoną zmianę.

## Jak przebiega sprawdzenie dokumentu

Użytkownik otwiera dokument, klika „Sprawdź zgodność” na wstążce Worda i dostaje pierwszy wynik po około sekundzie. Pogłębiona ocena dochodzi po chwili, a całość ma się zmieścić w minucie.

*Diagram: Tylko dwa z siedmiu kroków sprawdzenia wychodzą poza Worda (przebieg sprawdzenia · 7 kroków, 2 tory)*

W Wordzie, na komputerze użytkownika\
Na serwerze w UE\
braki od razu\
1\. Wybór listy kontrolnej · Wtyczka proponuje listę według typu dokumentu\
2\. Identyfikatory zamienione na etykiety · Użytkownik zatwierdza listę wykrytych danych\
3\. Reguły lokalne · Pierwszy wynik do 2 sekund: czego brakuje\
4\. Ocena zapisów przez model · Fragmenty z etykietami, punkt po punkcie\
5\. Weryfikacja cytatów · Cytat spoza dokumentu: „do weryfikacji”\
6\. Wyniki w panelu i w dokumencie · Przywrócone dane, podświetlenia w tekście\
7\. Raport PDF · Data, wersja listy i wynik każdego punktu

Poza komputer wychodzą tylko kroki 4 i 5, i tylko z tekstem, w którym bezpośrednie identyfikatory zastąpiono etykietami. Braki wykryte regułami lokalnymi trafiają do wyników od razu, bez udziału serwera.

Wyniki trafiają do panelu bocznego i jako podświetlenia w tekście. Komentarz albo zapis w trybie śledzenia zmian powstaje dopiero wtedy, gdy użytkownik o to poprosi.

Prostotę utrzymują cztery reguły interfejsu:

- Logowanie kontem Microsoft, bez osobnego hasła.
- Zero konfiguracji po instalacji; wtyczkę wdraża centralnie administrator Microsoft 365.
- Pod każdym wynikiem stopka w rodzaju „Lista: Umowa powierzenia v2.3, stan prawny na 1 grudnia 2026”.
- Stałe zastrzeżenie, że wynik generuje AI i nie zastępuje porady prawnej.

## Interfejs

Panel boczny jest głównym miejscem pracy, a komentarze Worda są tylko jednym z kanałów wyników.

*Diagram: Dokument zmienia się dopiero po decyzji użytkownika (model interfejsu · 4 kroki)*

decyzja użytkownika\
1\. Podświetlenie · ryzyko widoczne · w tekście dokumentu\
2\. Panel boczny · główne miejsce pracy, · filtry wyników\
3\. Wyjaśnienie · podstawa prawna · i zalecane działanie\
4\. Zmiana w Wordzie · komentarz albo · śledzona zmiana

Wtyczka niczego nie zmienia w dokumencie bez potwierdzenia użytkownika.

- Podświetlenia pozwalają szybko odnaleźć ryzyko w tekście.
- Komentarz pojawia się tylko na żądanie użytkownika.
- Propozycja zapisu trafia do Worda przez „Śledź zmiany”.
- Wyniki można filtrować według listy, wagi, statusu i typu ryzyka.

## Model wyniku

Wynik każdego punktu listy składa się z dziewięciu elementów, dzięki czemu raport jest użyteczny dla IOD, prawnika i audytora.

| Element wyniku | Znaczenie |
| --- | --- |
| Status | Spełniony, brak, częściowo spełniony, do weryfikacji, nie dotyczy |
| Waga | Krytyczny, istotny, zalecany |
| Pewność | Wysoka, średnia, niska |
| Dowód | Cytat z dokumentu lub wskazanie braku |
| Podstawa | Przepis, wytyczna albo polityka organizacji |
| Rekomendacja | Co użytkownik powinien zrobić |
| Proponowany zapis | Opcjonalny tekst do wstawienia |
| Wersja | Lista, reguła i stan prawny użyty do wyniku |
| Decyzja użytkownika | Zaakceptowano, zignorowano, oznaczono do przeglądu |

## Formularz kontekstu AI Act

Ocena pod kątem AI Act nie może wynikać wyłącznie z treści dokumentu, dlatego przed uruchomieniem listy wtyczka zadaje sześć krótkich pytań:

1. Jaki jest cel użycia AI?
2. Kto używa systemu: firma prywatna, urząd, pracodawca, dostawca?
3. Czy wynik AI może wpływać na osobę fizyczną?
4. Czy użycie dotyczy HR, edukacji, zdrowia, finansów, administracji lub bezpieczeństwa?
5. Czy użytkownik używa zewnętrznego, zatwierdzonego narzędzia AI?
6. Czy dokument zawiera dane osobowe, dane szczególnej kategorii lub tajemnicę przedsiębiorstwa?

Wynik nie brzmi „zgodne” ani „niezgodne z AI Act”. Składa się z czterech części: listy ryzyk, pytań wymagających decyzji, wymaganych działań oraz elementów poza zakresem automatycznej analizy.

## Zakres analizowanego dokumentu

Dane osobowe mogą zostać w metadanych, komentarzach albo historii zmian, nawet gdy zniknęły z widocznej treści, więc zakres analizy jest opisany jawnie. Poniższy podział jest przyjęty; test wykonalności potwierdzi go technicznie.

| Element dokumentu | Status | Uwagi |
| --- | --- | --- |
| Treść główna | MVP |  |
| Tabele | MVP |  |
| Nagłówki i stopki | MVP |  |
| Przypisy | MVP |  |
| Komentarze | MVP | Odczyt i wykrywanie danych |
| Linki | MVP | Adresy w hiperłączach |
| Metadane dokumentu | MVP | Autor, firma i podobne właściwości |
| Śledzone zmiany | Później | W MVP ostrzeżenie, że dokument je zawiera |
| Tekst w polach tekstowych | Później | W MVP ostrzeżenie |
| Tekst ukryty | Później | W MVP ostrzeżenie |
| Załączniki osadzone w pliku | Poza zakresem | Ostrzeżenie, że nie zostały sprawdzone |

## Podział pracy między Worda a serwer

Panel wtyczki to przeglądarka osadzona w Wordzie, więc wszystko, co jest regułą, wykonuje się lokalnie i od razu. Serwer dostaje tylko te fragmenty, których znaczenie trzeba ocenić, dzięki czemu sprawdzenie jest szybsze i tańsze.

| Zadanie | Gdzie | Dlaczego |
| --- | --- | --- |
| Wykrycie danych osobowych i zamiana na etykiety | Word | Identyfikatory zostają na komputerze |
| Sprawdzenie, czy wymagany element występuje (słowa kluczowe, wzorce, odwołania do artykułów, wymagane sekcje) | Word | Reguła działa w ułamku sekundy |
| Komentarze, raport PDF, pamięć podręczna list | Word | Nie wymagają serwera |
| Ocena, czy znaleziony zapis faktycznie spełnia wymóg | Serwer | Wymaga modelu językowego |
| Wzorcowe zapisy i kryteria oceny | Serwer | To płatna wartość, której nie można wydać klientowi w pliku |
| Licencja, limity, licznik sprawdzeń | Serwer | Wszystko, co lokalne, da się obejść |

Punkt listy kontrolnej łączy oba tory. Radca prawny redaguje go w YAML, a do Worda trafia skompilowany, wersjonowany JSON zawierający tylko reguły wykrywania.

```yaml
id: RODO-28-3-a
pytanie: Przetwarzanie wyłącznie na udokumentowane polecenie
podstawa: art. 28 ust. 3 lit. a RODO
waga: krytyczny
lokalnie:
  szukaj: ["udokumentowane polecenie", "na polecenie administratora"]
  gdy_brak: krytyczny
serwer: gdy_znaleziono   # model ocenia treść zapisu
```

Reguła lokalna stwierdza obecność zapisu, a nie jego jakość. Punkt znaleziony lokalnie ma więc status „znaleziono, nie oceniono”, dopóki nie przejdzie przez serwer.

## Architektura i technologia

System składa się z cienkiej wtyczki, jednego backendu i panelu redakcyjnego dla radcy. Wtyczka jest aplikacją webową osadzoną w Wordzie, więc aktualizacje trafiają do wszystkich bez reinstalacji.

*Diagram: Wtyczka jest cienka: wiedza prawna i licencje leżą na serwerze (architektura · 11 elementów, 4 strefy)*

Komputer użytkownika\
Backend w UE (Supabase)\
Usługi i źródła zewnętrzne\
Redakcja ISKT\
tekst z etykietami\
fragmenty do oceny\
nowe wersje aktów\
wersja listy\
Dokument Worda · Podświetlenia, a po decyzji · komentarze i śledzone zmiany\
Panel wtyczki · Office.js, React, Fluent UI, · jeden przycisk, bez promptów\
Silnik lokalny · Wykrywanie danych osobowych, · reguły list z pliku JSON\
Baza Postgres · Organizacje, licencje, listy, · przepisy, zużycie, pgvector\
API sprawdzeń · Funkcje serwerowe: licencja, · limit i ocena punktów listy\
Logowanie i licencje · Konto Microsoft albo e-mail, · płatności zmieniają status\
Model językowy · API z przetwarzaniem w UE, · dostawca do wymiany\
Źródła prawa · ELI Sejmu, Cellar (EUR-Lex), · strony organów\
Publikacja list · Kompilacja YAML do JSON, · numer wersji, dziennik zmian\
Panel redakcyjny radcy · Kolejka zmian, edytor list, · dokumenty testowe\
Monitor prawa · Zadania cykliczne, porównanie · wersji artykuł po artykule

Dwie górne strefy to droga sprawdzenia dokumentu, dolna to utrzymanie aktualności list. Nowa wersja listy trafia do bazy wyłącznie przez panel radcy.

| Element | Wybór | Uzasadnienie |
| --- | --- | --- |
| Wtyczka | Dodatek Office (Office.js), React, Fluent UI, ujednolicony manifest | Jeden kod działa w Wordzie na Windows, Mac i w przeglądarce. |
| Wykrywanie danych osobowych | Lokalnie w panelu: reguły z sumami kontrolnymi (PESEL, NIP, REGON, IBAN), w drugiej wersji mały model NER w przeglądarce | Identyfikatory zostają na komputerze. |
| Listy we wtyczce | Skompilowany, wersjonowany JSON z regułami wykrywania, trzymany w pamięci podręcznej | Pierwszy wynik bez czekania na serwer. |
| Backend | Supabase w regionie UE: Postgres, logowanie, funkcje serwerowe | Stos znany ISKT; zabezpieczenia na poziomie wiersza izolują organizacje. |
| Baza wiedzy | Te same tabele Postgres plus wyszukiwanie wektorowe (pgvector) | Jedna baza zamiast osobnego silnika wyszukiwania. |
| Model językowy | API dostawcy z przetwarzaniem w UE, za własną warstwą pośrednią; odpowiedzi w ustalonym formacie JSON | Dostawcę można wymienić; później opcja modelu lokalnego. |
| Monitor prawa | Zadania cykliczne i kolejka w backendzie | Bez dodatkowej infrastruktury. |
| Panel redakcyjny | Aplikacja webowa dla radcy: kolejka zmian, edytor punktów w YAML, testy | Tutaj powstaje wartość produktu. |
| Logowanie i licencje | Konto Microsoft (Entra ID) albo link na e-mail, licencja na organizację | Bez haseł, wdrożenie centralne. |
| Płatności | Stripe oraz faktury roczne | Samorządy kupują na fakturę. |

Ocena przez model nie jest jednym dużym promptem. Dla każdego punktu listy system wybiera pasujące fragmenty dokumentu, a model ocenia tylko ten jeden punkt i zwraca status, cytat oraz uzasadnienie. Jeśli cytat nie występuje w dokumencie, punkt dostaje status „do weryfikacji”.

Skala nie jest problemem technicznym: wtyczka to pliki statyczne, a backend nie trzyma stanu sesji. Ryzykiem do sprawdzenia w prototypie jest wstawianie komentarzy przez API (`Range.insertComment`, zestaw WordApi 1.4), bo w czerwcu 2026 zgłoszono błąd tej metody w Wordzie w przeglądarce.

## Wiarygodność cytatów i odpowiedzi modelu

Model nie może wymyślać podstaw prawnych ani cytatów, bo jedno zmyślone ustalenie podważa zaufanie do całego raportu.

- Model otrzymuje tylko konkretne źródła przypisane do punktu.
- Podstawa prawna pochodzi z wersjonowanej bazy, a nie z odpowiedzi modelu.
- Cytat z dokumentu jest technicznie sprawdzany.
- Brak cytatu oznacza status „do weryfikacji”.
- Model nie może samodzielnie opublikować nowej reguły.
- Propozycja zapisu jest oznaczona jako wzór, a nie gotowa porada prawna.

## Baza wiedzy prawnej i listy kontrolne

Baza ma trzy warstwy, a każda zmienia się w innym tempie. Wtyczka korzysta tylko z trzeciej, dwie pierwsze służą do jej utrzymania.

| Warstwa | Co zawiera | Skąd pochodzi | Tempo zmian |
| --- | --- | --- | --- |
| Przepisy | Teksty aktów pocięte na artykuły i ustępy: RODO, AI Act, ustawa o systemach AI, ustawa o ochronie danych osobowych | EUR-Lex (Cellar), ELI Sejmu | Rzadko, zawsze z datą |
| Wytyczne | Wytyczne EROD, UODO, Komisji Europejskiej i Ministerstwa Cyfryzacji, decyzje UODO | Strony organów | Kilka razy w miesiącu |
| Listy kontrolne | Punkty kontrolne pogrupowane według typu dokumentu | Zespół ISKT i radca prawny | Po każdej istotnej zmianie w dwóch pierwszych warstwach |

Punkt kontrolny jest rekordem o stałej budowie: identyfikator, pytanie, podstawa prawna z odnośnikiem do konkretnej wersji przepisu, waga (krytyczny, istotny, zalecany), reguły lokalne, kryteria oceny dla modelu, wzorcowy zapis, daty obowiązywania oraz autor, wersja i data przeglądu.

Powiązanie punktu z konkretnym przepisem jest najważniejszą decyzją projektu. Dzięki niemu system po zmianie artykułu sam wskazuje, które punkty wymagają przeglądu. Daty obowiązywania pozwalają obsłużyć przepisy wchodzące w życie etapami, jak w AI Act.

Zakres na start to cztery akty i około dziesięciu źródeł wytycznych. Każdy kolejny obszar wchodzi jako osobny pakiet z własnym właścicielem merytorycznym.

## Jak utrzymać aktualność przepisów

Aktualność zapewnia siedmioetapowy cykl, w którym automat robi wszystko poza decyzją merytoryczną.

*Diagram: Żadna zmiana listy nie trafia do klientów bez akceptacji radcy (aktualizacja list · 7 kroków, 1 decyzja)*

tak\
wyniki niezgodne\
nie: lista bez zmian\
1\. Monitor źródeł · codziennie odpytuje · ELI, Cellar i organy\
2\. Porównanie · artykuł po artykule; · brak różnic: koniec\
3\. Analiza wpływu · których punktów list · dotyczy zmiana\
4\. Przegląd radcy · zatwierdza, poprawia · albo odrzuca\
Zatwierdza?\
5\. Testy · dokumenty wzorcowe · i celowo wadliwe\
6\. Publikacja · nowy numer wersji, · dziennik zmian\
7\. Powiadomienie · panel i e-mail: · sprawdź ponownie

Lista, która nie przejdzie testów, wraca do radcy, a odrzucona propozycja niczego nie zmienia u klientów.

- **Źródła monitora.** Polskie akty: [ELI API Sejmu](https://api.sejm.gov.pl/eli_pl.html), które zwraca metadane aktu razem z listą aktów zmienionych. Akty unijne: [kanały RSS i Atom repozytorium Cellar](https://op.europa.eu/en/web/cellar/cellar-data/rss-and-atom-feeds) oraz zapytania SPARQL o wersje skonsolidowane. Wytyczne organów: RSS tam, gdzie jest, w pozostałych przypadkach wykrywanie zmian na stronie.
- **Analiza wpływu.** System wybiera punkty powiązane ze zmienionym przepisem, a model przygotowuje streszczenie zmiany i propozycję nowego brzmienia.
- **Publikacja.** Wcześniejsze raporty zachowują wersję listy, na której powstały.
- **Powiadomienie.** Klient widzi komunikat w rodzaju „W liście Umowa powierzenia zmieniły się 2 punkty, sprawdź dokumenty ponownie”.

Kosztem stałym jest czas radcy. Szacunek do potwierdzenia: kilka godzin miesięcznie w spokojnym okresie, wyraźnie więcej przy dużej nowelizacji. Jedna rzecz nie wchodzi do produktu na żadnym etapie: zmiana listy przez AI bez zatwierdzenia przez człowieka.

## Jakość detekcji i testy

Jakość produktu jest mierzona, bo bez wskaźników nie wiadomo, czy model pomaga, czy tylko tworzy pracę do ręcznego sprawdzenia.

Każdy pakiet list ma własny zestaw testowy:

- dokumenty prawidłowe,
- dokumenty z celowymi brakami,
- dokumenty graniczne,
- dokumenty z błędnymi lub mylącymi zapisami,
- oczekiwany wynik dla każdego punktu,
- testy regresji przed publikacją nowej wersji.

Wartości docelowe wskaźników zostaną ustalone po pierwszych testach na prawdziwych dokumentach.

| Obszar | Wskaźnik |
| --- | --- |
| Wykrywanie danych | Precyzja wykrywania danych |
| Trafność | Liczba fałszywych alarmów |
| Trafność | Liczba przeoczonych elementów |
| Trafność | Liczba wyników oznaczonych „do weryfikacji” |
| Użyteczność | Odsetek sugestii zaakceptowanych przez użytkownika |
| Szybkość | Czas do pierwszego wyniku |
| Szybkość | Czas pełnej analizy |
| Koszt | Koszt jednej analizy |

## Logowanie i licencje

Microsoft potwierdza tylko tożsamość użytkownika, a o dostępie decyduje serwer ISKT. Wszystko, co działa lokalnie w Wordzie, da się obejść, więc blokady siedzą tam, gdzie jest płatna wartość.

*Diagram: O dostępie decyduje serwer przy każdym wywołaniu (logowanie i kontrola licencji · 4 uczestników, 6 kroków)*

Wtyczka w Wordzie\
Microsoft Entra ID\
Serwer licencji\
Stripe\
1\. logowanie Microsoftem\
2\. podpisany token\
3\. token do serwera\
4\. plan, pakiety, limit\
5\. fragmenty do oceny\
licencja i limit\
6\. wynik albo odmowa\
webhook: status płatności

Serwer sprawdza licencję i limit przed każdą oceną, niezależnie od tego, co pokazuje wtyczka. Stripe zmienia status licencji sam, po każdej udanej lub nieudanej płatności.

Logowanie wymaga jednej rejestracji aplikacji we własnym katalogu Entra, jako wielodostępnej. Token zawiera cztery informacje: identyfikator użytkownika, identyfikator organizacji, imię i nazwisko oraz e-mail. Identyfikator organizacji serwer przypisuje do licencji. Kto ma Worda bez konta służbowego, loguje się linkiem wysłanym na e-mail.

Licencje opierają się na czterech tabelach: organizacje, użytkownicy, licencje (plan, pakiety list, liczba stanowisk, status, ważna do) i zużycie (liczba sprawdzeń w okresie).

*Diagram: Wygasła licencja cofa do trybu darmowego, a nie blokuje (stany licencji · 4 stany, 6 przejść)*

opłacono\
płatność nieudana\
koniec karencji\
opłacono\
odnowienie\
koniec okresu próbnego bez opłaty\
Próbna · pełny dostęp, · limit sprawdzeń\
Aktywna · dostęp według planu, · data odnowienia\
Zaległa płatność · baner, pełny dostęp · przez 7–14 dni\
Wygasła · wraca tryb darmowy · z limitem sprawdzeń

Tryb darmowy zamiast twardej blokady jest celowy: użytkownik zostaje w produkcie. Piąty stan, zablokowana, ustawia ręcznie administrator ISKT i oznacza brak dostępu.

| Stan | Co widzi użytkownik | Dostęp |
| --- | --- | --- |
| Próbna | Licznik dni do końca | Pełny, z limitem sprawdzeń |
| Aktywna | Plan i data odnowienia | Pełny według planu |
| Zaległa płatność | Baner z prośbą o uregulowanie | Pełny przez okres karencji, np. 7–14 dni |
| Wygasła | Informacja i przycisk odnowienia | Tryb darmowy: anonimizacja i kilka sprawdzeń |
| Zablokowana | Komunikat o kontakcie | Brak |

Po stronie klienta kontrolę dają trzy mechanizmy:

- **Stanowiska.** Administrator organizacji zaprasza osoby albo każdy z tej samej organizacji Microsoft dołącza automatycznie, aż skończą się stanowiska.
- **„Moje konto” w panelu wtyczki.** Plan, ważność, zużycie i lista stanowisk, a dla płacących kartą przejście do portalu klienta Stripe.
- **Limity.** Licznik sprawdzeń prowadzi serwer, a po przekroczeniu proponuje wyższy plan zamiast blokady.

Klientom kupującym na fakturę datę „ważna do” ustawia się ręcznie w panelu administracyjnym, bez Stripe. Uprawnienia są pamiętane we wtyczce na krótko, np. 24 godziny, żeby chwilowa awaria sieci nie odcinała płacącego klienta.

## Role i ustawienia organizacji

System rozróżnia pięć ról, a administrator platformy nie ma dostępu do treści dokumentów.

| Rola | Uprawnienia |
| --- | --- |
| Użytkownik | Analizuje dokumenty, tworzy raporty, akceptuje sugestie |
| Administrator organizacji | Zarządza licencjami, użytkownikami i politykami firmy |
| IOD / compliance officer | Widzi raporty, tworzy zasady organizacyjne |
| Ekspert merytoryczny | Tworzy i zatwierdza pakiety list |
| Administrator Redacty | Zarządza platformą, bez dostępu do treści dokumentów |

Do rozstrzygnięcia pozostaje, które ustawienia dostaje organizacja:

- [ ] Wyłączenie użycia zewnętrznego AI
- [ ] Wymuszenie konkretnego pakietu list
- [ ] Własne reguły organizacji
- [ ] Blokada pomijania wyników krytycznych
- [ ] Własny okres retencji raportów

## Prywatność i bezpieczeństwo danych

Bezpośrednie identyfikatory są pseudonimizowane lokalnie. Tekst przekazywany do usługi oceny może nadal zawierać dane osobowe, informacje pośrednio identyfikujące lub tajemnicę przedsiębiorstwa.

*Diagram: Pełna treść i mapa pseudonimów zostają na komputerze użytkownika (przepływ danych · 3 strefy, 8 elementów)*

Komputer użytkownika\
Serwer ISKT w UE\
Podmioty przetwarzające\
Dokument Worda · pełna treść zostaje · na komputerze\
Mapa pseudonimów · kto kryje się pod etykietą; · nie jest wysyłana\
Raport PDF · powstaje lokalnie\
Fragmenty do oceny · z pseudonimami, przetwarzane · bez zapisywania\
Konta i licencje · użytkownik, organizacja, · plan, zużycie\
Metadane sprawdzeń · kto, kiedy, lista i wersja, · wynik każdego punktu\
Dostawca modelu · fragmenty z pseudonimami, · bez trenowania na danych\
Entra ID i Stripe · tożsamość użytkownika, · status płatności

Serwer nie przechowuje treści dokumentów klienta. Zapisuje tylko metadane sprawdzenia: kto, kiedy, która lista i wersja, wynik każdego punktu.

- **Pseudonimizacja to nie anonimizacja.** Ogranicza ryzyko, ale dane, które można połączyć z osobą przez dodatkowe informacje, nadal podlegają RODO ([EROD](https://www.edpb.europa.eu/topics/ai-and-technology/anonymisation-pseudonymisation_en)).
- **Wykrywanie nie jest stuprocentowe.** Dlatego użytkownik zatwierdza listę wykrytych danych przed wysyłką.
- **Logowanie Microsoftem nie daje dostępu do danych klienta.** Aplikacja nie prosi o dostęp do plików, poczty ani katalogu organizacji.
- **Wtyczka sama jest systemem AI.** Informuje, że wynik generuje AI, i nie podejmuje decyzji za użytkownika. Klasyfikację według AI Act potwierdza radca prawny przed startem.
- **Dziennik zdarzeń bez treści dokumentów.** Każde sprawdzenie i każda zmiana listy ma ślad z datą i autorem.

Podmioty przetwarzające znane na dziś to Supabase (baza i funkcje serwerowe w regionie UE), dostawca modelu językowego, Microsoft (logowanie) i Stripe (płatności). Dostawca modelu i pozostałe regiony są do ustalenia.

Przed wdrożeniem produkcyjnym model bezpieczeństwa wymaga jedenastu opracowań:

- [ ] Lista wszystkich podmiotów przetwarzających dane (subprocesorów)
- [ ] Regiony przetwarzania i przechowywania
- [ ] Okresy retencji
- [ ] Zasady usuwania danych
- [ ] Opis szyfrowania
- [ ] Zasady dostępu pracowników
- [ ] Polityka logów bez treści dokumentów
- [ ] Procedura obsługi incydentu
- [ ] Procedura eksportu i usunięcia danych klienta
- [ ] Ocena skutków dla ochrony danych (DPIA)
- [ ] Umowa powierzenia (DPA) z klientem i z dostawcami

## Wymagania niefunkcjonalne

Trzy cele mają już wartości, pozostałe wymagają decyzji przed prototypem.

| Wymaganie | Cel |
| --- | --- |
| Pierwszy wynik lokalny | Do 2 sekund |
| Pełna analiza standardowego dokumentu | Do 60 sekund |
| Dostępność API | Np. 99,5% miesięcznie |
| Obsługiwane platformy Worda w MVP | Do ustalenia: Windows, Mac, przeglądarka |
| Maksymalny rozmiar dokumentu | Do ustalenia |
| Zachowanie przy utracie internetu | Reguły lokalne działają, ocena serwerowa czeka; szczegóły do ustalenia |
| Limit czasu odpowiedzi modelu | Do ustalenia |
| Ponawianie bez dublowania analiz | Wymagane, sposób do ustalenia |
| Kopie zapasowe i odtwarzanie po awarii | Do ustalenia |
| Monitorowanie błędów | Do ustalenia |
| Wsparcie techniczne i czasy odpowiedzi | Do ustalenia |

Najważniejsza jest decyzja, czy Word w przeglądarce wchodzi do MVP. Obsługa komentarzy i części elementów dokumentu różni się między Wordem na Windows, na Macu i w przeglądarce, więc brak wsparcia trzeba jasno komunikować.

## Etapy rozwoju

Produkt rośnie w czterech etapach, a przejście do kolejnego wymaga spełnienia bramki. Poza pierwszym etapem terminy nie są jeszcze ustalone.

*Diagram: Etapy rozwoju (mapa drogowa · 4 etapy, 3 bramki)*

1\. Walidacja · 4–6 tygodni, bez kodu · listy testowane · ręcznie na realnych · dokumentach, · strona i film demo\
2\. MVP · trzy listy kontrolne · umowa powierzenia · klauzula informacyjna · polityka AI · komentarze i raport\
3\. Rozszerzenie · kolejne pakiety · własne listy klienta · Dostępność, ESG · model NER lokalnie · propozycje zmian list\
4\. Platforma · marketplace list · pakiety zewnętrznych · ekspertów, · standard jakości ISKT\
Bramka 3 · pakiet ma właściciela i testy

| W pierwszej wersji (MVP) | Odłożone |
| --- | --- |
| Wtyczka z jednym przyciskiem | Marketplace i edytor list klienta |
| Trzy listy: umowa powierzenia, klauzula informacyjna, polityka korzystania z AI | Excel, Outlook, PowerPoint |
| Reguły dla PESEL, NIP, e-maila i telefonu oraz ręczne zaznaczanie nazwisk | Model NER w przeglądarce |
| Komentarze w dokumencie i raport PDF | Model lokalny dla klientów wymagających suwerenności |
| Logowanie, licencje i limity po stronie serwera | Portal klienta Stripe i automatyczne dołączanie stanowisk |
| Panel radcy z ręcznym wprowadzaniem zmian | Automatyczne propozycje zmian punktów |
| Monitor ELI i Cellar jako e-mail do radcy | Monitoring stron organów |

### Kryteria sukcesu u pierwszych klientów

Wdrożenie u pierwszych klientów ocenia pięć kryteriów:

- co najmniej 60% użytkowników wykonało więcej niż jedną analizę,
- co najmniej 50% sugestii zostało zaakceptowanych albo świadomie oznaczonych do przeglądu,
- czas ręcznego przeglądu dokumentu spadł,
- ekspert prawny uznaje raport za użyteczny,
- żaden klient nie rezygnuje z powodu zbyt wielu fałszywych alarmów.

### Priorytety przed kodowaniem

1. Trzy listy kontrolne i ich zestawy testowe.
2. Właściciel merytoryczny: radca prawny lub IOD.
3. Precyzyjny zakres MVP dla Worda.
4. Test wykonalności: odczyt dokumentu, podświetlenie, komentarz i śledzone zmiany.
5. Dostawca modelu, DPA i region przetwarzania.
6. Polityka danych i komunikacja ograniczeń produktu.

Pełny panel redakcyjny, monitoring zmian prawa, Stripe, marketplace list i kolejne pakiety regulacyjne powstają dopiero po tych krokach.

## Dokumenty wymagane przed sprzedażą

Przed pierwszym klientem musi istnieć trzynaście dokumentów:

- [ ] Regulamin
- [ ] Polityka prywatności
- [ ] Umowa powierzenia danych
- [ ] Lista subprocesorów
- [ ] Opis środków technicznych i organizacyjnych
- [ ] Polityka retencji danych
- [ ] Dokumentacja bezpieczeństwa
- [ ] Procedura incydentowa
- [ ] Wzór umowy B2B
- [ ] Opis ograniczeń produktu
- [ ] Zasady wsparcia i SLA
- [ ] Metodologia działania list kontrolnych
- [ ] Rejestr zmian w listach

## Ryzyka i otwarte decyzje

Największym ryzykiem wewnętrznym jest jakość merytoryczna list.

| Ryzyko | Odpowiedź |
| --- | --- |
| Jakość spada z każdą nową listą | Każdy pakiet ma właściciela, każda lista zestaw dokumentów testowych |
| Model zmyśla ustalenia | Ocena punkt po punkcie, weryfikacja cytatu w dokumencie, status „do weryfikacji” |
| Błąd wstawiania komentarzy w Wordzie w przeglądarce | Wyniki w panelu z przejściem do miejsca w tekście |
| Organizacja blokuje samodzielne zgody użytkowników | Jednorazowe zatwierdzenie przez administratora przy instalacji centralnej |
| Stripe nie wystawia faktur w KSeF | Program fakturowy podłączony do płatności, do sprawdzenia przed startem |
| Wynik potraktowany jak porada prawna | Stałe zastrzeżenie i stopka z wersją listy oraz stanem prawnym |

Decyzje do podjęcia przed prototypem:

- [ ] Dostawca modelu językowego i region przetwarzania
- [ ] Właściciel merytoryczny list i liczba godzin radcy miesięcznie
- [ ] Klasyfikacja wtyczki według AI Act i treść zastrzeżeń
- [ ] Czy Word w przeglądarce jest w zakresie pierwszej wersji
- [ ] Czy pierwsza wersja sprawdza także dokumenty po angielsku
- [ ] Sposób logowania w dodatku (MSAL, nested app authentication) potwierdzony w dokumentacji Microsoftu
- [ ] Program fakturowy zgodny z KSeF
- [x] Nazwa produktu: Redacta (zdecydowano 21 grudnia 2026)

## Źródła

Źródła otwarte podczas przeglądu z 7 grudnia 2026; nie były ponownie weryfikowane 21 grudnia.

- [ELI API Sejmu – dokumentacja](https://api.sejm.gov.pl/eli_pl.html)
- [Cellar – kanały RSS i Atom](https://op.europa.eu/en/web/cellar/cellar-data/rss-and-atom-feeds)
- [EUR-Lex – ponowne wykorzystanie danych](https://eur-lex.europa.eu/content/help/data-reuse/reuse-contents-eurlex-details.html)
- [Microsoft – ujednolicony manifest dla dodatków Office](https://devblogs.microsoft.com/microsoft365dev/unified-manifest-for-office-add-ins-now-ga/)
- [Microsoft Q&A – błąd insertComment w Wordzie w przeglądarce](https://learn.microsoft.com/en-us/answers/questions/5909705/word-online-insertcomment-api-error-notallowed)

* [EROD – anonimizacja i pseudonimizacja](https://www.edpb.europa.eu/topics/ai-and-technology/anonymisation-pseudonymisation_en), źródło dodane 21 grudnia 2026
