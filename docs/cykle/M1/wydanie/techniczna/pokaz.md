# Dokumentacja techniczna: Redacta, wydanie pokazowe

Instrukcja dla osoby, która przygotowuje pokaz na iMacu. Wydanie działa **tylko lokalnie**: nie ma stagingu, produkcji
ani kopii w chmurze. Na pokazie używaj wyłącznie dokumentów fikcyjnych.

Obsługę wtyczki opisuje [instrukcja użytkownika](../produktowa/uzytkownik.md).

> **Word:** częściowo sprawdzony jest tylko Word online w Chrome na iMacu: 8 z 12 prób działa (2026-12-27). Przed pokazem
> przejdź próby z [proba-word.md](../../07-realizacja/proba-word.md) na tym samym komputerze i w tym samym Wordzie, których
> użyjesz.

## Uruchomienie lokalne

Komendy wpisujesz w Terminalu na iMacu, w katalogu projektu:

```bash
cd /Users/Shared/sh/projekty/redacta
```

### 1. Przygotuj iMaca (raz)

Potrzebne: Node 26, pnpm, uruchomiony Docker Desktop i `shctl`.

```bash
pnpm install --frozen-lockfile
```

Gdy Terminal odpowie `command not found: pnpm`, zainstaluj wersję używaną w projekcie i powtórz komendę wyżej:

```bash
npm install --global pnpm@12.16.1
```

### 2. Uruchom bazę

```bash
shctl db start --projekt redacta
```

Komenda uruchamia lokalny Supabase: bazę, logowanie, API i skrzynkę pocztową.

### 3. Utwórz `.env.local` (raz)

Plik nie trafia do repo. `-n` chroni istniejący plik przed nadpisaniem.

```bash
cp -n .env.example .env.local
shctl db status --projekt redacta
open -e .env.local
```

Druga komenda wypisuje lokalne klucze. Wpisz do pliku `SUPABASE_ANON_KEY` i `SUPABASE_SERVICE_ROLE_KEY`. Do kopii
przepisów i list ustaw też `REDACTA_DANE_DIR` (niżej, „Eksport i import”). Resztę możesz zostawić pustą. Kluczy nie
wklejaj do dokumentów, zgłoszeń ani wiadomości.

### 4. Załóż pierwsze konto administratora

```bash
pnpm administrator --email adres@przyklad.pl --imie "Imię Nazwisko"
```

Komenda pyta o hasło (12–72 znaki) i nie pokazuje go na ekranie. Działa tylko wtedy, gdy w bazie nie ma jeszcze
administratora. Kolejne konta dodajesz w panelu.

### 5. Uruchom aplikacje

Do pokazu na iMacu użyj zbudowanej wersji:

```bash
pnpm build
pnpm podglad
```

Zostaw to okno otwarte. Serwer zatrzymuje Ctrl+C.

| Polecenie | Buduje | Ekran „Próba” | Kto widzi | Do czego |
|---|---|---|---|---|
| `pnpm dev` | nie, serwery deweloperskie | tak | tylko iMac | praca nad kodem |
| `pnpm podglad` | nie, najpierw `pnpm build` | nie | tylko iMac | pokaz na iMacu |
| `pnpm proba` | tak | tak | tylko iMac | próby w Wordzie online |
| `pnpm dev:siec` | tak | nie | sieć lokalna | pokaz na drugim Macu |
| `pnpm proba:siec` | tak | tak | sieć lokalna | próby na drugim Macu |

Po `pnpm proba` i `pnpm proba:siec` uruchom `pnpm build` ponownie, zanim użyjesz `pnpm podglad`: inaczej zostanie ekran
„Próba”.

Sprawdź adresy:

| Adres | Co to jest |
|---|---|
| `https://localhost:3443/` | serwis |
| `https://localhost:3443/iskt/` | panel ISKT, tu loguje się administrator, ekspert i zatwierdzający |
| `https://localhost:3443/logowanie` | logowanie osób z organizacji klienta, nie do panelu ISKT |
| `https://localhost:3443/api/health` | sprawdzenie, czy API działa |
| `http://127.0.0.1:55624` | lokalna skrzynka z kodami i zaproszeniami |

### 6. Zaufaj certyfikatowi

Certyfikat i manifest powstają przy pierwszym uruchomieniu w `~/.redacta/certyfikaty/localhost/`. Komenda poprosi o
hasło do Maca:

```bash
security add-trusted-cert -r trustRoot -k ~/Library/Keychains/login.keychain-db ~/.redacta/certyfikaty/localhost/redacta-ca.crt
```

Zamknij przeglądarkę (Cmd+Q) i otwórz ją ponownie.

### 7. Zaloguj się do panelu ISKT

1. Otwórz `https://localhost:3443/iskt/` i podaj e-mail oraz hasło z kroku 4.
2. Przy pierwszym logowaniu wybierz „Pokaż kod QR”, zeskanuj go aplikacją do kodów i wpisz „Kod z aplikacji”.
3. W „Konta ISKT” wybierz „Zmień” przy swoim koncie i dodaj role „Ekspert” i „Zatwierdzający”, jeśli będziesz też
   prowadzić listy. Sam administrator nie widzi przepisów ani treści list.

### 8. Przygotuj listę „Umowa powierzenia”

W nowej bazie lista istnieje, ale nie ma opublikowanej wersji, więc w Wordzie nie da się niczego sprawdzić. Są dwie drogi:

- **Import:** wczytaj wcześniejszy eksport (niżej, „Eksport i import”).
- **Ręcznie:** dodaj przepisy, szkic listy i dokumenty testowe, potem wybierz „Uruchom testy” i „Zatwierdź i
  opublikuj”. Zatwierdzenie własnego szkicu wymaga uzasadnienia.

### 9. Dodaj organizację z dostępem pokazowym

1. „Klienci” → „Dodaj organizację”. Wpisz fikcyjną nazwę, NIP z poprawną sumą kontrolną, typ, jednostkę, liczbę
   stanowisk i kontakt. Zapisz.
2. Na stronie klienta, w części „Licencja”, zaznacz „Dostęp pokazowy”. Ustaw „Ważna od” i „Ważna do” oraz zaznacz listę
   „Umowa powierzenia”. Wybierz „Zapisz licencję”. Dostęp pokazowy trwa najwyżej 30 dni od pierwszego włączenia, a po
   dacie końca od razu wygasa.
3. W „Osoby z dostępem” wybierz „Dodaj osobę”, wpisz dane i wybierz „Nadaj dostęp”. Zaproszenie jest ważne 7 dni.

Baza od zera ma też dwie fikcyjne organizacje przykładowe. Ich osoby nie mają kont.

### 10. Odczytaj zaproszenie i kody

Wiadomości nie wychodzą do internetu. Czytasz je **na iMacu** pod `http://127.0.0.1:55624`:

1. Otwórz „Zaproszenie do Redacty” i wybierz „Załóż konto”.
2. Wypełnij formularz. Wróć do skrzynki po 6-cyfrowy kod i wpisz go w serwisie. Kod jest ważny 15 minut.
3. Przy pierwszym logowaniu w Wordzie na danym komputerze przyjdzie osobna wiadomość „Kod do Redacty”.

Po 5 błędnych próbach trzeba odczekać 15 minut.

Odnośniki w wiadomościach prowadzą domyślnie do `https://localhost:3443`, więc otwieraj je na iMacu. Najprościej założyć
konto na iMacu, a na drugim Macu tylko się zalogować.

### 11. Zainstaluj wtyczkę

Plik instalacji to `redacta-manifest.xml`, obok certyfikatu. Panel w Wordzie pobiera bibliotekę Office.js z serwera
Microsoftu, więc komputer musi mieć internet.

**Word online na iMacu:** otwórz fikcyjny dokument i wybierz **Narzędzia główne → Dodatki → Więcej ustawień → Przekaż
mój dodatek**. Wskaż manifest z `~/.redacta/certyfikaty/localhost/` (w oknie wyboru: Cmd+Shift+G). Połączenie z
`localhost` zadziałało w Chrome na iMacu; w innej przeglądarce sprawdź je przed pokazem.

**Word na drugim Macu:** potrzebny jest Word 16.76 lub nowszy, a do podkreśleń 16.79. Word 16.66.1 z iMaca jest za stary.

1. Sprawdź porty według części „Pokaz na drugim Macu” niżej, a potem uruchom na iMacu `pnpm dev:siec`.
2. Przez AirDrop przenieś tylko `redacta-ca.crt` i `redacta-manifest.xml` z `~/.redacta/certyfikaty/NAZWA.local/`.
   Pliku `serwer.key` nie przenoś.
3. Na drugim Macu zamknij Worda i uruchom:

```bash
security add-trusted-cert -r trustRoot -k ~/Library/Keychains/login.keychain-db ~/Downloads/redacta-ca.crt
mkdir -p ~/Library/Containers/com.microsoft.Word/Data/Documents/wef
cp ~/Downloads/redacta-manifest.xml ~/Library/Containers/com.microsoft.Word/Data/Documents/wef/
```

4. Otwórz fikcyjny dokument i wybierz **Narzędzia główne → Dodatki → Redacta**.

Wtyczka działa, gdy na karcie „Redacta” jest przycisk „Sprawdź zgodność”, a panel pokazuje logowanie.

### Pokaz na drugim Macu: porty bazy

**Ryzyko:** Docker wystawia porty Supabase 55621–55629 na całą sieć lokalną. Bez zapory inne komputery mogą sięgnąć do
bazy, Studio i skrzynki z kodami z pominięciem aplikacji. Dotyczy to całego czasu działania bazy, nie tylko `pnpm dev:siec`.

Przed pokazem sprawdź i zablokuj porty według README,
[„Sprawdzenie portów Supabase z sieci”](../../../README.md#sprawdzenie-portów-supabase-z-sieci). Pokaz zaczynaj dopiero,
gdy wszystkie są zamknięte. Reguła zapory znika po restarcie iMaca. Pracuj tylko w zaufanej sieci.

### Sprzątanie po pokazie

1. Zatrzymaj serwer (Ctrl+C). To wyłącza też tryb sieci.
2. W panelu ISKT cofnij dostęp osobom z pokazu („Osoby z dostępem” → „Cofnij”). Działa od razu.
3. Usuń raporty PDF i dokumenty z pokazu z obu komputerów. Raport zawiera cytaty z dokumentu.
4. Usuń wtyczkę:
   - Word online: wyczyść w przeglądarce dane witryn Microsoft 365;
   - Word na Macu: zamknij Worda i usuń zawartość
     `~/Library/Containers/com.microsoft.Word/Data/Documents/wef`. Jeśli są tam pliki innych dodatków, najpierw je skopiuj.
5. Usuń zaufanie do certyfikatu. Na iMacu nazwą jest `localhost`, na drugim Macu `NAZWA.local`:

```bash
security delete-certificate -t -c "Redacta lokalnie (localhost)" ~/Library/Keychains/login.keychain-db
```

6. Zatrzymaj bazę:

```bash
shctl db stop --projekt redacta
```

7. Jeśli reguła zapory była włączona, zdejmij ją **po** zatrzymaniu bazy: `sudo pfctl -a com.apple/redacta -F rules`.

Usunięcie wszystkich kont, organizacji i sprawdzeń z pokazu wymaga bazy od zera. Najpierw zrób eksport, potem:

```bash
shctl db reset --projekt redacta
```

## Konfiguracja i zmienne środowiskowe

Polecenia `pnpm` czytają `.env.local` z katalogu projektu. Puste wartości oznaczają ustawienia domyślne.

| Zmienna | Do czego |
|---|---|
| `SUPABASE_URL` | adres lokalnego Supabase; pusty to `http://127.0.0.1:55621` |
| `SUPABASE_ANON_KEY` | lokalny klucz publiczny z `shctl db status` |
| `SUPABASE_SERVICE_ROLE_KEY` | lokalny klucz systemowy; wymaga go `pnpm administrator` |
| `REDACTA_PORT` | port serwera; pusty to 3443 |
| `REDACTA_NAZWA_SIECI` | nazwa iMaca w trybie sieci; pusta to nazwa komputera |
| `REDACTA_CERT_DIR` | katalog certyfikatów poza repo |
| `REDACTA_PROBA` | zostaw puste, ustawiają ją polecenia `proba` |
| `REDACTA_DANE_DIR` | pełna ścieżka katalogu na eksport, poza repozytoriami git |
| `REDACTA_ADRES_ISKT` | e-mail pod „Napisz do ISKT”; pusty to adres przykładowy, który nie odbiera poczty; działa po ponownym zbudowaniu |
| `REDACTA_ADRES` | adres w odnośnikach z wiadomości; pusty to `https://localhost:3443` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_NADAWCA` | poczta; pusta to lokalna skrzynka |
| `SENTRY_DSN` | zgłaszanie błędów; puste to wyłączone |

`REDACTA_ADRES` i `SMTP_*` czyta API działające w Dockerze. Nie sprawdzono, czy wartości z `.env.local` do niego
docierają, dlatego na pokaz zostaw je puste.

## Wdrożenie

W tym wydaniu nie ma wdrożenia. „Wydanie” to wybrany commit z `main`, zbudowany i uruchomiony na iMacu.

`scripts/deploy-prod.sh` nie służy do pokazu i odmawia działania na iMacu. Późniejsze wdrożenie produkcyjne wykona
wyłącznie właściciel ze swojego urządzenia, w osobnym zleceniu.

## Baza danych i migracje

Baza to Postgres w lokalnym Supabase, schemat `redacta`. Migracje są w `supabase/migrations/`, a dane przykładowe w
`supabase/seed.sql`. Dostęp do danych ograniczają reguły RLS, zapis idzie przez funkcje bazy. Tekst sprawdzanego
dokumentu nie trafia do bazy.

### Eksport i import

Eksport to kopia przepisów, list z wersjami, dokumentów testowych i ustawienia własnych szkiców. **Nie obejmuje** kont,
organizacji, osób, licencji, sprawdzeń ani dziennika.

1. Utwórz katalog poza repozytoriami git i wpisz jego pełną ścieżkę (bez `~`) w `.env.local` jako `REDACTA_DANE_DIR`.
2. Zapisz dane:

```bash
pnpm dane:eksport
```

Powstaje plik `redacta-dane-….json`. Zawiera treść list, więc nie dodawaj go do repo ani nie publikuj.

Import działa tylko w bazie bez przepisów, wersji list i dokumentów testowych. `shctl db reset` **trwale kasuje** całą
zawartość bazy, także konta i organizacje, dlatego najpierw sprawdź, czy plik eksportu istnieje:

```bash
shctl db reset --projekt redacta
pnpm dane:import
```

Bez dodatkowych ustawień import bierze najnowszy plik. Inny wskazuje `pnpm dane:import --plik NAZWA`. Gdy import się nie
powiedzie, baza zostaje bez zmian. Po resecie powtórz kroki 4, 7, 9 i 10: konta i organizacje trzeba założyć od nowa.

## Lista migracji

Wszystkie migracje tylko dodają obiekty albo rozszerzają odpowiedź funkcji.

| Migracja | Co zmienia | Zgodna wstecz | Faza (expand/contract) |
|---|---|---|---|
| `20261226230000_klienci_konta_licencje.sql` | organizacje, jednostki, licencje, osoby, konta, role, urządzenia, dziennik, RLS | tak | expand |
| `20261226230100_operacje.sql` | funkcje zapisu organizacji, licencji, osób, kont i urządzeń | tak | expand |
| `20261227021100_listy.sql` | przepisy, listy, wersje, dokumenty testowe, wyniki testów, ustawienia | tak | expand |
| `20261227043600_listy_panelu.sql` | funkcja z regułami list dla panelu Worda | tak | expand |
| `20261227050000_sprawdzenia.sql` | sprawdzenia, wyniki punktów, wzory zapisów | tak | expand |
| `20261227054500_decyzje.sql` | decyzje przy punktach; historia sprawdzeń dostaje pole `decyzje` | tak | expand |
| `20261227093000_konto_panelu.sql` | funkcja z danymi ekranu „Moje konto” | tak | expand |

## Plan rollbacku

Cofamy, gdy na próbie przed pokazem nie działa logowanie, sprawdzenie dokumentu albo raport, a poprawka nie jest pewna.
Decyduje właściciel.

**Przed zmianą wersji** zapisz numer działającego commita (`git rev-parse HEAD`) i zrób `pnpm dane:eksport`.

**Aplikacja.** Wersje nie mają jeszcze tagów, więc wracasz do zapisanego commita. Upewnij się, że agenci nie pracują w tym
katalogu, a `git status` nie pokazuje zmian. Zatrzymaj serwer (Ctrl+C) i uruchom:

```bash
git switch --detach COMMIT
pnpm install --frozen-lockfile
pnpm build
pnpm podglad
```

Powrót do bieżącej wersji: `git switch main`, a potem te same trzy komendy `pnpm`.

**Baza.** Zostaje bez zmian: migracje są zgodne wstecz, więc poprzednia wersja działa na nowszym schemacie. Nie cofamy
migracji i nie kasujemy tabel. Jeśli API nadal działa po staremu, uruchom bazę ponownie z tego katalogu
(`shctl db stop --projekt redacta`, `shctl db start --projekt redacta`).

**Uszkodzone dane.** Ostatecznością jest eksport, reset i import (wyżej). Konta i organizacje zakładasz wtedy od nowa.

## Monitoring

Nie ma stałego monitoringu. Przed pokazem sprawdź `https://localhost:3443/api/health`, logowanie i jedno sprawdzenie
fikcyjnego dokumentu. Błędy serwera widać w Terminalu. Zgłaszanie do Sentry jest wyłączone, dopóki `SENTRY_DSN` jest puste.

| Objaw | Co zrobić |
|---|---|
| `command not found: pnpm` | `npm install --global pnpm@12.16.1` |
| API nie odpowiada | sprawdź Docker Desktop i `shctl db status --projekt redacta` |
| Przeglądarka ostrzega o certyfikacie | powtórz krok 6 i uruchom przeglądarkę ponownie |
| Brak wiadomości w skrzynce | sprawdź adres osoby; na stronie klienta wybierz „Wyślij ponownie” |
| W panelu nie ma listy do sprawdzenia | sprawdź, czy lista ma opublikowaną wersję i jest zaznaczona w licencji |
| Drugi Mac nie otwiera adresu | sprawdź, czy oba komputery są w tej samej sieci i czy zapora iMaca przepuszcza `node` |

## Znane ograniczenia

Stan według tabel w [proba-word.md](../../07-realizacja/proba-word.md). W całości nie jest sprawdzone żadne środowisko.

| Środowisko | Stan |
|---|---|
| Word w przeglądarce (Chrome na iMacu) | 8 z 12 prób działa; do powtórzenia: cofnięcie komentarza, kopia z etykietami, przywrócenie danych w kopii, sesja po ponownym uruchomieniu |
| Word w innych przeglądarkach | niesprawdzone |
| Word na Macu, 16.76 i nowszy | niesprawdzone |
| Word na Macu starszy niż 16.76, w tym 16.66.1 na iMacu | za stary, nieobsługiwany |
| Word na Windows | niesprawdzone |
| Office 2024 | niesprawdzone |
| Konto Microsoft 365 Personal lub Family | niesprawdzone |

- Zapisy, komentarze, cofanie i pobranie PDF sprawdzają testy automatyczne bez prawdziwego Worda.
- Redacta działa tylko, gdy iMac, Docker i serwer są włączone.
- Wiadomości trafiają tylko do lokalnej skrzynki.
- Nie ma automatycznej kopii bazy. Eksport nie zachowuje kont, organizacji ani historii.
- Dostępna jest tylko lista „Umowa powierzenia”. Jej treść trzeba wprowadzić albo zaimportować.
