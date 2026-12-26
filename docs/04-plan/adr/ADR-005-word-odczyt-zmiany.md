# ADR-005: Odczyt i zmiany dokumentu w Wordzie

Status: proponowana
Data: 2026-12-26

## Kontekst

Redacta ma przeczytać cały dokument, wskazać miejsce, wstawić śledzoną zmianę i ją cofnąć. Zachowanie Worda na Macu trzeba potwierdzić, zanim powstaną ekrany (W-01, W-07, W-11).

## Decyzja

- Klasyczny manifest XML wymaga tylko WordApi 1.1, żeby panel uruchomił się także w starszym Wordzie. Redacta potrzebuje WordApi 1.6, czyli Worda na Maca od 16.76, i sprawdza to przy starcie przez `Office.context.requirements.isSetSupported`, przed logowaniem i przed użyciem nowszych funkcji. Gdy zestawu brakuje, panel pokazuje ekran „Za stary Word”.
- Tekst i położenia czyta Office.js. Pakiet .docx, pobrany przez Office.js i rozpakowany w panelu przez fflate, służy do wykrycia śledzonych zmian, pól tekstowych, ukrytego tekstu, załączników i metadanych.
- Limity rozpakowania chronią panel przed plikiem o nadmiernym rozmiarze.
- Wstawienie zapamiętuje tryb śledzenia, włącza go, wstawia zapis i przywraca tryb także po błędzie. „Cofnij” odrzuca wyłącznie zmianę wstawioną przez Redactę.
- Podkreślenia są dodatkiem (WordApi 1.7 i subskrypcja). Bez nich działa przejście do miejsca w tekście.
- Wszystkie wywołania Worda są za jednym interfejsem w `apps/panel/src/word/`. Testy używają jego atrapy.
- Zadanie W-01 wypełnia tabelę wyników. Po niej ten ADR dostaje potwierdzone sposoby albo zamienniki, a właściciel decyduje: dalej, zmiana zakresu albo stop.

## Rozważane opcje

- Sam odczyt .docx: pewne wykrywanie, ale trudne wskazanie miejsca w otwartym dokumencie.
- Sam Office.js: nie pokazuje wszystkich pominiętych części.
- VSTO: nie działa na Macu.

## Konsekwencje

- Windows, przeglądarka i Office 2024 zostają niesprawdzone i nie wolno obiecywać ich obsługi.
- Prawdziwego Worda sprawdza człowiek; CI używa atrapy.

Minimalne dowody w zadaniach:

- tabela W-01 z wersją Worda i systemu, czasem odczytu 60 stron i wynikiem każdej czynności;
- test na pliku z tabelą, stopką, przypisem i komentarzem oraz z każdą pomijaną częścią;
- test atrapy: przywrócenie trybu śledzenia po sukcesie i po błędzie, jedno wstawienie po podwójnym kliknięciu;
- test uszkodzonego i zbyt dużego pakietu .docx;
- test manifestu: wymaganie nie wyższe niż WordApi 1.1; test atrapy bez WordApi 1.6: ekran „Za stary Word” i żadnego wywołania nowszych funkcji (W-03/K6).
