# ADR-006: Silnik reguł i rozpoznanie tego samego dokumentu

Status: proponowana
Data: 2026-12-26

## Kontekst

Wynik ma być gotowy do 2 sekund, bez wysyłania tekstu, i tak samo działać w panelu oraz w testach list. Po ponownym otwarciu panel ma pokazać poprzednie decyzje, ale odczyt nie może zmieniać dokumentu (W-07, W-08).

## Decyzja

- `packages/silnik` to czysty TypeScript bez zależności od Worda, sieci i czasu systemowego.
- Punkt jest obecny, gdy pasuje co najmniej jedna fraza. Dopasowanie: całe słowa, ta sama kolejność, jeden akapit, po ujednoliceniu wielkości liter, spacji, myślników i cudzysłowów. Gwiazdka na końcu słowa oznacza dowolną końcówkę.
- Dopasowanie nie buduje wyrażeń regularnych z fraz, więc fraza nie może zawiesić panelu.
- Dokument rozpoznaje skrót HMAC-SHA-256 ujednoliconego tekstu z kluczem organizacji. Po wstawieniu lub cofnięciu zapisu panel aktualizuje skrót w sprawdzeniu.
- Serwer dostaje skrót, wersję listy, statusy i decyzje. Tekst, cytaty i nazwa pliku zostają w pamięci panelu.
- Decyzje mają identyfikator nadany w panelu, więc ponowienie po powrocie sieci zapisuje je raz.

## Rozważane opcje

- Identyfikator zapisany w dokumencie: rozpoznaje go po edycji, ale zmienia plik przy samym odczycie.
- Zwykły skrót bez klucza: pozwala porównać dokumenty między klientami.
- Rozpoznawanie odmiany słownikiem: większe i mniej przewidywalne; na start wystarcza gwiazdka.

## Konsekwencje

- Po ręcznej edycji poza Redactą dokument jest traktowany jak nowy, a panel proponuje ponowne sprawdzenie.
- Jakość wyniku zależy od fraz na liście, dlatego publikacja wymaga testów na umowach.

Minimalne dowody w zadaniach:

- testy kryteriów W-08/K1, K7, K8 i K9;
- pomiar 180 000 znaków i pełnej listy do 2 sekund;
- nagranie ruchu ze zdaniem kontrolnym od odczytu do raportu: zdania i nazwy pliku nie ma.
