---
projekt: redacta
tryb: M
cykl: "M4-anonimizacja"
etap_opis: "Realizacja, kamień 10 Anonimizacja dokumentu"
postep_etapy: "3/5"
postep_zadania: "1/7"
czeka_na_ciebie: 0
eskalacje: 0
nastepny_krok: "Dokończenie #120, #121, #122"
ostatnia_synchronizacja: 2027-01-02T15:24:48Z
---

# redacta

<!-- Plik generuje scripts/sync-status.sh przy każdej zmianie stanu. Nie edytuj go ręcznie. -->

## Gdzie jesteśmy

- **Etap:** Realizacja, kamień 10 Anonimizacja dokumentu
- **Cykl:** M4-anonimizacja (od 2026-12-31); wcześniejsze: [M1](cykle/M1/cykl.md), [M2-nowy-wyglad](cykle/M2-nowy-wyglad/cykl.md), [M3-sprawdz-dokument](cykle/M3-sprawdz-dokument/cykl.md)
- **Postęp:** Etapy 3/5 · Zadania 1/7 w bieżącym zleceniu (łącznie 53)
- **Co się dzieje:** #120 Wykrywanie danych regułami z pomiarem na nowych umowach (worker, od 0 min); #121 Kopia dokumentu .docx bez danych i kontrola zapisanego pliku (worker, od 0 min); #122 Niedokończone miejsca w wyniku i raporcie (worker, od 0 min)
- **Następny krok:** Dokończenie #120, #121, #122
- **Szacowany czas:** ok. 1 h 42 min pracy agentów (6 zadań, średnio 51 min na zadanie, 3 równolegle; orientacyjnie)

## Czeka na Ciebie

Nic. Agenci pracują sami.

## Zadania

### W realizacji (3)

| Zadanie | Kamień | Kto | Iteracja | PR | CI | Od |
|---|---|---|---|---|---|---|
| #120 Wykrywanie danych regułami z pomiarem na nowych umowach | 10 Anonimizacja dokumentu | worker | 1 | - | - | 0 min |
| #121 Kopia dokumentu .docx bez danych i kontrola zapisanego pliku | 10 Anonimizacja dokumentu | worker | 1 | - | - | 0 min |
| #122 Niedokończone miejsca w wyniku i raporcie | 10 Anonimizacja dokumentu | worker | 0 | - | - | 0 min |

### Zaplanowane (3)

| Zadanie | Kamień | Czeka na |
|---|---|---|
| #123 Ekran „Anonimizuj dokument” z listą danych i gotową kopią | 10 Anonimizacja dokumentu | #120, #121, #122 |
| #124 Przywracanie danych w dokumencie i usuwanie kluczy | 10 Anonimizacja dokumentu | #123 |
| #125 Dokumentacja anonimizacji i scenariusz pokazu | 10 Anonimizacja dokumentu | #120, #121, #122, #123, #124 |

### Zrobione w bieżącym zleceniu (1)

| Zadanie | Kamień | PR |
|---|---|---|
| #115 Porównanie wykrywania danych: reguły, model i oba razem | 9 Wykrywanie danych | #117 |

Wcześniejsze zlecenia (46 zadań): [Historia](historia.md).

## Eskalacje i pytania

Otwartych brak.

Zamknięte (9): [E-001](07-realizacja/escalations/E-001.md), [E-002](07-realizacja/escalations/E-002.md), [E-003](07-realizacja/escalations/E-003.md), [E-004](07-realizacja/escalations/E-004.md), [E-005](07-realizacja/escalations/E-005.md), [E-006](07-realizacja/escalations/E-006.md), [E-007](07-realizacja/escalations/E-007.md), [E-008](07-realizacja/escalations/E-008.md), [E-009](07-realizacja/escalations/E-009.md).

## Dokumenty

- [Specyfikacja](00-intake/specyfikacja.md)
- [Lista startowa](00-intake/lista-startowa.md)
- [Plan](04-plan/plan.md)
- [Decyzje](decyzje.md)
- Karty funkcji: [W-09](00-intake/funkcje/W-09.md), [W-26](00-intake/funkcje/W-26.md), [W-27](00-intake/funkcje/W-27.md)
- Poprzednie cykle: [M1](cykle/M1/cykl.md), [M2-nowy-wyglad](cykle/M2-nowy-wyglad/cykl.md), [M3-sprawdz-dokument](cykle/M3-sprawdz-dokument/cykl.md)
- [Historia](historia.md): punkt przekazania, dziennik etapów, wszystkie zadania
