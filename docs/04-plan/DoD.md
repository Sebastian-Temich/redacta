---
etap: 04-plan
status: done
iteracja: 2
akceptacja_wlasciciela: true
---

# DoD: Plan

Jeden dokument `plan.md`: krótka architektura i plan kamieni milowych (szablon `docs/_szablony/plan.md`).

## Dokumentacja

- [x] `plan.md` ma krótką architekturę: moduły, model danych, bezpieczeństwo, środowiska
- [x] `plan.md` ma kamienie milowe jako pionowe przekroje
- [x] `plan.md` ma 5–10 scenariuszy odbioru, zakres autoryzacji i jeden następny krok
- [x] Ważne decyzje i obszary ryzyka mają ADR w `adr/`
- [x] Sekcja „Stack (kontrakt)” w `AGENTS.md` jest uzupełniona

## Funkcjonalność

- [x] Każde wymaganie ze specyfikacji ma kamień milowy
- [x] Każda funkcja ma wskazany punkt wejścia (strona, trasa, komenda, endpoint)
- [x] Pierwszy kamień zaczyna się od szkieletu projektu (istnieje z cyklu M1; kamień 8 od kontraktu i silnika), ostatni kończy dokumentacją wydania

## Checklisty jakości

- [x] Migracje zgodne wstecz są zasadą modelu danych
- [x] Zadania właściciela są w planie: konta prod i staging, DNS, `STAGING_DB_URL`, zmienne prod w Vercel oraz kroki typu projektu

## Checkpoint

- [x] Review etapu dało PASS (PR #91, commit `017a9ea`)
- [-] Właściciel zaakceptował plan (nie dotyczy: właściciel 2026-12-30 upoważnił orkiestratora do zatwierdzenia planu w nocy, `decyzje.md`; przegląd planu trwa do odbioru)
<!-- tylko-tryb:L -->
- [ ] Checkpoint 1 zaliczony
<!-- /tylko-tryb -->
