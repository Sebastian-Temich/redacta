---
etap: 08-qa
status: in-progress
iteracja: 0
akceptacja_wlasciciela: false
---

# DoD: QA zbiorcze

## Dokumentacja

- [x] Raport QA powstał dla każdego kamienia milowego
  Kamień 5: `raport-M5.md`, kamień 6: `raport-M6.md`, kamień 7: `raport-M7.md`.

## Funkcjonalność

- [x] Testy E2E przechodzą (chromium + webkit)
  Kamień 5: 102/102 w każdej przeglądarce. Kamień 6: 105/105. Kamień 7: 107/107.
- [x] Integracja i zgodność z wymaganiami są sprawdzone
  Kamień 5: O-11, O-12 i O-13, kamień 6: O-14, O-15 i O-16, sprawdzone na atrapie Worda. Kamień 7: O-17. O-18 w prawdziwym Wordzie przechodzi właściciel przy odbiorze.
- [x] Błędy z QA są issue i zostały zamknięte
  Kamień 5: QA-M5-1 (#74), kamień 6: QA-M6-1 (#78) i QA-M6-2 (#79), kamień 7: QA-M7-1 (#84). Wszystkie zamknięte.

## Checklisty jakości

- [x] Nie ma otwartych zgłoszeń krytycznych ani istotnych
  Przyczyna jednorazowego zastoju API w CI nadal nie jest znana; #84 dodaje dane, które ją pokażą, gdy się powtórzy.
- [x] Bezpieczeństwo i sekrety są sprawdzone
  Kamień 5: gitleaks i kontrola danych bez uwag, strony bez połączeń z cudzymi serwerami. Kamień 7: gitleaks bez uwag, a testy API sprawdzają, że logi zapisów nie mają adresów ani tokenów.

## Checkpoint

- [-] Review etapu (nie dotyczy: raport QA nie ma review etapu, merge po zielonym CI)
