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
  8 zadań tego zlecenia: #93–#99 i #108.
- [x] `techniczna/` zawiera listę migracji i plan rollbacku
  `techniczna/pokaz.md`: 2 nowe migracje i plan rollbacku.

## Funkcjonalność

- [x] Aplikacja uruchamia się według dokumentacji technicznej
  CI: lokalny Supabase, zbudowane aplikacje i testy E2E w chromium i webkit (PR #109, przebiegi 52857012532
  i 52858565475, oba zielone za pierwszą próbą).
  Niesprawdzone: komend aktualizacji i wczytania przeglądu z pliku nikt jeszcze nie wykonał na iMacu właściciela,
  a nowych ekranów i raportu nikt nie oglądał w prawdziwym Wordzie. Robi to właściciel przy odbiorze (O-19–O-25).
- [x] Wdrożenie przez `scripts/deploy-prod.sh` jest opisane dla właściciela (w pilocie bez deployu prod)
  `techniczna/pokaz.md`: w tym wydaniu nie ma wdrożenia, a warunki publikacji są wypisane.

## Checklisty jakości

- [x] `metryki.md` jest uzupełniony
- [x] Przekazanie do eksploatacji jest opisane w dokumentacji wydania
  `techniczna/pokaz.md`, „Przekazanie do eksploatacji”, i `produktowa/uzytkownik.md`, „Obsługa i eksploatacja”.

## Checkpoint

- [x] Review etapu dało PASS (zaznacza reviewer, nie autor)
  PASS w PR #110, commit 5d1cccd.
- [x] Właściciel odebrał projekt
  Odebrane 2026-12-31 (`docs/decyzje.md`): właściciel zaktualizował wersję na iMacu, wczytał przegląd i potwierdził, że działa.
  Uwagi: start bazy wymagał obejścia, a panel ISKT wolno się ładuje. Obie są w `docs/backlog-drobne.md`.
<!-- tylko-tryb:L -->
- [ ] Checkpoint 2 zaliczony
<!-- /tylko-tryb -->
