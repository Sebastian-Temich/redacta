# ADR-011: Rodzaj listy, sygnały i rozpoznawanie dokumentu

Status: proponowana
Data: 2026-12-30

## Kontekst

Przegląd ogólny ma działać dla każdego dokumentu i w każdej licencji (W-18), a ekspert ISKT ma go utrzymywać jak inne listy i sam uczyć Redactę nowych rodzajów dokumentów (W-19). Dziś lista ma jeden kształt, a schemat w `packages/kontrakt` i starszy panel odrzucają nieznane pola. Rodzaj „umowa powierzenia” jest wpisany na stałe w panelu.

## Decyzja

**Dane**

- `redacta.listy.rodzaj`: `szczegolowa` (domyślnie) albo `ogolna`. Częściowy indeks unikalny pozwala na jedną `ogolna`.
- Treść listy ogólnej ma `sygnaly`: `dane`, `przetwarzanie` i `ai`, każdy z minimalną liczbą różnych fraz i listą fraz. Sygnał `zawsze` jest spełniony bez fraz i nie jest zapisywany. Punkt ma `rodzaj` (`informacja`, `sygnal`) i `sygnal`, czyli kiedy go pokazywać (`zawsze`, `dane`, `przetwarzanie`, `ai`). Kształt jak w `docs/00-intake/zrodla/sprawdz-dokument/zasady-przyklad.json`.
- Treść listy szczegółowej może mieć `rozpoznanie` (`tytul`, `tresc`) i `zastepuje` (identyfikatory punktów ogólnych).
- Waga `krytyczna` w liście ogólnej jest odrzucana w panelu, API i bazie.
- Wyniki testów listy ogólnej to `pokazany` albo `ukryty`, a szczegółowej jak dotąd `jest` albo `brak`.
- `umowy_testowe.oczekiwany_rodzaj`: `pewna`, `mozliwa`, `brak` albo pusty. Listy z frazami rozpoznania nie da się opublikować, gdy pole jest puste albo rozpoznanie jest inne.

**Rozpoznanie w silniku**

- `pewna`: fraza z tytułu w pierwszych 10 niepustych akapitach, w akapicie do 200 znaków, który zaczyna się od tej frazy (po numerze i znakach przestankowych). Frazy z tytułu są w mianowniku i bez gwiazdek, więc „Aneks do umowy…” i „Strony zawrą umowę…” nie dają pewności.
- `mozliwa`: co najmniej 3 różne frazy z treści albo fraza z tytułu w innym miejscu dokumentu.
- Progi są stałymi silnika, nie polami listy. Gdy kilka list jest `pewna`, wygrywa ta, której fraza jest wcześniej; remis daje `mozliwa`.
- Panel sam zaznacza „Szczegółowo” tylko przy `pewna`.

**Pokazywanie punktów**

- Punkt dotyczy dokumentu, gdy jego sygnał jest spełniony i nie zastępuje go wybrana lista szczegółowa.
- Do wyniku i zapisu trafiają punkty `informacja`, które dotyczą dokumentu (`jest` albo `brak`), i punkty `sygnal`, które go dotyczą i mają stan `jest`.
- Stany silnika się nie zmieniają. Test listy ogólnej porównuje, czy punkt jest pokazany, czy ukryty.

**API i zgodność wersji**

- Nowy panel pyta o `/api/listy?wersja=2`. Dostaje `rodzaj`, sygnały, rozpoznanie i `zastepuje`.
- Bez parametru API oddaje dotychczasowy kształt i tylko listy szczegółowe, więc karta otwarta przed aktualizacją działa dalej.
- Warunki spełnienia, wzory i przepisy nadal nie trafiają do reguł (ADR-006). Nowe pola są dopisywane do reguł z nazwy.
- Przegląd ogólny dostaje każdy, komu API oddaje dziś listy z licencji, także po jej wygaśnięciu na zasadach z W-04 (wynik na komputerze, bez wzorów, zapisu i historii). Nie jest częścią licencji: nie da się go w niej zaznaczyć i nie widać go w wyborze list licencji.

**Granica danych**

- Tekst dokumentu, tytuł, znalezione fragmenty, spełnione sygnały i rozpoznany rodzaj zostają na komputerze. Nie trafiają do żądań, adresów ani logów panelu i API.
- W zapisie sprawdzenia na serwer idą tylko: identyfikator sprawdzenia, identyfikator i wersja użytej listy, zakres, skrót dokumentu, identyfikatory punktów ze stanem i grupa. Schemat zapisu odrzuca każde inne pole. Zapis decyzji przy punkcie się nie zmienia.
- Wybór listy szczegółowej jest widoczny z zapisu. To decyzja użytkownika, a nie osobna informacja o rozpoznaniu.

**Ochrona treści (rozwinięcie ADR-004)**

- Prawdziwa treść przeglądu żyje tylko w bazie. Plik do wczytania leży poza repozytorium, a polecenie odmawia pliku z katalogu repozytorium.
- Błąd wczytania podaje miejsce i kod, bez treści. Testy, zrzuty i raporty używają zmyślonych punktów.

**Jak nazywamy wynik**

- `informacja` ze stanem `brak`: „Nie znaleźliśmy informacji”. `sygnal` ze stanem `jest`: „Zwróć uwagę”. Interfejs i raport nie mówią o zgodności z prawem, a test przeszukuje ich teksty (W-18/K8).

Minimalne dowody: pgTAP odmowy drugiej listy ogólnej i wagi krytycznej, przejście ze starych danych bez zmiany treści wersji, test starego i nowego kształtu odpowiedzi, testy silnika na zmyślonych dokumentach, test ruchu sieciowego i logów ze zdaniem kontrolnym w treści i w tytule (W-18/K10), odmowa zapisu z nieznanym polem.

## Rozważane opcje

1. Rodzaj listy i opcjonalne pola w treści (wybrana): szkice, wersje, testy i publikacja działają bez drugiej ścieżki.
2. Osobna tabela przeglądu ogólnego: druga redakcja, drugie testy i druga publikacja.
3. Sygnały i frazy na stałe w kodzie: każda nowa lista wymaga programisty, wbrew W-19.

## Konsekwencje

Nową listę, na przykład umowę najmu, ekspert dodaje bez zmiany kodu. Rozpoznanie po frazach myli się przy nietypowych tytułach, dlatego użytkownik zawsze może zmienić wybór. Odpowiedź w starym kształcie usuniemy dopiero w kolejnym wydaniu.
