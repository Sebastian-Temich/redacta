---
etap: 08-qa
status: in-progress
iteracja: 0
akceptacja_wlasciciela: false
---

# DoD: QA zbiorcze

## Dokumentacja

- [ ] Raport QA powstał dla każdego kamienia milowego
  Kamień 5: `raport-M5.md`, kamień 6: `raport-M6.md`. Pole do zaznaczenia po kamieniu 7.

## Funkcjonalność

- [ ] Testy E2E przechodzą (chromium + webkit)
  Kamień 5: 102/102 w każdej przeglądarce. Kamień 6: 105/105 w każdej przeglądarce.
- [ ] Integracja i zgodność z wymaganiami są sprawdzone
  Kamień 5: O-11, O-12 i O-13, kamień 6: O-14, O-15 i O-16, sprawdzone na atrapie Worda.
- [ ] Błędy z QA są issue i zostały zamknięte
  Kamień 5: QA-M5-1, kamień 6: QA-M6-1 i QA-M6-2, do zamknięcia.

## Checklisty jakości

- [ ] Nie ma otwartych zgłoszeń krytycznych ani istotnych
- [ ] Bezpieczeństwo i sekrety są sprawdzone
  Kamień 5: gitleaks i kontrola danych bez uwag, strony bez połączeń z cudzymi serwerami.

## Checkpoint

- [-] Review etapu (nie dotyczy: raport QA nie ma review etapu, merge po zielonym CI)
