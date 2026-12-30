# Historia projektu

Punkt przekazania wpisuje orkiestrator po kamieniu milowym, dziennik etapów `shctl stage`, a listę
zadań `scripts/sync-status.sh`.

## Punkt przekazania

2026-12-30, po zamknięciu testów: wszystkie 17 zadań zlecenia zamknięte (#49–#60, #68, #74, #78, #79, #84), raporty QA kamieni 5–7 na `main`.

- Następne: etap `wydanie` (PR z `stage/wydanie`, review, odbiór właściciela). Gałąź czeka na zgodę właściciela, bo zgoda na zapis z głównego klonu wymieniała tylko cztery inne gałęzie etapów.
- Przyczyna jednorazowego zastoju API w CI (PR #80) nadal nieznana; test obciążenia wypisze dane, gdy się powtórzy.
- Autoryzacja: wpisy właściciela z 2026-12-30 w `decyzje.md`; tylko lokalnie, bez płatnych usług, produkcji i sekretów. Specyfikację, założenia Z1–Z20 i plan właściciel przegląda w trakcie prac.
- `shctl doctor` z 2026-12-30T01:44Z: 0 błędów.
- Decyzje orkiestratora do potwierdzenia przez właściciela: E-004 (A) i E-005 (A).
- Niepotwierdzone w prawdziwym Wordzie: próby 8 i 10–12, drugi Mac, przejście całego pokazu, akceptacja treści listy i umów.
- Lokalna baza ma konto administratora właściciela: nie resetować i nie zatrzymywać. Migracje kamieni 6 i 7 oraz klucz dodaje właściciel po pełnej kopii (`docs/wydanie/techniczna/pokaz.md`).

## Dziennik etapów

### Cykl M1

- 2026-12-26 `00-intake`: in-progress
- 2026-12-26 `00-intake`: review
- 2026-12-26 `00-intake`: iteracja 2 (FAIL review PR #2)
- 2026-12-26 `00-intake`: done
- 2026-12-26 `04-plan`: in-progress
- 2026-12-26 `04-plan`: review
- 2026-12-26 `04-plan`: iteracja 2 (FAIL review PR #3)
- 2026-12-26 `04-plan`: done
- 2026-12-26 `06-zadania`: in-progress
- 2026-12-26 `06-zadania`: review
- 2026-12-26 `06-zadania`: iteracja 2 (FAIL review PR #4)
- 2026-12-26 `06-zadania`: done
- 2026-12-27 `08-qa`: in-progress
- 2026-12-27 `08-qa`: review
- 2026-12-27 `08-qa`: done
- 2026-12-27 `wydanie`: in-progress
- 2026-12-27 `wydanie`: review
- 2026-12-30 `wydanie`: done

### Cykl M2-nowy-wyglad

- 2026-12-30 cykl `M2-nowy-wyglad`: start (zlecenie_od 2026-12-30T01:03:16Z), cykl M1 w docs/cykle/M1/
- 2026-12-30 `00-intake`: in-progress
- 2026-12-30 `00-intake`: review
- 2026-12-30 `00-intake`: iteracja 2 (FAIL review PR #46)
- 2026-12-30 `00-intake`: done
- 2026-12-30 `04-plan`: in-progress
- 2026-12-30 `04-plan`: review
- 2026-12-30 `04-plan`: iteracja 2 (FAIL review PR #47)
- 2026-12-30 `04-plan`: done
- 2026-12-30 `06-zadania`: in-progress
- 2026-12-30 `06-zadania`: review
- 2026-12-30 `06-zadania`: iteracja 2 (FAIL review PR #48)
- 2026-12-30 `06-zadania`: done
- 2026-12-30 `08-qa`: in-progress
- 2026-12-30 `wydanie`: in-progress
- 2026-12-30 `08-qa`: review
- 2026-12-30 `08-qa`: done
- 2026-12-30 `wydanie`: review
- 2026-12-30 `wydanie`: done

### Cykl M3-sprawdz-dokument

- 2026-12-30 cykl `M3-sprawdz-dokument`: start (zlecenie_od 2026-12-30T17:33:29Z), cykl M2-nowy-wyglad w docs/cykle/M2-nowy-wyglad/
- 2026-12-30 `00-intake`: in-progress
- 2026-12-30 `00-intake`: review
- 2026-12-30 `00-intake`: iteracja 2 (FAIL review PR #90)
- 2026-12-30 `00-intake`: done
- 2026-12-30 `04-plan`: in-progress
- 2026-12-30 `04-plan`: review
- 2026-12-30 `04-plan`: iteracja 2 (FAIL review PR #91)
- 2026-12-30 `04-plan`: done
- 2026-12-30 `06-zadania`: in-progress
- 2026-12-30 `06-zadania`: review
- 2026-12-30 `06-zadania`: iteracja 2 (FAIL review PR #92)

<!-- historia:start -->
<!-- Blok generuje scripts/sync-status.sh. Nie edytuj go ręcznie. -->

## Wszystkie zadania zrobione (36)

| Zadanie | Cykl | Kamień | PR | Zamknięte |
|---|---|---|---|---|
| #86 QA M7: wstawienie śledzonej zmiany i przywrócenie danych w Word online | M2-nowy-wyglad | 7 Zapisy na start i wydanie | #87 | 2026-12-30 |
| #84 QA M7: test obciążenia pokazuje, co wstrzymało lokalne API | M2-nowy-wyglad | 7 Zapisy na start i wydanie | #85 | 2026-12-30 |
| #78 QA M6: okna panelu ISKT otwierają się w rogu, a dane osoby są bez układu | M2-nowy-wyglad | 6 Typy klientów i demo | #80 | 2026-12-30 |
| #60 Dokumentacja wydania i scenariusz pokazu | M2-nowy-wyglad | 7 Zapisy na start i wydanie | #82 | 2026-12-30 |
| #79 QA M6: instalacja przeglądarki w CI nie zawiesza testów | M2-nowy-wyglad | 6 Typy klientów i demo | #81 | 2026-12-30 |
| #59 Zapis na listę oczekujących na start | M2-nowy-wyglad | 7 Zapisy na start i wydanie | #77 | 2026-12-30 |
| #74 QA M5: w Wordzie nagłówek „Proponowany zapis” nachodzi na treść zapisu | M2-nowy-wyglad | 5 Nowy wygląd | #76 | 2026-12-30 |
| #57 Oczekujące i typy klientów w panelu ISKT | M2-nowy-wyglad | 6 Typy klientów i demo | #72 | 2026-12-30 |
| #68 Lokalne API bez zawieszonych zapytań i testy E2E równolegle | M2-nowy-wyglad | 5 Nowy wygląd | #70 | 2026-12-30 |
| #58 Limit demo w panelu Worda | M2-nowy-wyglad | 6 Typy klientów i demo | #71 | 2026-12-30 |
| #54 Panel ISKT w nowym wyglądzie | M2-nowy-wyglad | 5 Nowy wygląd | #66 | 2026-12-30 |
| #53 Pięć poradników i dane dla wyszukiwarek | M2-nowy-wyglad | 5 Nowy wygląd | #67 | 2026-12-30 |
| #56 Wybór dostępu i demo w serwisie | M2-nowy-wyglad | 6 Typy klientów i demo | #69 | 2026-12-30 |
| #55 Baza typów klientów, demo, próśb i zapisów | M2-nowy-wyglad | 6 Typy klientów i demo | #65 | 2026-12-30 |
| #52 Panel w Wordzie w nowym wyglądzie | M2-nowy-wyglad | 5 Nowy wygląd | #64 | 2026-12-30 |
| #51 Konto w serwisie w nowym wyglądzie | M2-nowy-wyglad | 5 Nowy wygląd | #62 | 2026-12-30 |
| #50 Strona główna z menu i stopką | M2-nowy-wyglad | 5 Nowy wygląd | #63 | 2026-12-30 |
| #49 Wspólny wygląd trzech aplikacji | M2-nowy-wyglad | 5 Nowy wygląd | #61 | 2026-12-30 |
| #44 QA M4: cofnięcie komentarza działa w Word online | M1 | 4 Decyzje, raport i wydanie | #45 | 2026-12-30 |
| #40 QA M4: panel ISKT nie gubi niezapisanych zmian | M1 | 4 Decyzje, raport i wydanie | #43 | 2026-12-29 |
| #41 QA M4: panel w Wordzie wychodzi z błędu odczytu środowiska | M1 | 4 Decyzje, raport i wydanie | #42 | 2026-12-29 |
| #38 QA M4: dane do ustalenia, dlaczego Word online odmawia cofnięcia komentarza | M1 | 4 Decyzje, raport i wydanie | #39 | 2026-12-27 |
| #18 Dokumentacja wydania pokazowego | M1 | 4 Decyzje, raport i wydanie | #35 | 2026-12-27 |
| #17 Moje konto w panelu i dostępność całości | M1 | 4 Decyzje, raport i wydanie | #34 | 2026-12-27 |
| #16 Raport PDF | M1 | 4 Decyzje, raport i wydanie | #33 | 2026-12-27 |
| #15 Decyzje przy wynikach | M1 | 4 Decyzje, raport i wydanie | #32 | 2026-12-27 |
| #14 Wynik sprawdzenia i wzór zapisu | M1 | 3 Sprawdzenie umowy | #30 | 2026-12-27 |
| #13 Wybór listy i odczyt dokumentu z ostrzeżeniami | M1 | 3 Sprawdzenie umowy | #29 | 2026-12-27 |
| #12 Panel ISKT, przepisy, listy, testy i publikacja | M1 | 3 Sprawdzenie umowy | #28 | 2026-12-27 |
| #11 Silnik szukania zapisów i lista przykładowa | M1 | 3 Sprawdzenie umowy | #27 | 2026-12-27 |
| #10 Logowanie w Wordzie i ekrany dostępu | M1 | 2 Konto i dostęp | #25 | 2026-12-27 |
| #9 Konto w serwisie Redacty | M1 | 2 Konto i dostęp | #23 | 2026-12-27 |
| #8 Panel ISKT, klienci, osoby i licencje | M1 | 2 Konto i dostęp | #24 | 2026-12-27 |
| #7 Baza klientów, ról i licencji oraz kontrola dostępu w API | M1 | 2 Konto i dostęp | #21 | 2026-12-26 |
| #6 Próba możliwości Worda | M1 | 1 Szkielet i próba w Wordzie | #20 | 2026-12-26 |
| #5 Szkielet repo z lokalnym HTTPS, bazą, testami i CI | M1 | 1 Szkielet i próba w Wordzie | #19 | 2026-12-26 |
<!-- historia:end -->
