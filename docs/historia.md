# Historia projektu

Punkt przekazania wpisuje orkiestrator po kamieniu milowym, dziennik etapów `shctl stage`, a listę
zadań `scripts/sync-status.sh`.

## Punkt przekazania

2026-12-26T21:42Z: `shctl doctor` ok, 0 błędów, 52 GB wolne; uwagi: kopia w Obsidianie do odświeżenia, repo `sh-test-adopt` do usunięcia. PR #4 z zadaniami w review. Lista startowa bez otwartych pozycji.

- Autoryzacja: plan PR #3 i zgoda właściciela na kamień 2 przed próbą w Wordzie (`decyzje.md`).
- Następny krok: merge PR #4, issue z `zadania.yaml`, dispatch T1 (sam), potem T2, QA kamienia 1 i T3.
- Na później u właściciela: próba w Wordzie po T2, treść listy i umów testowych przed QA kamienia 3.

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

## Wszystkie zadania zrobione (2)

| Zadanie | Kamień | PR | Zamknięte |
|---|---|---|---|
| #6 Próba możliwości Worda | 1 Szkielet i próba w Wordzie | #20 | 2026-12-26 |
| #5 Szkielet repo z lokalnym HTTPS, bazą, testami i CI | 1 Szkielet i próba w Wordzie | #19 | 2026-12-26 |
<!-- historia:end -->
