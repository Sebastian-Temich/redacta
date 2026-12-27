---
etap: 08-qa
status: in-progress
iteracja: 0
akceptacja_wlasciciela: false
---

# DoD: QA zbiorcze

## Dokumentacja

- [ ] Raport QA powstał dla każdego kamienia milowego
  Kamień 1: `raport-M1.md`. Kamień 2: `raport-M2.md`. Pole zaznacza QA ostatniego kamienia.

## Funkcjonalność

- [ ] Testy E2E przechodzą (chromium + webkit)
  Kamień 1: 18/18 w każdej przeglądarce. Kamień 2: 39/39.
- [ ] Integracja i zgodność z wymaganiami są sprawdzone
  Kamień 1: sprawdzone na atrapie Worda; prawdziwy Word czeka na próbę właściciela.
  Kamień 2: O-2, O-3 i O-4 sprawdzone przez trzy aplikacje na atrapie Worda.
- [ ] Błędy z QA są issue i zostały zamknięte
  Kamienie 1 i 2: brak błędów krytycznych i istotnych.

## Checklisty jakości

- [ ] Nie ma otwartych zgłoszeń krytycznych ani istotnych
- [ ] Bezpieczeństwo i sekrety są sprawdzone
  Kamienie 1 i 2: gitleaks i kontrola danych bez uwag. Kamień 2: oddzielenie klientów w bazie i API.

## Checkpoint

- [-] Review etapu (nie dotyczy: raport QA nie ma review etapu, merge po zielonym CI)
