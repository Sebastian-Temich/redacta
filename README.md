# redacta

Redacta: wtyczka do Worda, która sprawdza dokumenty pod kątem RODO i AI Act

Status: [docs/Projekt.md](docs/Projekt.md) (etap, postęp, co czeka na właściciela).

## Cel

Redacta przegląda w Wordzie dowolny dokument pod kątem RODO i AI Act, a w umowie powierzenia szuka też zapisów
wymaganych przez RODO. Pokazuje, czego nie znalazła i na co zwrócić uwagę, podaje podstawę prawną i proponuje wzór
zapisu, a na końcu tworzy raport PDF. Jest dla urzędników, inspektorów ochrony danych i prawników. Tekst dokumentu nie
opuszcza komputera, a treść ocenia człowiek.

Szczegóły: specyfikacje [„Sprawdź dokument”](docs/cykle/M3-sprawdz-dokument/00-intake/specyfikacja.md),
[nowego wyglądu, demo i zapisów](docs/cykle/M2-nowy-wyglad/00-intake/specyfikacja.md) i
[wersji pokazowej](docs/cykle/M1/00-intake/specyfikacja.md).

## Zakres

W zakresie wersji pokazowej ([karty funkcji](docs/cykle/M1/00-intake/funkcje/)):

- konto, logowanie w Wordzie i licencje,
- panel ISKT: organizacje, osoby, przepisy i listy kontrolne,
- sprawdzenie umowy powierzenia, decyzje przy wynikach i raport PDF.

Zlecenie „Sprawdź dokument” ([karty funkcji](docs/cykle/M3-sprawdz-dokument/00-intake/funkcje/)):

- wybór „Ogólnie” albo „Szczegółowo” i rozpoznanie rodzaju dokumentu na komputerze użytkownika,
- wynik i raport w dwóch częściach, punkty „Zwróć uwagę”,
- przegląd ogólny i frazy rozpoznania w panelu ISKT,
- wczytanie gotowej listy z pliku do działającej bazy.

Zlecenie „Nowy wygląd” ([karty funkcji](docs/cykle/M2-nowy-wyglad/00-intake/funkcje/)):

- nowy wygląd serwisu, panelu w Wordzie i panelu ISKT oraz pięć poradników,
- demo na 5 sprawdzeń dla osób pracujących samodzielnie,
- prośby o dostęp przez organizację („Oczekujące” w panelu ISKT),
- zapis na listę oczekujących („Zapisy na start” w panelu ISKT).

Poza zakresem: anonimizacja i ocena treści przez AI (strona je opisuje, ale ich nie ma), wdrożenie w internecie, treść list
szczegółowych innych niż „Umowa powierzenia”, płatności.

## Stack

| Obszar | Wybór |
|---|---|
| Typ projektu | Wtyczka Office (Word) z serwisem i panelem ISKT |
| Framework | TypeScript, Office.js, React, Vite, Astro, Supabase |
| Hosting | Lokalnie na iMacu |

| Katalog | Co zawiera |
|---|---|
| `apps/www` | serwis: strona główna, poradniki, konto, demo, zapis na listę |
| `apps/iskt` | panel ISKT |
| `apps/panel` | panel w Wordzie i manifest wtyczki |
| `packages/wyglad` | wspólny wygląd trzech aplikacji: kolory, odstępy, czcionki i klasy CSS ([ADR-007](docs/04-plan/adr/ADR-007-wspolny-wyglad.md)) |
| `packages/kontrakt` | typy i adresy API, wspólne dla aplikacji i API |
| `packages/silnik` | szukanie zapisów, przegląd ogólny i rozpoznawanie rodzaju dokumentu |
| `supabase` | migracje bazy i API (`functions/api`) |
| `scripts/dane` | eksport, import i wczytanie list z pliku ([opis](scripts/dane/README.md)) |

### API dla panelu w Wordzie

| Adres | Z `?wersja=2` | Bez parametru |
|---|---|---|
| `GET /api/listy` | przegląd ogólny i listy z licencji, z polem `rodzaj`, sygnałami, frazami rozpoznania i `zastepuje` | tylko listy szczegółowe, dotychczasowy kształt |
| `GET /api/sprawdzenia` | historia z obu list, z grupą, która łączy je w jedno sprawdzenie | tylko listy szczegółowe, dotychczasowy kształt |

Obecny panel pyta o `wersja=2`. Dawny kształt zostaje dla kart Worda otwartych przed aktualizacją
([ADR-011](docs/04-plan/adr/ADR-011-przeglad-ogolny-ksztalt-list.md),
[ADR-012](docs/04-plan/adr/ADR-012-jedno-sprawdzenie-dwie-listy.md)).

## Dokumentacja wydania

- [Aktualizacja i pokaz](docs/wydanie/techniczna/pokaz.md): aktualizacja lokalnej bazy z kopią, wczytanie i publikacja
  przeglądu ogólnego, scenariusz pokazu, próby w Wordzie, warunki publikacji, migracje i powrót do poprzedniej wersji.
- [Instrukcja użytkownika](docs/wydanie/produktowa/uzytkownik.md): konto, demo, dostęp przez organizację, sprawdzenie
  dokumentu, zapis na listę i obsługa w panelu ISKT.
- [Pełna kopia bazy i jej przywrócenie](docs/07-realizacja/kopia-bazy.md).

W Wordzie online (Chrome na iMacu) działa 9 z 12 prób. Innych wersji Worda jeszcze nie sprawdzono. Próby i ich wyniki:
[proba-word.md](docs/07-realizacja/proba-word.md).

## Uruchomienie

Potrzebne: Node 26, pnpm, uruchomiony Docker Desktop i `shctl`. Gdy Terminal nie zna komendy `pnpm`, zainstaluj wersję
używaną w projekcie: `npm install --global pnpm@12.16.1`.

> **Lokalna baza ma dane właściciela.** Nigdy nie uruchamiaj na niej `shctl db reset` ani `shctl db test`. Zanim
> zastosujesz nowe migracje, zrób kopię według
> [aktualizacji lokalnej wersji](docs/wydanie/techniczna/pokaz.md#aktualizacja-lokalnej-wersji).

```bash
pnpm install --frozen-lockfile
shctl db start --projekt redacta   # lokalny Supabase: baza, logowanie, API, skrzynka pocztowa
pnpm dev                           # aplikacje pod https://localhost:3443
```

| Adres | Co to jest |
|---|---|
| `https://localhost:3443/` | serwis, z formularzem zapisu na listę (`/#zapis`) |
| `https://localhost:3443/rejestracja`, `/logowanie`, `/konto` | konto klienta |
| `https://localhost:3443/dostep` | wybór dostępu: `/dostep/demo` albo `/dostep/organizacja` |
| `https://localhost:3443/zapis/potwierdz`, `/zapis/wypisz` | strony z odnośników w wiadomościach o liście oczekujących |
| `https://localhost:3443/iskt/` | panel ISKT, m.in. `/iskt/klienci`, `/iskt/oczekujace` i `/iskt/zapisy` |
| `https://localhost:3443/panel/` | panel, który otwiera się w Wordzie |
| `https://localhost:3443/api/health` | sprawdzenie, czy API działa |
| `http://127.0.0.1:55624` | lokalna skrzynka z kodami, zaproszeniami i potwierdzeniami zapisu |

Poradniki w serwisie: `/anonimizacja-dokumentow-bip`, `/sprawdzenie-dokumentu-rodo-ai-act`, `/umowa-powierzenia-rodo`,
`/klauzula-informacyjna-rodo` i `/polityka-korzystania-z-ai`.

Bez `.env.local` aplikacje działają z ustawieniami domyślnymi, ale **bez demo i zapisów na listę**: wymagają klucza
`REDACTA_KLUCZ_HMAC`. Plik jest też potrzebny do założenia pierwszego administratora i do eksportu danych:

```bash
cp -n .env.example .env.local       # nie nadpisuje istniejącego pliku
shctl db status --projekt redacta   # lokalne klucze do wpisania w .env.local
```

Kluczy nie wklejaj do repo, zgłoszeń ani wiadomości. Potem załóż konto administratora (działa tylko, gdy nie ma jeszcze
żadnego):

```bash
pnpm administrator --email adres@przyklad.pl --imie "Imię Nazwisko"
```

Najważniejsze zmienne w `.env.local` (wszystkie nazwy: `.env.example`):

| Zmienna | Do czego |
|---|---|
| `REDACTA_KLUCZ_HMAC` | klucz demo i odnośników „Wypisz się”; dodaj go [dwoma blokami poleceń](docs/wydanie/techniczna/pokaz.md#5-dodaj-klucz-demo-i-zapisów): jeden zapisuje go w `.env.local`, drugi w katalogu, z którego `shctl` uruchamia bazę. Potem raz uruchom bazę ponownie |
| `REDACTA_ISKT_SIEDZIBA`, `REDACTA_ISKT_NIP`, `REDACTA_ISKT_EMAIL`, `REDACTA_ISKT_TELEFON` | dane ISKT w stopce serwisu; pustych strona nie pokazuje |
| `REDACTA_ADRES_PUBLICZNY` | adres strony w internecie; pusty do czasu publikacji ([ADR-010](docs/04-plan/adr/ADR-010-warunki-publikacji.md)) |
| `REDACTA_PORT` | port serwera, domyślnie 3443 |

Port 443 nie jest domyślny, bo macOS nie pozwala zwykłemu użytkownikowi zająć go na samym `127.0.0.1`.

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
| `shctl db migrate --projekt redacta` | nowe migracje w lokalnej bazie; tylko właściciel, zawsze po [kopii](docs/07-realizacja/kopia-bazy.md) |
| `pnpm dane:dodaj --plik ŚCIEŻKA` | dodaje listę z pliku do działającej bazy jako szkic; z `--sprawdz` niczego nie zapisuje |

### Wczytanie listy z pliku

Plik ma treść list, więc leży poza repozytoriami git; z repo polecenie go nie przyjmie. Przed zapisem zrób
[kopię bazy](docs/07-realizacja/kopia-bazy.md).

```bash
pnpm dane:dodaj --plik ŚCIEŻKA --sprawdz    # sprawdza plik, niczego nie zapisuje
pnpm dane:dodaj --plik ŚCIEŻKA              # zapisuje szkic
```

Ponowienie z tym samym plikiem niczego nie dubluje. Najpierw wczytaj przegląd ogólny, potem uzupełnienie listy
szczegółowej. Testy i publikacja są w panelu ISKT:
[krok po kroku](docs/wydanie/techniczna/pokaz.md#przegląd-ogólny-z-pliku). Kształt pliku i kody błędów:
[scripts/dane/README.md](scripts/dane/README.md).

### Eksport i import danych

Eksport zapisuje przepisy, listy z wersjami, dokumenty testowe i ustawienie własnych szkiców. Nie obejmuje kont,
organizacji, próśb o dostęp, zapisów na listę, sprawdzeń ani dziennika, więc nie zastępuje
[kopii bazy](docs/07-realizacja/kopia-bazy.md). W `.env.local` ustaw `REDACTA_DANE_DIR` na pełną ścieżkę katalogu poza
repozytoriami git.

```bash
pnpm dane:eksport
```

Import działa tylko w nowej bazie, bez przepisów, wersji list i dokumentów testowych. Nie resetuj bazy, żeby go zrobić:
reset trwale kasuje także konta i organizacje.

```bash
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
