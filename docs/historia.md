# Historia projektu

Punkt przekazania wpisuje orkiestrator po kamieniu milowym, dziennik etapów `shctl stage`, a listę
zadań `scripts/sync-status.sh`.

## Punkt przekazania

2026-12-26T23:17Z: `shctl doctor` ok, 0 błędów, 49 GB wolne; uwagi: kopia w Obsidianie do odświeżenia, repo `sh-test-adopt` do usunięcia.

- Kamień 1 zakończony: #5 i #6 scalone, QA PASS (`docs/08-qa/raport-M1.md`), błędów krytycznych i istotnych brak. Prawdziwy Word niesprawdzony: czeka na próbę właściciela (O-1, `docs/07-realizacja/proba-word.md`).
- Kamień 2 trwa: #7 w iteracji 2, PR #21. Eskalacji brak.
- Limit Codexa do 27 grudnia 3:06 czasu lokalnego; review robi wtedy Claude (`gdy_limit: drugi_silnik`).
- Autoryzacja: plan PR #3 i zgoda właściciela na kamień 2 przed próbą w Wordzie (`decyzje.md`).
- Następny krok: CI i review PR #21, zamknięcie #7, potem #8 i #9 równolegle, #10 i QA kamienia 2.
- U właściciela: próba w Wordzie i decyzja W-01/K5; treść listy i umów testowych przed QA kamienia 3.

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

<!-- historia:start -->
<!-- Blok generuje scripts/sync-status.sh. Nie edytuj go ręcznie. -->

## Wszystkie zadania zrobione (6)

| Zadanie | Kamień | PR | Zamknięte |
|---|---|---|---|
| #10 Logowanie w Wordzie i ekrany dostępu | 2 Konto i dostęp | #25 | 2026-12-27 |
| #9 Konto w serwisie Redacty | 2 Konto i dostęp | #23 | 2026-12-27 |
| #8 Panel ISKT, klienci, osoby i licencje | 2 Konto i dostęp | #24 | 2026-12-27 |
| #7 Baza klientów, ról i licencji oraz kontrola dostępu w API | 2 Konto i dostęp | #21 | 2026-12-26 |
| #6 Próba możliwości Worda | 1 Szkielet i próba w Wordzie | #20 | 2026-12-26 |
| #5 Szkielet repo z lokalnym HTTPS, bazą, testami i CI | 1 Szkielet i próba w Wordzie | #19 | 2026-12-26 |
<!-- historia:end -->
