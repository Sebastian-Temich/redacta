# Historia projektu

Punkt przekazania wpisuje orkiestrator po kamieniu milowym, dziennik etapów `shctl stage`, a listę
zadań `scripts/sync-status.sh`.

## Punkt przekazania

2026-12-27T05:36Z: `shctl doctor` ok, 0 błędów, 46 GB wolne; uwagi: kopia w Obsidianie do odświeżenia, repo `sh-test-adopt` do usunięcia.

- Kamień 3 zakończony: #11–#14 scalone, QA PASS (`docs/08-qa/raport-M3.md`, PR #31), zgłoszeń brak. QA na liście przykładowej: prawdziwa lista i umowy testowe to warunek odbioru (`decyzje.md`). Kamienie 1 i 2 zakończone wcześniej.
- Prawdziwy Word niesprawdzony: czeka na próbę właściciela (O-1, `docs/07-realizacja/proba-word.md`).
- Kamień 4 trwa: #15 u workera, potem #16, #17 i #18 po kolei. Eskalacji brak.
- Lokalna baza zatrzymana: `shctl db start` pada na szablonach poczty. Poprawka gotowa poza repo, czeka na PR w `sh-system` (blok dla właściciela, potem „gotowe: shctl”).
- Limit Codexa do 27 grudnia 8:04 czasu lokalnego; review robi wtedy Claude (`gdy_limit: drugi_silnik`).
- Autoryzacja: plan PR #3 i zgoda właściciela na kamień 2 przed próbą w Wordzie (`decyzje.md`).
- Następny krok: PR #15, CI, review, zamknięcie, potem #16.
- U właściciela: blok `shctl`; próba w Wordzie i decyzja W-01/K5; zatwierdzenie treści listy i umów testowych przed odbiorem; opcjonalnie E-002 i nazwa przycisku.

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

<!-- historia:start -->
<!-- Blok generuje scripts/sync-status.sh. Nie edytuj go ręcznie. -->

## Wszystkie zadania zrobione (14)

| Zadanie | Kamień | PR | Zamknięte |
|---|---|---|---|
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
