---
projekt: redacta
tryb: M
cykl: "M4-anonimizacja"
etap_opis: "Specyfikacja"
postep_etapy: "0/5"
postep_zadania: "0/3"
czeka_na_ciebie: 2
eskalacje: 1
nastepny_krok: "Twoja odpowiedź: E-009 (#115): Brak dostępu do materiałów pomiaru i karty W-09"
ostatnia_synchronizacja: 2026-12-31T17:33:54Z
---

# redacta

<!-- Plik generuje scripts/sync-status.sh przy każdej zmianie stanu. Nie edytuj go ręcznie. -->

## Gdzie jesteśmy

- **Etap:** Specyfikacja
- **Cykl:** M4-anonimizacja (od 2026-12-31); wcześniejsze: [M1](cykle/M1/cykl.md), [M2-nowy-wyglad](cykle/M2-nowy-wyglad/cykl.md), [M3-sprawdz-dokument](cykle/M3-sprawdz-dokument/cykl.md)
- **Postęp:** Etapy 0/5 · Zadania 0/3 w bieżącym zleceniu (łącznie 47)
- **Co się dzieje:** #111 Panel ISKT pokazuje dane od razu i wysyła mniej zapytań (worker, iteracja 2, od 32 min); #112 Przycisk na wstążce Worda nazywa się „Sprawdź dokument” (review, od 31 min); #115 Porównanie wykrywania danych: reguły, model i oba razem (eskalacja, od 2 min)
- **Następny krok:** Twoja odpowiedź: E-009 (#115): Brak dostępu do materiałów pomiaru i karty W-09
- **Szacowany czas:** ok. 50 min pracy agentów (3 zadań, średnio 50 min na zadanie, 3 równolegle; orientacyjnie)

## Czeka na Ciebie

1. E-009 (#115): Brak dostępu do materiałów pomiaru i karty W-09 (czeka 1 min)  
   Wpisz orkiestratorowi: `E-009: A`  
   A: zgoda, aby skrypt pomiaru uruchamiany przez node czytał model-herbert i umowy-slepe z /Users/Shared/sh/stan/redacta-dane, a karta W-09 trafia na main (proponowana); B: orkiestrator kopiuje model, umowy i kartę do worktree 115 do katalogu ignorowanego przez git; C: pomiar na modelu i umowach uruchamia orkiestrator gotowym poleceniem z README, worker opisuje wyniki
2. Odbiór zlecenia S #112 Przycisk na wstążce Worda nazywa się „Sprawdź dokument” (PR #113, review PASS) (czeka 8 min)  
   Wpisz orkiestratorowi: `odbieram #112`  
   albo: poprawki #112: CO ZMIENIĆ

## Zadania

### W realizacji (3)

| Zadanie | Kamień | Kto | Iteracja | PR | CI | Od |
|---|---|---|---|---|---|---|
| #111 Panel ISKT pokazuje dane od razu i wysyła mniej zapytań | - | worker | 2 | #114 | pending | 32 min |
| #112 Przycisk na wstążce Worda nazywa się „Sprawdź dokument” | - | review | 1 | #113 | pass | 31 min |
| #115 Porównanie wykrywania danych: reguły, model i oba razem | 9 Wykrywanie danych | eskalacja | 1 | - | - | 2 min |

### Zrobione w bieżącym zleceniu (0)

Jeszcze nic.

Wcześniejsze zlecenia (44 zadań): [Historia](historia.md).

## Eskalacje i pytania

| Nr | Rodzaj | Dotyczy | Powód |
|---|---|---|---|
| E-009 | eskalacja | #115 | Brak dostępu do materiałów pomiaru i karty W-09 |

Zamknięte (8): [E-001](07-realizacja/escalations/E-001.md), [E-002](07-realizacja/escalations/E-002.md), [E-003](07-realizacja/escalations/E-003.md), [E-004](07-realizacja/escalations/E-004.md), [E-005](07-realizacja/escalations/E-005.md), [E-006](07-realizacja/escalations/E-006.md), [E-007](07-realizacja/escalations/E-007.md), [E-008](07-realizacja/escalations/E-008.md).

## Dokumenty

- [Decyzje](decyzje.md)
- Poprzednie cykle: [M1](cykle/M1/cykl.md), [M2-nowy-wyglad](cykle/M2-nowy-wyglad/cykl.md), [M3-sprawdz-dokument](cykle/M3-sprawdz-dokument/cykl.md)
- [Historia](historia.md): punkt przekazania, dziennik etapów, wszystkie zadania
