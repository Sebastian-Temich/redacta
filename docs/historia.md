# Historia projektu

Punkt przekazania wpisuje orkiestrator po kamieniu milowym, dziennik etapów `shctl stage`, a listę
zadań `scripts/sync-status.sh`.

## Punkt przekazania

2027-01-02T15:23Z, cykl M4-anonimizacja, realizacja kamienia 10 „Anonimizacja dokumentu”. Plan zaakceptowany (PR #118), zadania założone (PR #119).

- Równolegle od razu: #120 (wykrywanie), #121 (kopia .docx), #122 (niedokończone miejsca, trzy części E2E). Potem #123, #124, #125.
- #120 po zapisaniu reguł kończy turę. Dopiero wtedy orkiestrator wkłada nowe umowy do `build/materialy/umowy-2` w worktree. Po ich otwarciu reguł nie zmieniamy.
- Wynik powyżej 10% pominiętych osób nie zatrzymuje prac, ale przed odbiorem decyduje właściciel.
- Autoryzacja: wiersz „Akceptacja i autoryzacja planu M4” w `decyzje.md`. Bez modelu, chmury i zmian bazy.
- `shctl doctor` 2027-01-02: 0 błędów, wolne 41 GB.
- Skrzynki nie przyjmować przez `shctl skrzynka przyjmij`: leży w niej też paczka z treścią, która nie może trafić do publicznego repozytorium.
- `shctl db` poprawione (sh-system PR #81); na prawdziwym Dockerze jeszcze niesprawdzone.
- Niepotwierdzone w prawdziwym Wordzie: próby 5, 6, 10 i 11 oraz „Wstaw zapis”.
- Lokalna baza ma dane właściciela: nie resetować i nie zatrzymywać. Nowe migracje dodaje właściciel po pełnej kopii.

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
- 2026-12-30 `06-zadania`: done
- 2026-12-30 `08-qa`: in-progress
- 2026-12-31 `08-qa`: review
- 2026-12-31 `08-qa`: done
- 2026-12-31 `wydanie`: in-progress
- 2026-12-31 `wydanie`: review
- 2026-12-31 `wydanie`: done

### Cykl M4-anonimizacja

- 2026-12-31 cykl `M4-anonimizacja`: start (zlecenie_od 2026-12-31T17:27:25Z), cykl M3-sprawdz-dokument w docs/cykle/M3-sprawdz-dokument/
- 2026-12-31 `00-intake`: in-progress
- 2026-12-31 `00-intake`: review
- 2026-12-31 `00-intake`: iteracja 2 (FAIL review PR #116)
- 2027-01-02 `00-intake`: done
- 2027-01-02 `04-plan`: in-progress
- 2027-01-02 `04-plan`: review
- 2027-01-02 `04-plan`: iteracja 2 (FAIL review PR #118)
- 2027-01-02 `04-plan`: done
- 2027-01-02 `06-zadania`: in-progress
- 2027-01-02 `06-zadania`: review
- 2027-01-02 `06-zadania`: done

<!-- historia:start -->
<!-- Blok generuje scripts/sync-status.sh. Nie edytuj go ręcznie. -->

## Wszystkie zadania zrobione (47)

| Zadanie | Cykl | Kamień | PR | Zamknięte |
|---|---|---|---|---|
| #115 Porównanie wykrywania danych: reguły, model i oba razem | M4-anonimizacja | 9 Wykrywanie danych | #117 | 2026-12-31 |
| #111 Panel ISKT pokazuje dane od razu i wysyła mniej zapytań | M3-sprawdz-dokument · S | - | #114 | 2026-12-31 |
| #112 Przycisk na wstążce Worda nazywa się „Sprawdź dokument” | M3-sprawdz-dokument · S | - | #113 | 2026-12-31 |
| #108 QA M8: pojedyncze zapytania do lokalnego API stoją ponad 5 s i psują testy E2E | M3-sprawdz-dokument | 8 Sprawdź dokument | #109 | 2026-12-30 |
| #99 Dokumentacja „Sprawdź dokument” i scenariusz pokazu | M3-sprawdz-dokument | 8 Sprawdź dokument | #106 | 2026-12-30 |
| #98 Jeden raport z listy szczegółowej i przeglądu ogólnego | M3-sprawdz-dokument | 8 Sprawdź dokument | #105 | 2026-12-30 |
| #97 Wybór „Ogólnie” albo „Szczegółowo” i wynik w dwóch częściach w Wordzie | M3-sprawdz-dokument | 8 Sprawdź dokument | #104 | 2026-12-30 |
| #96 Wczytanie listy z pliku do działającej bazy | M3-sprawdz-dokument | 8 Sprawdź dokument | #103 | 2026-12-30 |
| #95 Przegląd ogólny i rozpoznawanie dokumentów w panelu ISKT | M3-sprawdz-dokument | 8 Sprawdź dokument | #102 | 2026-12-30 |
| #94 Przegląd ogólny w bazie i API oraz zapis z dwiema listami | M3-sprawdz-dokument | 8 Sprawdź dokument | #101 | 2026-12-30 |
| #93 Rodzaj listy, sygnały i rozpoznawanie dokumentu w kontrakcie i silniku | M3-sprawdz-dokument | 8 Sprawdź dokument | #100 | 2026-12-30 |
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
