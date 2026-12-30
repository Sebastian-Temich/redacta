# Zadania

Plik wspólny. Tabelę generuje `scripts/sync-status.sh`, nie edytuj jej ręcznie.

<!-- sync-status:start -->
| Zadanie | Tytuł | Status | Iteracja | Kamień milowy | PR | CI |
|---|---|---|---|---|---|---|
| #5 | Szkielet repo z lokalnym HTTPS, bazą, testami i CI | done | 2 | 1 Szkielet i próba w Wordzie | #19 merged | pass |
| #6 | Próba możliwości Worda | done | 2 | 1 Szkielet i próba w Wordzie | #20 merged | pass |
| #7 | Baza klientów, ról i licencji oraz kontrola dostępu w API | done | 2 | 2 Konto i dostęp | #21 merged | pass |
| #8 | Panel ISKT, klienci, osoby i licencje | done | 1 | 2 Konto i dostęp | #24 merged | pass |
| #9 | Konto w serwisie Redacty | done | 1 | 2 Konto i dostęp | #23 merged | pass |
| #10 | Logowanie w Wordzie i ekrany dostępu | done | 1 | 2 Konto i dostęp | #25 merged | pass |
| #11 | Silnik szukania zapisów i lista przykładowa | done | 1 | 3 Sprawdzenie umowy | #27 merged | pass |
| #12 | Panel ISKT, przepisy, listy, testy i publikacja | done | 3 | 3 Sprawdzenie umowy | #28 merged | pass |
| #13 | Wybór listy i odczyt dokumentu z ostrzeżeniami | done | 1 | 3 Sprawdzenie umowy | #29 merged | pass |
| #14 | Wynik sprawdzenia i wzór zapisu | done | 1 | 3 Sprawdzenie umowy | #30 merged | pass |
| #15 | Decyzje przy wynikach | done | 2 | 4 Decyzje, raport i wydanie | #32 merged | pass |
| #16 | Raport PDF | done | 2 | 4 Decyzje, raport i wydanie | #33 merged | pass |
| #17 | Moje konto w panelu i dostępność całości | done | 3 | 4 Decyzje, raport i wydanie | #34 merged | pass |
| #18 | Dokumentacja wydania pokazowego | done | 1 | 4 Decyzje, raport i wydanie | #35 merged | pass |
| #38 | QA M4: dane do ustalenia, dlaczego Word online odmawia cofnięcia komentarza | done | 1 | 4 Decyzje, raport i wydanie | #39 merged | pass |
| #40 | QA M4: panel ISKT nie gubi niezapisanych zmian | done | 1 | 4 Decyzje, raport i wydanie | #43 merged | pass |
| #41 | QA M4: panel w Wordzie wychodzi z błędu odczytu środowiska | done | 1 | 4 Decyzje, raport i wydanie | #42 merged | pass |
| #44 | QA M4: cofnięcie komentarza działa w Word online | done | 1 | 4 Decyzje, raport i wydanie | #45 merged | pass |
<!-- sync-status:end -->

## Mapa zadań z planu

Sekcję uzupełnia `shctl task create`: ID z pliku YAML i numer issue.

<!-- shctl:mapa:start -->
| ID | Issue | Tytuł | Zależności |
|---|---|---|---|
| T1 | #5 | Szkielet repo z lokalnym HTTPS, bazą, testami i CI | - |
| T2 | #6 | Próba możliwości Worda | #5 |
| T3 | #7 | Baza klientów, ról i licencji oraz kontrola dostępu w API | #6 |
| T4 | #8 | Panel ISKT, klienci, osoby i licencje | #7 |
| T5 | #9 | Konto w serwisie Redacty | #7 |
| T6 | #10 | Logowanie w Wordzie i ekrany dostępu | #8, #9 |
| T7 | #11 | Silnik szukania zapisów i lista przykładowa | #10 |
| T8 | #12 | Panel ISKT, przepisy, listy, testy i publikacja | #11 |
| T9 | #13 | Wybór listy i odczyt dokumentu z ostrzeżeniami | #12 |
| T10 | #14 | Wynik sprawdzenia i wzór zapisu | #13 |
| T11 | #15 | Decyzje przy wynikach | #14 |
| T12 | #16 | Raport PDF | #15 |
| T13 | #17 | Moje konto w panelu i dostępność całości | #16 |
| T14 | #18 | Dokumentacja wydania pokazowego | #5, #6, #7, #8, #9, #10, #11, #12, #13, #14, #15, #16, #17 |
| QA-M4-1 | #38 | QA M4: dane do ustalenia, dlaczego Word online odmawia cofnięcia komentarza | - |
| QA-M4-2 | #40 | QA M4: panel ISKT nie gubi niezapisanych zmian | - |
| QA-M4-3 | #41 | QA M4: panel w Wordzie wychodzi z błędu odczytu środowiska | - |
| QA-M4-4 | #44 | QA M4: cofnięcie komentarza działa w Word online | - |
<!-- shctl:mapa:end -->
