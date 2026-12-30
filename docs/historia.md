# Historia projektu

Punkt przekazania wpisuje orkiestrator po kamieniu milowym, dziennik etapów `shctl stage`, a listę
zadań `scripts/sync-status.sh`.

## Punkt przekazania

2026-12-27T11:14Z: `shctl doctor` ok, 0 błędów, 42 GB wolne; uwagi: kopia w Obsidianie do odświeżenia, repo `sh-test-adopt` do usunięcia.

- Kamień 4 zakończony: #15–#18 scalone, QA PASS (`docs/08-qa/raport-M4.md`, PR #36), zgłoszeń brak. Wszystkie 14 zadań i QA czterech kamieni zamknięte.
- Bieżący etap: `wydanie`, gałąź `stage/wydanie`. Zadań, eskalacji i wstrzymań brak.
- Niesprawdzone przed odbiorem: prawdziwy Word (O-1, W-01, W-15/K3), osoba spoza zespołu (O-10), prawdziwa lista i umowy testowe.
- Szkic listy i 22 umów jest poza repo i czeka na zatwierdzenie właściciela, potem import i publikacja według `docs/wydanie/techniczna/pokaz.md`.
- Lokalna baza działa na potrzeby testów właściciela; nie resetować bez pytania.
- Autoryzacja: plan PR #3 (`decyzje.md`), do odbioru zlecenia.
- Następny krok: PR wydania, CI, review etapu, odbiór właściciela.

## Dziennik etapów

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

<!-- historia:start -->
<!-- Blok generuje scripts/sync-status.sh. Nie edytuj go ręcznie. -->

## Wszystkie zadania zrobione (18)

| Zadanie | Kamień | PR | Zamknięte |
|---|---|---|---|
| #44 QA M4: cofnięcie komentarza działa w Word online | 4 Decyzje, raport i wydanie | #45 | 2026-12-30 |
| #40 QA M4: panel ISKT nie gubi niezapisanych zmian | 4 Decyzje, raport i wydanie | #43 | 2026-12-29 |
| #41 QA M4: panel w Wordzie wychodzi z błędu odczytu środowiska | 4 Decyzje, raport i wydanie | #42 | 2026-12-29 |
| #38 QA M4: dane do ustalenia, dlaczego Word online odmawia cofnięcia komentarza | 4 Decyzje, raport i wydanie | #39 | 2026-12-27 |
| #18 Dokumentacja wydania pokazowego | 4 Decyzje, raport i wydanie | #35 | 2026-12-27 |
| #17 Moje konto w panelu i dostępność całości | 4 Decyzje, raport i wydanie | #34 | 2026-12-27 |
| #16 Raport PDF | 4 Decyzje, raport i wydanie | #33 | 2026-12-27 |
| #15 Decyzje przy wynikach | 4 Decyzje, raport i wydanie | #32 | 2026-12-27 |
| #14 Wynik sprawdzenia i wzór zapisu | 3 Sprawdzenie umowy | #30 | 2026-12-27 |
| #13 Wybór listy i odczyt dokumentu z ostrzeżeniami | 3 Sprawdzenie umowy | #29 | 2026-12-27 |
| #12 Panel ISKT, przepisy, listy, testy i publikacja | 3 Sprawdzenie umowy | #28 | 2026-12-27 |
| #11 Silnik szukania zapisów i lista przykładowa | 3 Sprawdzenie umowy | #27 | 2026-12-27 |
| #10 Logowanie w Wordzie i ekrany dostępu | 2 Konto i dostęp | #25 | 2026-12-27 |
| #9 Konto w serwisie Redacty | 2 Konto i dostęp | #23 | 2026-12-27 |
| #8 Panel ISKT, klienci, osoby i licencje | 2 Konto i dostęp | #24 | 2026-12-27 |
| #7 Baza klientów, ról i licencji oraz kontrola dostępu w API | 2 Konto i dostęp | #21 | 2026-12-26 |
| #6 Próba możliwości Worda | 1 Szkielet i próba w Wordzie | #20 | 2026-12-26 |
| #5 Szkielet repo z lokalnym HTTPS, bazą, testami i CI | 1 Szkielet i próba w Wordzie | #19 | 2026-12-26 |
<!-- historia:end -->
