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

Potrzebne: Node 26, pnpm, Docker i `shctl`.

```bash
pnpm install --frozen-lockfile
shctl db start --projekt redacta   # lokalny Supabase: baza, logowanie, API, skrzynka pocztowa
pnpm dev                           # aplikacje pod https://localhost:3443
```

| Adres | Co to jest |
|---|---|
| `https://localhost:3443/` | serwis |
| `https://localhost:3443/iskt/` | panel ISKT |
| `https://localhost:3443/panel/` | panel, który otwiera się w Wordzie |
| `https://localhost:3443/api/health` | sprawdzenie, czy API działa |
| `http://127.0.0.1:55624` | lokalna skrzynka z kodami i zaproszeniami |

Port zmienia zmienna `REDACTA_PORT` w `.env.local` (nazwy wszystkich zmiennych: `.env.example`). Port 443 nie jest
domyślny, bo macOS nie pozwala zwykłemu użytkownikowi zająć go na samym `127.0.0.1`.

Przy pierwszym uruchomieniu powstaje certyfikat w `~/.redacta/certyfikaty/localhost/`, poza repo. Przeglądarka
ostrzega o nim, dopóki właściciel nie doda pliku `redacta-ca.crt` do zaufanych. Obok leży `redacta-manifest.xml`,
czyli plik instalacji wtyczki dla tego adresu.

Pozostałe polecenia:

| Polecenie | Działanie |
|---|---|
| `pnpm lint` | styl i typowe błędy |
| `pnpm typecheck` | typy |
| `pnpm test` | testy jednostkowe |
| `pnpm build` | budowanie aplikacji do `apps/*/dist` |
| `pnpm podglad` | zbudowana wersja pod tym samym adresem co `pnpm dev`; najpierw `pnpm build` |
| `pnpm test:e2e` | testy w przeglądarkach, uruchamia je CI |
| `pnpm manifest:waliduj` | sprawdzenie manifestu przez walidator Microsoftu |
| `shctl db reset --projekt redacta` | baza od zera; kasuje dane wpisane w panelu ISKT |

### Tryb sieci lokalnej

`pnpm dev` i `pnpm podglad` słuchają tylko na `127.0.0.1`, więc inne komputery ich nie widzą. Do prób w Wordzie na
drugim Macu służy osobne polecenie:

```bash
pnpm dev:siec
```

Polecenie buduje aplikacje, tworzy certyfikat i manifest dla nazwy iMaca (`NAZWA.local`) i podaje aplikacje pod
`https://NAZWA.local:3443`. Inną nazwę ustawia `REDACTA_NAZWA_SIECI`. Tryb wyłącza Ctrl+C.

- Na drugi komputer przenieś tylko `redacta-ca.crt` i `redacta-manifest.xml` z katalogu, który wypisze polecenie.
  Plik `serwer.key` zostaje na iMacu.
- Przez ten adres działają tylko aplikacje i `/api/`. Baza, Studio, skrzynka i Supabase Auth nie są przekazywane.
- Używaj tego trybu tylko w zaufanej sieci i na dokumentach fikcyjnych.

### Sprawdzenie portów Supabase z sieci

Docker wystawia porty lokalnego Supabase na wszystkich interfejsach komputera, więc bez zapory drugi Mac może sięgnąć
do bazy, Studio i skrzynki z pominięciem aplikacji. Przed próbą sprawdź to **na drugim Macu**, przy uruchomionym
Supabase na iMacu:

```bash
for p in $(seq 55621 55629); do nc -z -G 2 NAZWA.local $p && echo "$p OTWARTY"; done
```

Brak wierszy „OTWARTY” oznacza, że porty są niedostępne. Jeśli jakiś jest otwarty, właściciel blokuje je na iMacu
w Terminalu (reguła działa do restartu komputera):

```bash
echo "block drop in quick on ! lo0 proto tcp from any to any port 55621:55629" | sudo pfctl -a com.apple/redacta -f -
sudo pfctl -e
```

Potem powtórz sprawdzenie na drugim Macu. Próbę zaczynaj dopiero, gdy wszystkie porty są zamknięte. Zdjęcie reguły:
`sudo pfctl -a com.apple/redacta -F rules`.

## Środowiska

| Środowisko | Adres | Wdrożenie |
|---|---|---|
| Lokalne | `https://localhost:3443` | na iMacu, `pnpm dev` |
| Staging | brak | późniejsze zlecenie |
| Produkcja | brak | później, wyłącznie właściciel (`scripts/deploy-prod.sh`) |

## Jak powstaje ten projekt

Projekt prowadzą agenci AI Software House: [docs/proces.md](docs/proces.md).
