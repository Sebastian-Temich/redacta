# Specyfikacja: nowy wygląd, typy klientów, demo i zapisy na start

Zlecenie: `docs/00-intake/zrodlo.md`. Zlecono (UTC): 2026-12-30T01:03Z.

## Cel i kontekst

Redacta działa lokalnie od konta do raportu PDF ([specyfikacja poprzedniego cyklu](../cykle/M1/00-intake/specyfikacja.md)). Ma jednak surowy wygląd, nie rozróżnia osób indywidualnych od organizacji, a ISKT nie widzi, że ktoś się zarejestrował i czeka.

Po tym zleceniu wszystkie części Redacty wyglądają jak jeden produkt. Osoba indywidualna próbuje Redacty od razu po potwierdzeniu e-maila, organizacja po zatwierdzeniu przez ISKT, a zainteresowani mogą zapisać się na wiadomość o starcie.

Zasady z kart poprzedniego cyklu obowiązują, o ile nowa karta ich nie zmienia.

## Użytkownicy

| Grupa | Potrzeba | Uprawnienia |
|---|---|---|
| Gość strony | Zrozumieć, co robi Redacta, i zapisać się na wiadomość o starcie | Strony publiczne i formularz zapisu |
| Osoba indywidualna | Wypróbować Redactę bez czekania | Własne konto, 5 sprawdzeń |
| Osoba z organizacji | Dostać dostęp od swojej organizacji | Własne konto; dostęp po przypisaniu |
| Administrator ISKT | Widzieć, kto czeka, i przydzielać dostęp | Klienci, Oczekujące, Zapisy na start |

## Zakres

W zakresie:

- nowy wygląd strony publicznej, konta, panelu w Wordzie i panelu ISKT,
- pięć stron tematycznych,
- wybór „Przez organizację” albo „Dla siebie”, trzy typy klientów i lista „Oczekujące”,
- demo osoby (5 sprawdzeń) i organizacji (14 dni),
- zapis na listę oczekujących na start z widokiem w panelu ISKT,
- kroki właściciela przeniesione z poprzedniego wydania.

Poza zakresem:

- anonimizacja i przegląd dowolnego dokumentu „Sprawdź dokument” (osobne zlecenia),
- ocena zapisów przez AI,
- płatności, chmura, prawdziwa wysyłka poczty i publikacja strony w internecie,
- masowa wysyłka wiadomości do osób zapisanych na start.

## Wymagania

### W-16: Strona publiczna w nowym wyglądzie (musi)

Jako gość chcę zobaczyć, co robi Redacta i dla kogo jest, aby zdecydować, czy się nią zainteresować.

- Given gość na stronie głównej, when używa menu, then dochodzi do każdej z pięciu stron tematycznych i do logowania.

### W-17: Konto w serwisie w nowym wyglądzie (musi)

Jako użytkownik chcę, aby konto wyglądało jak strona Redacty, aby wiedzieć, że jestem w tym samym serwisie.

- Given dowolny ekran konta, when użytkownik go otwiera, then ma nowy wygląd, a dotychczasowe czynności działają.

### W-20: Panel w Wordzie w nowym wyglądzie (musi)

Jako użytkownik chcę czytelnego panelu w Wordzie, aby szybciej przejść od umowy do raportu.

- Given otwarta umowa, when użytkownik przechodzi od wyboru listy do raportu, then każdy ekran ma nowy wygląd i nie pokazuje funkcji, których nie ma.

### W-21: Panel ISKT w nowym wyglądzie (musi)

Jako administrator ISKT chcę przejrzystego panelu, aby szybko znaleźć klienta i jego licencję.

- Given lista klientów, when administrator wpisuje nazwę albo wybiera stan, then widzi pasujących klientów.

### W-22: Wybór dostępu i demo dla osoby (musi)

Jako osoba pracująca samodzielnie chcę wypróbować Redactę zaraz po rejestracji, aby ocenić ją bez kontaktu z ISKT.

- Given potwierdzony e-mail, when osoba wybiera „Dla siebie” i włącza demo, then ma 5 sprawdzeń.

### W-23: Oczekujące i typy klientów w panelu ISKT (musi)

Jako administrator ISKT chcę widzieć, kto się zarejestrował i czeka, aby szybko dać dostęp właściwej organizacji.

- Given osoba czekająca na dostęp, when administrator przypisuje ją do nowej organizacji, then organizacja ma demo na 14 dni, a osoba dostaje dostęp.

### W-24: Zapis na listę oczekujących na start (musi)

Jako gość chcę zostawić e-mail, aby dostać wiadomość, gdy Redacta będzie gotowa.

- Given poprawny e-mail, when gość potwierdza zapis linkiem, then administrator ISKT widzi go na liście.

### W-25: Dostępność, wyszukiwarki i prywatność wyglądu (musi) (bez karty: wymaganie niefunkcjonalne)

- W-25/K1: Given każda strona i ekran w nowym wyglądzie, when działa automatyczna kontrola dostępności, then nie ma błędów poziomu A i AA, a tekst ma kontrast co najmniej 4,5 do 1.
- W-25/K2: Given szerokość 390 px w serwisie i 320–380 px w panelu Worda, when użytkownik otwiera ekran, then nic nie wychodzi poza ekran w poziomie.
- W-25/K3: Given dowolna strona Redacty, when się ładuje, then czcionki i obrazy pochodzą z Redacty, a przeglądarka nie łączy się z cudzym serwerem (wyjątek: biblioteka Worda w panelu).
- W-25/K4: Given strona publiczna bez działających skryptów, when czyta ją wyszukiwarka, then treść, tytuł, opis i dane strukturalne są w kodzie strony.
- W-25/K5: Given brak ustawionego adresu publicznego, when strona się buduje, then prosi wyszukiwarki o niepokazywanie jej w wynikach.

## Karty funkcji

| Wymaganie | Karta | Rodzaj (pelna, skrocona) | Ekrany z designu |
|---|---|---|---|
| W-16 | `funkcje/W-16.md` | skrocona | `www-*.png` |
| W-17 | `funkcje/W-17.md` | skrocona | `konto-*.png` |
| W-20 | `funkcje/W-20.md` | skrocona | `word-*.png` |
| W-21 | `funkcje/W-21.md` | skrocona | `iskt-*.png` |
| W-22 | `funkcje/W-22.md` | pelna | `konto-KontoWybor.png`, `konto-KontoTrybDemo.png`, `konto-KontoWDemo.png`, `word-PanelKoniecDemo.png` |
| W-23 | `funkcje/W-23.md` | pelna | `iskt-PanelISKT.png`, `iskt-IsktNowa.png`; lista „Oczekujące”: brak w designie |
| W-24 | `funkcje/W-24.md` | pelna | formularz na `www-Main.png`; widok ISKT: brak w designie |

Numery W-18 i W-19 są zajęte przez przyszłe zlecenie „Sprawdź dokument”.

## Lista startowa

`docs/00-intake/lista-startowa.md`. Nic nie blokuje startu.

## Typ projektu

Web i wtyczka Office, bez zmian względem poprzedniego cyklu.

| Konsekwencja | Ustalenie |
|---|---|
| Narzędzia testowe | Vitest, pgTAP, Playwright (chromium, webkit) z atrapą Worda, axe |
| Dodatkowe punkty DoD | Porównanie ekranów z planszami, brak połączeń z cudzymi serwerami |
| Ograniczenia runnera | Brak Worda na serwerze; próby robi właściciel w Word online |
| Kroki ręczne właściciela | Niżej |

## Stack

| | Wybór | Uzasadnienie |
|---|---|---|
| Rekomendacja | Obecny: Astro, React, Fluent UI, Hono, Supabase; wspólny pakiet wyglądu | Zmienia się wygląd, nie technologia |
| Alternatywa | Tailwind i nowa biblioteka komponentów | Przepisanie wszystkich ekranów bez korzyści dla użytkownika |

## Hosting

Bez zmian: lokalnie na iMacu. Chmura to osobne zlecenie.

## Design

Paczka `redacta-wyglad-v10`, wybrane widoki w `docs/00-intake/zrodla/wyglad-v10/`. Przy różnicy między planszą a kartą wygrywa karta. Dawne makiety zostają jako opis działania, nie wyglądu.

## Kroki ręczne właściciela

| Krok | Kiedy |
|---|---|
| Zastosowanie nowych migracji na lokalnej bazie, bez jej kasowania | Po scaleniu zadań kamienia 6 |
| Próby 8 i 10–12 w Word online, już w nowym wyglądzie | Po kamieniu 5 |
| Akceptacja treści listy i 22 umów testowych, potem import | Przed odbiorem |
| Przejście całego pokazu | Odbiór |
| Dane kontaktowe ISKT i regulamin | Przed publikacją strony |

## Ryzyka

| Obszar | Ocena (tak, nie, do ustalenia) | Skutek |
|---|---|---|
| Dane osobowe | tak | Zgłoszenia i zapisy na start. ADR w 04-plan: dane rejestracji i zapisów (retencja, zgoda, wycofanie, logi bez danych) |
| Auth i RLS, role | tak | Osoba sama włącza sobie demo. ADR w 04-plan: typy klientów i licencja demo (kto może nadać dostęp, oddzielenie klientów) |
| Migracje | tak | Lokalna baza ma dane właściciela. ADR w 04-plan: typy klientów i licencja demo (zmiany zgodne wstecz, bez resetu) |
| Nadużycie demo | tak | Limit liczy serwer. ADR w 04-plan: typy klientów i licencja demo (równoczesne użycie, ponowna rejestracja) |
| Zgodność wyglądu trzech aplikacji | tak | ADR w 04-plan: wspólny wygląd i czcionki |
| Treść strony wyprzedza produkt | tak | Strona opisuje anonimizację i AI, których jeszcze nie ma. ADR w 04-plan: warunki publikacji strony. Wiadomo: teraz strona działa tylko lokalnie i bez dopisku (decyzja właściciela). Plan rozstrzyga, jak technicznie zablokować przypadkową publikację i co musi być spełnione przed nią: zgodność treści z działającymi funkcjami, dane ISKT, regulamin, sprawdzenie treści prawnej, decyzja właściciela |
| Płatności, AI przetwarzające dane, upload | nie | Poza zakresem |

## Szacunek poglądowy

| Miara | Wartość |
|---|---|
| Zadania | 12 |
| Czas kalendarzowy | 2–3 dni |
| Czas właściciela | ok. 3 godzin: przegląd, próby w Wordzie, treść listy, pokaz |

## Tryb procesu

Tryb M: zlecenie zmienia model danych i dotyczy danych osobowych.

## Do potwierdzenia

Właściciel przegląda listę rano 30 grudnia 2026. Do tego czasu prace idą według proponowanych odpowiedzi.

| Nr | Karta | Pytanie albo założenie | Proponowana odpowiedź | Źródło (zdecyduj sam, luka bez pytania) |
|---|---|---|---|---|
| Z1 | W-16 | Strona opisuje anonimizację i ocenę AI jak gotowe | Zostaje bez dopisku; strona działa tylko lokalnie i nie pokazuje się w wyszukiwarkach | odpowiedź właściciela 3 |
| Z2 | W-16 | Brak danych kontaktowych ISKT | Miejsca ukryte, dopóki właściciel nie poda danych | luka bez pytania |
| Z3 | W-16 | Odnośniki stopki bez stron | „Podmioty przetwarzające” i „Historia zmian w listach” pominięte, „Polityka prywatności” prowadzi do informacji o danych | luka bez pytania |
| Z4 | W-16 | Treść prawna stron tematycznych | Przeniesiona z projektu; właściciel potwierdza ją przed publikacją | luka bez pytania |
| Z5 | W-20 | Ekran startowy pokazuje anonimizację i przywracanie danych | Pokazujemy tylko sprawdzanie umowy | paczka: nie pokazywać funkcji, których nie ma |
| Z6 | W-22 | Które listy ma demo | Wszystkie opublikowane | luka bez pytania |
| Z7 | W-22 | Co się liczy do 5 sprawdzeń | Każde udane „Sprawdź”, także ponowne na tym samym dokumencie | luka bez pytania |
| Z8 | W-22 | Zgody przy włączaniu demo | Praca zawodowa, regulamin demo i tylko dokumenty fikcyjne; bez umowy powierzenia | odpowiedź właściciela 5 |
| Z9 | W-22 | Ponowne konto po usunięciu poprzedniego | Bez nowego demo przez 12 miesięcy | luka bez pytania |
| Z10 | W-23 | Od kiedy liczy się 14 dni organizacji | Od przypisania pierwszej osoby przez ISKT | odpowiedź właściciela 6 |
| Z11 | W-23 | Jak długo trzymamy zgłoszenia bez decyzji | 90 dni, potem zgłoszenie znika | luka bez pytania |
| Z12 | W-24 | Czy zapis trzeba potwierdzić linkiem | Tak, żeby nikt nie zapisał cudzego adresu | luka bez pytania |
| Z13 | W-24 | Jak długo trzymamy zapisy | Do wycofania zgody, najwyżej 12 miesięcy; niepotwierdzone 7 dni | luka bez pytania |
| Z14 | W-17 | Instrukcja instalacji: projekt kieruje do sklepu Microsoft, a wtyczki tam nie ma | Bez przycisku sklepu, instrukcja z plikiem od ISKT | luka bez pytania |
| Z15 | W-17 | Ekrany konta wspominają anonimizację | Pomijamy, bo funkcji jeszcze nie ma | paczka: nie pokazywać funkcji, których nie ma |
| Z16 | W-20 | Plansza raportu ma liczby przeglądu ogólnego | Zostają obecne pola raportu | luka bez pytania |
| Z17 | W-21 | Projekt pomija część obecnych pól klienta | Pola zostają, w nowym wyglądzie | luka bez pytania |
| Z18 | W-21 | Od kiedy ostrzegać o końcu licencji | Od 30 dni przed końcem | luka bez pytania |
| Z19 | W-23 | Wiadomość do odrzuconej osoby | Bez wiadomości, widzi to na koncie | luka bez pytania |
| Z20 | W-24 | Pobieranie zapisów do pliku | Tak, tylko administrator | luka bez pytania |
