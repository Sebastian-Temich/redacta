# redacta

Redacta: wtyczka do Worda, która sprawdza dokumenty pod kątem RODO i AI Act

Status: [docs/Projekt.md](docs/Projekt.md) (etap, postęp, co czeka na właściciela).

## Cel

Redacta sprawdza w Wordzie, czy umowa powierzenia ma zapisy wymagane przez RODO. Pokazuje braki, podaje
podstawę prawną i proponuje wzór zapisu, a na końcu tworzy raport PDF. Jest dla urzędników, inspektorów
ochrony danych i prawników. Tekst dokumentu nie opuszcza komputera, a treść zapisów ocenia człowiek.

Szczegóły: [specyfikacja](docs/00-intake/specyfikacja.md).

## Zakres

W zakresie wersji pokazowej ([karty funkcji](docs/00-intake/funkcje/)):

- konto, logowanie w Wordzie i licencje,
- panel ISKT: organizacje, osoby, przepisy i listy kontrolne,
- sprawdzenie umowy powierzenia, decyzje przy wynikach i raport PDF.

Poza zakresem: ocena treści przez AI, wdrożenie w internecie, inne listy niż „Umowa powierzenia”, płatności.

## Stack

| Obszar | Wybór |
|---|---|
| Typ projektu | Wtyczka Office (Word) z serwisem i panelem ISKT |
| Framework | TypeScript, Office.js, React, Vite, Astro, Supabase |
| Hosting | Lokalnie na iMacu |

## Uruchomienie

```bash
# instalacja, testy i start lokalny: komendy z „Stack (kontrakt)” w AGENTS.md
```

## Środowiska

| Środowisko | Adres | Wdrożenie |
|---|---|---|
| Lokalne | uzupełni zadanie szkieletu | na iMacu |
| Staging | brak | późniejsze zlecenie |
| Produkcja | brak | później, wyłącznie właściciel (`scripts/deploy-prod.sh`) |

## Jak powstaje ten projekt

Projekt prowadzą agenci AI Software House: [docs/proces.md](docs/proces.md).
