---
projekt: redacta
tryb: M
cykl: "M2-nowy-wyglad"
etap_opis: "Realizacja, kamień 5 Nowy wygląd"
postep_etapy: "3/5"
postep_zadania: "2/12"
czeka_na_ciebie: 0
eskalacje: 0
nastepny_krok: "Dokończenie #51, #52, #55, potem #53"
ostatnia_synchronizacja: 2026-12-30T03:09:29Z
---

# redacta

<!-- Plik generuje scripts/sync-status.sh przy każdej zmianie stanu. Nie edytuj go ręcznie. -->

## Gdzie jesteśmy

- **Etap:** Realizacja, kamień 5 Nowy wygląd
- **Cykl:** M2-nowy-wyglad (od 2026-12-30); wcześniejsze: [M1](cykle/M1/cykl.md)
- **Postęp:** Etapy 3/5 · Zadania 2/12 w bieżącym zleceniu (łącznie 30)
- **Co się dzieje:** #51 Konto w serwisie w nowym wyglądzie (worker, iteracja 3, od 58 min); #52 Panel w Wordzie w nowym wyglądzie (review, od 58 min); #55 Baza typów klientów, demo, próśb i zapisów (worker, od 5 min)
- **Następny krok:** Dokończenie #51, #52, #55, potem #53
- **Szacowany czas:** ok. 3 h 8 min pracy agentów (10 zadań, średnio 47 min na zadanie, 3 równolegle; orientacyjnie)

## Czeka na Ciebie

Nic. Agenci pracują sami.

## Zadania

### W realizacji (3)

| Zadanie | Kamień | Kto | Iteracja | PR | CI | Od |
|---|---|---|---|---|---|---|
| #51 Konto w serwisie w nowym wyglądzie | 5 Nowy wygląd | worker | 3 | #62 | pending | 58 min |
| #52 Panel w Wordzie w nowym wyglądzie | 5 Nowy wygląd | review | 1 | #64 | pending | 58 min |
| #55 Baza typów klientów, demo, próśb i zapisów | 6 Typy klientów i demo | worker | 1 | - | - | 5 min |

### Gotowe do startu (1)

| Zadanie | Kamień | Zależności |
|---|---|---|
| #53 Pięć poradników i dane dla wyszukiwarek | 5 Nowy wygląd | #50 ✓ |

### Zaplanowane (6)

| Zadanie | Kamień | Czeka na |
|---|---|---|
| #54 Panel ISKT w nowym wyglądzie | 5 Nowy wygląd | #51 |
| #56 Wybór dostępu i demo w serwisie | 6 Typy klientów i demo | #51, #55 |
| #57 Oczekujące i typy klientów w panelu ISKT | 6 Typy klientów i demo | #54, #56 |
| #58 Limit demo w panelu Worda | 6 Typy klientów i demo | #52, #56 |
| #59 Zapis na listę oczekujących na start | 7 Zapisy na start i wydanie | #53, #57, #58 |
| #60 Dokumentacja wydania i scenariusz pokazu | 7 Zapisy na start i wydanie | #59 |

### Zrobione w bieżącym zleceniu (2)

| Zadanie | Kamień | PR |
|---|---|---|
| #50 Strona główna z menu i stopką | 5 Nowy wygląd | #63 |
| #49 Wspólny wygląd trzech aplikacji | 5 Nowy wygląd | #61 |

Wcześniejsze zlecenia (18 zadań): [Historia](historia.md).

## Eskalacje i pytania

Otwartych brak.

Zamknięte (3): [E-001](07-realizacja/escalations/E-001.md), [E-002](07-realizacja/escalations/E-002.md), [E-003](07-realizacja/escalations/E-003.md).

## Dokumenty

- [Specyfikacja](00-intake/specyfikacja.md)
- [Lista startowa](00-intake/lista-startowa.md)
- [Plan](04-plan/plan.md)
- [Decyzje](decyzje.md)
- Karty funkcji: [W-16](00-intake/funkcje/W-16.md), [W-17](00-intake/funkcje/W-17.md), [W-20](00-intake/funkcje/W-20.md), [W-21](00-intake/funkcje/W-21.md), [W-22](00-intake/funkcje/W-22.md), [W-23](00-intake/funkcje/W-23.md), [W-24](00-intake/funkcje/W-24.md)
- Poprzednie cykle: [M1](cykle/M1/cykl.md)
- [Historia](historia.md): punkt przekazania, dziennik etapów, wszystkie zadania
