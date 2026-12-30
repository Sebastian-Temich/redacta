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
  18 zadań tego zlecenia: #49–#60, #68, #74, #78, #79, #84 i #86.
- [x] `techniczna/` zawiera listę migracji i plan rollbacku
  `techniczna/pokaz.md`: 5 nowych migracji i plan rollbacku.

## Funkcjonalność

- [x] Aplikacja uruchamia się według dokumentacji technicznej
  CI: lokalny Supabase, zbudowane aplikacje i testy E2E w chromium i webkit (PR #87, przebieg 52795191038, próba 2;
  próba 1 nie zainstalowała jednej przeglądarki).
  Właściciel zaktualizował lokalną wersję na iMacu 2026-12-30 i potwierdził: aplikacja, logowanie, klient i administrator
  działają.
- [x] Wdrożenie przez `scripts/deploy-prod.sh` jest opisane dla właściciela (w pilocie bez deployu prod)
  `techniczna/pokaz.md`: w tym wydaniu nie ma wdrożenia, a warunki publikacji są wypisane.

## Checklisty jakości

- [x] `metryki.md` jest uzupełniony
- [x] Przekazanie do eksploatacji jest opisane w dokumentacji wydania
  `produktowa/uzytkownik.md`, „Obsługa i eksploatacja”.

## Checkpoint

- [x] Review etapu dało PASS (zaznacza reviewer, nie autor)
  PASS w PR #88, commit 8a95a0e.
- [x] Właściciel odebrał projekt
  Odebrane 2026-12-30 (`docs/decyzje.md`). Poniższe sprawdzenia właściciel robi później.
  Do sprawdzenia: scenariusze O-11–O-18 oraz w Word online próby 5, 6, 10 i 11 i „Wstaw zapis”.
  Próby 5, 6 i 11 były 2026-12-30 nieudane. Poprawka #86 działa na atrapie, w prawdziwym Wordzie nie jest sprawdzona,
  a przyczyna błędów nie jest potwierdzona.
<!-- tylko-tryb:L -->
- [ ] Checkpoint 2 zaliczony
<!-- /tylko-tryb -->
