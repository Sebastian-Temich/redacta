# ADR-012: Jedno sprawdzenie z dwiema listami

Status: proponowana
Data: 2026-12-30

## Kontekst

Jedno kliknięcie „Sprawdź” może użyć dwóch list, a ma być jednym sprawdzeniem w historii, na koncie i w demo (W-18 R9). Tabela `sprawdzenia` ma jedną wersję listy na wiersz, historia zwraca pierwszy pasujący zapis, konto liczy wiersze, a demo rejestruje użycie po identyfikatorze sprawdzenia (ADR-008).

## Decyzja

- `redacta.sprawdzenia.grupa_id`: opcjonalny uuid bez wartości domyślnej. Jedna lista to jeden wiersz, a dwie listy to dwa wiersze z tą samą grupą. Bez grupy zostają tylko dane sprzed zmiany i zapisy starszego panelu.
- Nowy panel zawsze wysyła grupę, także przy jednej liście. Nadaje jej identyfikator przy „Sprawdź”, tym samym zgłasza start demo i wysyła osobny zapis dla każdej listy. Kolejka ponawia każdy zapis osobno, a powtórka tego samego identyfikatora sprawdzenia niczego nie dubluje.
- Grupa należy do jednej osoby i jednostki, ma najwyżej jedną listę ogólną i jedną szczegółową. Inny zapis z tą samą grupą dostaje odmowę.
- Demo: start zgłasza identyfikator grupy, a oba zapisy należą do tego jednego użycia. Zapis bez startu rejestruje użycie grupy raz.
- Decyzja, która zmienia tekst dokumentu, na przykład „Wstaw zapis”, aktualizuje skrót dokumentu we wszystkich zapisach grupy tej osoby w jednej transakcji. Historia po ponownym otwarciu znajduje więc obie części. Zapis bez grupy działa jak dotąd.
- Zapis drugiej części, który czekał w kolejce, gdy tekst się zmienił, dostaje nowszy skrót grupy.
- Konto liczy różne grupy, a wiersz bez grupy jako osobne sprawdzenie. Historia zwraca 50 ostatnich sprawdzeń liczonych tak samo.
- `/api/sprawdzenia?wersja=2` oddaje zapisy z grupą. Bez parametru zostaje dotychczasowy kształt i tylko listy szczegółowe.
- Funkcja zapisu z grupą ma własną nazwę, bez przeciążania. Dotychczasowa działa jak dziś.
- Zapis bez punktów nie jest wysyłany. Tak jest, gdy żaden punkt nie dotyczy dokumentu albo dotyczą go tylko „Zwróć uwagę” i żadnego nie znaleźliśmy. Takie sprawdzenie nie ma wpisu w historii. Dokument ze znalezionymi informacjami ma zapis. Start demo zostaje zużyty.

Minimalne dowody: pgTAP grupy jednej osoby, odmowa cudzej grupy i drugiej listy tego samego rodzaju, ponowne otwarcie dokumentu po wstawieniu zapisu pokazuje obie części (pgTAP i E2E), jedno użycie demo przy dwóch równoczesnych zapisach, licznik konta i historia na danych sprzed zmiany.

## Rozważane opcje

1. Dwa wiersze z grupą (wybrana): wyniki, decyzje i wersje list zostają bez zmian.
2. Jeden wiersz z dwiema wersjami: zmiana kluczy wyników i decyzji oraz przepisanie danych.
3. Dwa niezależne sprawdzenia: podwójne liczenie w demo i na koncie.

## Konsekwencje

Zmiana tylko dodaje kolumnę i funkcje. Gdy uda się zapis jednej listy, a drugi czeka w kolejce, historia pokaże na razie jedną część. Raport łączy obie części na komputerze użytkownika.
