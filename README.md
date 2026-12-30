# redacta

Redacta: wtyczka do Worda, która sprawdza dokumenty pod kątem RODO i AI Act

Status: [docs/Projekt.md](docs/Projekt.md) (etap, postęp, co czeka na właściciela).

## Cel

Redacta sprawdza w Wordzie, czy umowa powierzenia ma zapisy wymagane przez RODO. Pokazuje braki, podaje
podstawę prawną i proponuje wzór zapisu, a na końcu tworzy raport PDF. Jest dla urzędników, inspektorów
ochrony danych i prawników. Tekst dokumentu nie opuszcza komputera, a treść zapisów ocenia człowiek.

Szczegóły: [specyfikacja bieżącego zlecenia](docs/00-intake/specyfikacja.md) i
[specyfikacja wersji pokazowej](docs/cykle/M1/00-intake/specyfikacja.md).

## Zakres

W zakresie wersji pokazowej ([karty funkcji](docs/cykle/M1/00-intake/funkcje/)):

- konto, logowanie w Wordzie i licencje,
- panel ISKT: organizacje, osoby, przepisy i listy kontrolne,
- sprawdzenie umowy powierzenia, decyzje przy wynikach i raport PDF.

Bieżące zlecenie ([karty funkcji](docs/00-intake/funkcje/)): nowy wygląd, osoby indywidualne, firmy i samorządy, demo
oraz zapis na listę oczekujących.

Poza zakresem: ocena treści przez AI, wdrożenie w internecie, inne listy niż „Umowa powierzenia”, płatności.

## Stack

| Obszar | Wybór |
|---|---|
| Typ projektu | Wtyczka Office (Word) z serwisem i panelem ISKT |
| Framework | TypeScript, Office.js, React, Vite, Astro, Supabase |
| Hosting | Lokalnie na iMacu |

## Dokumentacja wydania

- [Przygotowanie pokazu](docs/cykle/M1/wydanie/techniczna/pokaz.md): start, konta, instalacja wtyczki, sprzątanie, migracje i powrót
  do poprzedniej wersji.
- [Instrukcja użytkownika](docs/cykle/M1/wydanie/produktowa/uzytkownik.md): od otwarcia umowy do raportu i czego Redacta nie
  sprawdza.

Wtyczki nie sprawdzono jeszcze w żadnej wersji Worda. Próby i ich wyniki: [proba-word.md](docs/07-realizacja/proba-word.md).

## Uruchomienie

Potrzebne: Node 26, pnpm, uruchomiony Docker Desktop i `shctl`. Gdy Terminal nie zna komendy `pnpm`, zainstaluj wersję
używaną w projekcie: `npm install --global pnpm@12.16.1`.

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

Bez `.env.local` aplikacje działają z ustawieniami domyślnymi. Plik jest potrzebny do założenia pierwszego administratora
i do eksportu danych:

```bash
cp -n .env.example .env.local       # nie nadpisuje istniejącego pliku
shctl db status --projekt redacta   # lokalne klucze do wpisania w .env.local
```

Kluczy nie wklejaj do repo, zgłoszeń ani wiadomości. Potem załóż konto administratora (działa tylko, gdy nie ma jeszcze
żadnego):

```bash
pnpm administrator --email adres@przyklad.pl --imie "Imię Nazwisko"
```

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
| `pnpm proba` | buduje wersję z ekranem „Próba” do prób w Wordzie; przed `pnpm podglad` uruchom ponownie `pnpm build` |
| `pnpm test:e2e` | testy w przeglądarkach, uruchamia je CI |
| `pnpm manifest:waliduj` | sprawdzenie manifestu przez walidator Microsoftu |
| `shctl db reset --projekt redacta` | baza od zera; kasuje dane wpisane w panelu ISKT |

### Eksport i import danych

Eksport zapisuje przepisy, listy z wersjami, dokumenty testowe i ustawienie własnych szkiców. Nie obejmuje kont,
organizacji, sprawdzeń ani dziennika. W `.env.local` ustaw `REDACTA_DANE_DIR` na pełną ścieżkę katalogu poza
repozytoriami git.

```bash
pnpm dane:eksport
```

Import działa tylko w bazie bez przepisów, wersji list i dokumentów testowych, czyli zwykle po resecie. Reset trwale kasuje
całą bazę, także konta i organizacje, więc najpierw sprawdź plik eksportu:

```bash
shctl db reset --projekt redacta
pnpm dane:import                    # najnowszy plik; inny: --plik NAZWA
```

Plik zawiera treść list. Nie dodawaj go do tego publicznego repo.

### Tryb sieci lokalnej

`pnpm dev`, `pnpm podglad` i `pnpm proba` słuchają tylko na `127.0.0.1`, więc inne komputery ich nie widzą. Do pokazu w
Wordzie na drugim Macu służy osobne polecenie:

```bash
pnpm dev:siec
```

Do samych prób Worda jest `pnpm proba:siec`: robi to samo, ale z ekranem „Próba”.

**Przed włączeniem** sprawdź porty bazy według następnej części: Supabase wystawia porty 55621–55629 na sieć lokalną.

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

Redacta działa **tylko lokalnie**, na iMacu. Nie ma wersji w internecie.

| Środowisko | Adres | Wdrożenie |
|---|---|---|
| Lokalne | `https://localhost:3443` | na iMacu, `pnpm dev` |
| Staging | brak | późniejsze zlecenie |
| Produkcja | brak | później, wyłącznie właściciel (`scripts/deploy-prod.sh`) |

## Jak powstaje ten projekt

Projekt prowadzą agenci AI Software House: [docs/proces.md](docs/proces.md).
