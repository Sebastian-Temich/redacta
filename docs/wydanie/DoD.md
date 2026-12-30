---
etap: wydanie
status: done
iteracja: 0
akceptacja_wlasciciela: true
---

# DoD: Odbiór i dokumentacja

## Dokumentacja

- [x] `techniczna/` zawiera dokumentację w krótkiej formie
  `techniczna/pokaz.md`.
- [x] `produktowa/` zawiera dokumentację w krótkiej formie
  `produktowa/uzytkownik.md`.
<!-- tylko-tryb:L -->
- [ ] `architektoniczna/` zawiera dokumentację
<!-- /tylko-tryb -->
- [x] `CHANGELOG.md` obejmuje wszystkie zadania
  18 zadań: #5–#18 oraz poprawki po QA M4: #38 i #44 z prób w Word online, #40 i #41 z backlogu.
- [x] `techniczna/` zawiera listę migracji i plan rollbacku
  `techniczna/pokaz.md`, „Lista migracji” (7 z 7 plików) i „Plan rollbacku”.

## Funkcjonalność

- [x] Aplikacja uruchamia się według dokumentacji technicznej
  CI, przebieg 52648568085 (PR #45, commit `9b2c887`): instalacja, lokalny Supabase, zbudowane aplikacje i podgląd. Testy E2E zakładają administratora,
  organizację, licencję i konto z zaproszenia, potem logują się w panelu Worda (atrapa).
  Na iMacu właściciel uruchomił bazę, API, panel ISKT i wtyczkę w Word online. Całej instrukcji nikt jeszcze nie przeszedł.
  Próba 8 w Word online po #44 nie jest potwierdzona. Decyzją właściciela z 2026-12-30 (`docs/decyzje.md`) próby 8 i 10–12,
  akceptacja treści i import listy oraz przejście pokazu przechodzą do następnego zlecenia.
- [x] Wdrożenie przez `scripts/deploy-prod.sh` jest opisane dla właściciela (w pilocie bez deployu prod)
  `techniczna/pokaz.md`, „Wdrożenie”: w tym wydaniu nie ma wdrożenia, produkcja to osobne zlecenie.

## Checklisty jakości

- [x] `metryki.md` jest uzupełniony
  18 zadań oraz przyczyny uwag z review i QA czterech kamieni.
- [x] Przekazanie do eksploatacji jest opisane w dokumentacji wydania
  `produktowa/uzytkownik.md`, „Obsługa i eksploatacja”; `techniczna/pokaz.md`, „Monitoring” i „Znane ograniczenia”.

## Checkpoint

- [x] Review etapu dało PASS (zaznacza reviewer, nie autor)
  PR #37, commit `49d60b3`, komentarz z `shctl review run`.
- [-] Właściciel odebrał projekt (nie dotyczy: właściciel zamknął wydanie pokazowe wariantem A i kazał iść dalej, `docs/decyzje.md` z 2026-12-30; odbiór na prawdziwym Wordzie jest w następnym zleceniu)
<!-- tylko-tryb:L -->
- [ ] Checkpoint 2 zaliczony
<!-- /tylko-tryb -->
