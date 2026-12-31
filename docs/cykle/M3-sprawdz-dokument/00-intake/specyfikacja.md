# Specyfikacja: „Sprawdź dokument”

Zlecenie: `docs/00-intake/zrodlo.md`. Zlecono (UTC): 2026-12-30T17:33Z.

## Cel i kontekst

Dziś Redacta sprawdza tylko umowę powierzenia ([specyfikacja poprzedniego cyklu](../cykle/M2-nowy-wyglad/00-intake/specyfikacja.md), karty W-06–W-08 i W-12 w `docs/cykle/M1/00-intake/funkcje/`). Kto ma inny dokument, nie dostaje nic.

Po tym zleceniu Redacta przegląda każdy dokument pod kątem RODO i AI Act, a wybrane rodzaje sprawdza dodatkowo szczegółowo. Umowa powierzenia jest pierwszym takim rodzajem. Następne, np. umowa najmu, dojdą jako kolejne listy, bez zmiany programu.

Zasady z wcześniejszych kart obowiązują, o ile nowa karta ich nie zmienia.

## Użytkownicy

| Grupa | Potrzeba | Uprawnienia |
|---|---|---|
| Użytkownik w Wordzie | Szybko zobaczyć, czego w dokumencie nie ma i na co zwrócić uwagę | Przegląd ogólny zawsze, listy szczegółowe z licencji |
| Ekspert ISKT | Utrzymywać przegląd ogólny i dodawać rodzaje dokumentów bez programisty | Szkice, przepisy, dokumenty testowe |
| Zatwierdzający ISKT | Opublikować tylko listę, która przeszła testy | Publikacja i wycofanie |

## Zakres

W zakresie:

- przycisk „Sprawdź dokument” i wybór „Ogólnie” albo „Szczegółowo” z rodzajem dokumentu,
- rozpoznanie rodzaju dokumentu na komputerze użytkownika,
- wynik i raport w dwóch częściach, punkty „Zwróć uwagę”,
- jedno sprawdzenie w historii, na koncie i w demo, także z dwiema listami,
- przegląd ogólny i frazy rozpoznania w panelu ISKT,
- wczytanie gotowej listy do działającej bazy jako szkic.

Poza zakresem:

- ocena treści przez AI, anonimizacja, niedokończone miejsca w dokumencie,
- treść nowych list szczegółowych, np. umowy najmu,
- kilka list szczegółowych naraz,
- zmiana tekstów strony publicznej, chmura i publikacja w internecie.

## Wymagania

### W-18: Sprawdź dokument, przegląd ogólny i lista szczegółowa (musi)

Jako użytkownik chcę sprawdzić dowolny dokument ogólnie albo szczegółowo, aby wiedzieć, czego w nim nie ma i na co zwrócić uwagę.

- Given dowolny dokument, when użytkownik wybiera „Ogólnie” i „Sprawdź”, then widzi przegląd RODO i AI Act.
- Given rozpoznana umowa powierzenia, when otwiera się ekran wyboru, then zaznaczone jest „Szczegółowo” i „Umowa powierzenia”, a wynik ma dwie części bez powtórzeń.

### W-19: Przegląd ogólny i rozpoznawanie dokumentów w panelu ISKT (musi)

Jako ekspert ISKT chcę prowadzić przegląd ogólny i frazy rozpoznania w panelu, aby dodać nowy rodzaj dokumentu bez programisty.

- Given lista szczegółowa z frazami tytułu, when zostaje opublikowana, then panel w Wordzie rozpoznaje jej dokument.

## Karty funkcji

| Wymaganie | Karta | Rodzaj (pelna, skrocona) | Ekrany z designu |
|---|---|---|---|
| W-18 | `funkcje/W-18.md` | pelna | `word-PanelStart.png`, `word-PanelLista.png`, `word-PanelNiepewny.png`, `word-PanelInny.png`, `word-PanelBezUwag.png`, `word-PanelRaport.png`; pozostałe układy opisuje karta |
| W-19 | `funkcje/W-19.md` | pelna | `iskt-IsktListy.png`; pozostałe układy opisuje karta |

Plansze są w `docs/00-intake/zrodla/sprawdz-dokument/`.

## Lista startowa

`docs/00-intake/lista-startowa.md`. Nic nie blokuje startu.

## Typ projektu

Web i wtyczka Office, bez zmian względem poprzedniego cyklu.

| Konsekwencja | Ustalenie |
|---|---|
| Narzędzia testowe | Vitest, pgTAP, Playwright (chromium, webkit) z atrapą Worda, axe |
| Dodatkowe punkty DoD | W repo, testach i logach tylko zmyślone punkty; próba na prawdziwej treści wyłącznie na iMacu, w repo sam wynik |
| Ograniczenia runnera | Brak Worda na serwerze; próbę w Word online robi właściciel |
| Kroki ręczne właściciela | Niżej |

## Stack

| | Wybór | Uzasadnienie |
|---|---|---|
| Rekomendacja | Obecny: React, Fluent UI, Hono, Supabase, własny silnik fraz | Rozbudowa istniejącego mechanizmu, dokument zostaje na komputerze |
| Alternatywa | Rozpoznawanie dokumentu małym modelem | Większa wtyczka i wynik trudny do wyjaśnienia; karta W-19 to wyklucza |

## Hosting

Bez zmian: lokalnie na iMacu.

## Design

Paczka `redacta-sprawdz-dokument`. W repozytorium są tylko plansze bez treści punktów przeglądu. Przy różnicy między planszą a kartą wygrywa karta.

## Kroki ręczne właściciela

| Krok | Kiedy |
|---|---|
| Kopia bazy i nowe migracje, bez kasowania danych | Po scaleniu zadań |
| Wczytanie 21 punktów i fraz rozpoznania umowy powierzenia, testy i publikacja w panelu ISKT | Po migracjach |
| Próba w Word online | Przed odbiorem |
| Porównanie podstaw prawnych z aktami | Przed pierwszym prawdziwym klientem |

## Ryzyka

| Obszar | Ocena (tak, nie, do ustalenia) | Skutek |
|---|---|---|
| Migracje | tak | Lokalna baza ma dane właściciela. ADR w 04-plan: zapis jednego sprawdzenia z dwiema listami (tylko nowe kolumny i funkcje, stary panel działa dalej) |
| Auth i RLS, licencje | tak | Przegląd ogólny jest w każdej licencji. ADR w 04-plan: kształt nowych pól listy (kto dostaje przegląd, co wychodzi z serwera, odmowa po wygaśnięciu) |
| Dane osobowe | tak | Tekst, tytuł i rozpoznany rodzaj zostają na komputerze. ADR w 04-plan: kształt nowych pól listy (granica danych, logi, test ruchu sieciowego) |
| Zgodność panelu i serwera | tak | Obecny panel odrzuca nieznane pola. ADR w 04-plan: kształt nowych pól listy (wersja odpowiedzi) |
| Fałszywe rozpoznanie | tak | Zła lista podważa zaufanie. ADR w 04-plan: kształt nowych pól listy (tytuł decyduje, treść tylko podpowiada) |
| Ujawnienie treści punktów | tak | Repo jest publiczne. Treść wczytuje właściciel z pliku na iMacu; w repo zmyślona lista. ADR w 04-plan: kształt nowych pól listy, rozwinięcie ADR-004 (treść tylko w bazie, co wychodzi do panelu, polecenie wczytania spoza repo i bez treści w logach) |
| Odczytanie wyniku jako potwierdzenia zgodności | tak | Teksty bez „zgodny” i „niezgodny”, test przeszukuje interfejs i raport (W-18/K8). ADR w 04-plan: kształt nowych pól listy (dwa rodzaje punktów, nazwy stanów, brak wagi krytycznej) |
| Płatności, AI przetwarzające dane, nowe integracje | nie | Poza zakresem |

## Szacunek poglądowy

| Miara | Wartość |
|---|---|
| Zadania | 7 |
| Czas kalendarzowy | 1 dzień |
| Czas właściciela | ok. 1,5 godziny: aktualizacja, publikacja listy, próba w Wordzie |

## Tryb procesu

Tryb M: zlecenie zmienia model danych i kontrakt między panelem a serwerem.

## Do potwierdzenia

Właściciel przegląda listę rano 31 grudnia 2026. Do tego czasu prace idą według proponowanych odpowiedzi. Założenia kart oznaczone „potwierdzone” właściciel zatwierdził wcześniej i tu ich nie powtarzamy.

| Nr | Karta | Pytanie albo założenie | Proponowana odpowiedź | Źródło (zdecyduj sam, luka bez pytania) |
|---|---|---|---|---|
| Z7 | W-18 | Co zapisujemy w historii z przeglądu ogólnego | Informacje, które dotyczą dokumentu, i znalezione „Zwróć uwagę” | luka bez pytania |
| Z8 | W-18 | Żaden punkt przeglądu nie dotyczy dokumentu, a listy szczegółowej nie było | Wynik widać, ale nie ma go w historii ani na koncie, bo nie ma czego zapisać; w demo liczy się jak każde sprawdzenie. Dokument ze wszystkimi informacjami zapisujemy normalnie | luka bez pytania |
| Z9 | W-18 | ISKT nie opublikował jeszcze przeglądu ogólnego | Komunikat o błędzie, a lista szczegółowa działa jak dotąd | luka bez pytania |
| Z3 | W-19 | Jak wczytać gotową listę bez przepisywania | Polecenie na iMacu dodaje szkic z pliku; testy i publikacja w panelu ISKT | luka bez pytania |
| Z4 | W-19 | Dokument testowy bez oczekiwanego rodzaju | Blokuje publikację listy, która ma frazy rozpoznania | luka bez pytania |
