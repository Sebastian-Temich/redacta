# Dokumentacja techniczna: Redacta, nowy wygląd, demo i zapisy

Instrukcja dla osoby, która aktualizuje Redactę na iMacu i prowadzi pokaz. Redacta działa **tylko lokalnie**: nie ma stagingu, produkcji ani kopii w chmurze. Na pokazie używaj wyłącznie dokumentów fikcyjnych.

| Chcesz | Przejdź do |
|---|---|
| Zaktualizować wersję, która już działa na iMacu | [Aktualizacja lokalnej wersji](#aktualizacja-lokalnej-wersji) |
| Uruchomić Redactę na nowym komputerze | [Pierwsze uruchomienie](#pierwsze-uruchomienie) |
| Przeprowadzić pokaz | [Scenariusz pokazu](#scenariusz-pokazu) |
| Dokończyć próby w Wordzie | [Powtórka prób 5, 6, 10 i 11](#powtórka-prób-5-6-10-i-11-w-word-online) |
| Sprawdzić, co blokuje publikację w internecie | [Warunki publikacji](#warunki-publikacji) |

Obsługę dla użytkownika opisuje [instrukcja użytkownika](../produktowa/uzytkownik.md).

> **Nigdy nie uruchamiaj `shctl db reset`.** Lokalna baza ma Twoje dane, a reset trwale usuwa je wszystkie. Nie uruchamiaj też na niej `shctl db test`: testy bazy robi CI.

## Aktualizacja lokalnej wersji

Komendy wklejasz w osobnym oknie Terminala, blok po bloku, **w tym samym oknie**. Po każdym bloku sprawdź wynik. Gdy jest inny niż opisany, zatrzymaj się i przekaż orkiestratorowi treść błędu.

Ta aktualizacja dodaje 5 migracji bazy i klucz potrzebny do demo i zapisów.

### 1. Pobierz nową wersję

Zatrzymaj działający serwer Redacty (Ctrl+C w jego oknie). Baza ma dalej działać.

```bash
cd /Users/Shared/sh/projekty/redacta
git status --short --branch
git rev-parse HEAD
```

Pierwszy wiersz ma zaczynać się od `## main`, a pod nim ma być tylko numer wersji, bez listy zmienionych plików. Zapisz ten numer: przyda się, gdy trzeba będzie wrócić do poprzedniej wersji.

```bash
git pull
pnpm install --frozen-lockfile
```

Obie komendy mają skończyć się bez słowa `error` ani `ERR_PNPM`.

### 2. Zrób pełną kopię bazy

```bash
umask 077
mkdir -p /Users/Shared/sh/stan/redacta-dane/kopie
chmod 700 /Users/Shared/sh/stan/redacta-dane/kopie
cd /Users/Shared/sh/stan/redacta-dane/kopie
KOPIA="redacta-$(date +%Y%m%d-%H%M%S).dump"
docker exec supabase_db_redacta bash -c 'PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -h 127.0.0.1 -U supabase_admin -d postgres -Fc' > "$KOPIA" && echo "Kopia gotowa: $KOPIA" || echo "BŁĄD: kopia się nie udała, nie zmieniaj bazy"
```

Wynik: `Kopia gotowa: redacta-….dump`. Plik zawiera dane osobowe, więc zostaje na iMacu: nie wysyłaj go i nie wgrywaj do chmury.

### 3. Sprawdź kopię

```bash
ls -l "$KOPIA"
docker exec -i supabase_db_redacta pg_restore --list < "$KOPIA" | grep -E "TABLE DATA (auth users|redacta (organizacje|licencje|osoby|sprawdzenia)) "
docker exec supabase_db_redacta psql -U postgres -d postgres -c "select (select count(*) from auth.users) as konta, (select count(*) from redacta.organizacje) as organizacje, (select count(*) from redacta.licencje) as licencje, (select count(*) from redacta.sprawdzenia) as sprawdzenia"
```

Kopia jest dobra, gdy:

- `ls` pokazuje na początku `-rw-------` i rozmiar większy od zera,
- druga komenda wypisuje 5 wierszy: `auth users` oraz `organizacje`, `licencje`, `osoby` i `sprawdzenia`.

Zapisz cztery liczby z trzeciej komendy. **Bez dobrej kopii nie przechodź dalej.**

### 4. Zastosuj migracje

```bash
cd /Users/Shared/sh/projekty/redacta
shctl db migrate --projekt redacta
```

Sprawdź, czy weszły wszystkie, i porównaj liczby z kroku 3:

```bash
docker exec supabase_db_redacta psql -U postgres -d postgres -c "select version from supabase_migrations.schema_migrations where version > '20261227093000' order by version"
docker exec supabase_db_redacta psql -U postgres -d postgres -c "select (select count(*) from auth.users) as konta, (select count(*) from redacta.organizacje) as organizacje, (select count(*) from redacta.licencje) as licencje, (select count(*) from redacta.sprawdzenia) as sprawdzenia"
```

Pierwsza komenda ma wypisać 5 wersji: `20261230100000`, `20261230100100`, `20261230100200`, `20261230160000` i `20261230170000`. Druga ma podać te same liczby co przed zmianą. Gdy danych brakuje, przywróć kopię według [kopia-bazy.md, krok 4](../../07-realizacja/kopia-bazy.md#4-przywróć-kopię).

### 5. Dodaj klucz demo i zapisów

Bez klucza `REDACTA_KLUCZ_HMAC` **nie działa włączanie demo ani zapis na listę oczekujących**. Reszta Redacty działa bez niego.

Są dwa bloki. Wklej każdy w całości, po kolei. Żaden nie pokazuje klucza na ekranie i oba można bezpiecznie powtórzyć.

**Pierwszy blok** tworzy losową wartość i dopisuje ją do `.env.local` w katalogu projektu. Gdy klucz już jest, niczego nie zmienia.

<!-- klucz:start -->
```bash
(
  umask 077
  PLIK=.env.local
  if [ ! -f "$PLIK" ]; then
    echo "STOP: w tym katalogu nie ma pliku .env.local"
  elif grep -Eq '^REDACTA_KLUCZ_HMAC="?[0-9a-f]{64}"?$' "$PLIK"; then
    echo "Klucz już jest, nic nie zmieniam"
  elif grep -Eq '^REDACTA_KLUCZ_HMAC=.' "$PLIK"; then
    echo "STOP: klucz ma niepoprawną wartość, nic nie zmieniam"
  elif KLUCZ="$(openssl rand -hex 32)" && { grep -v '^REDACTA_KLUCZ_HMAC=' "$PLIK"; echo "REDACTA_KLUCZ_HMAC=$KLUCZ"; } > "$PLIK.nowy" && mv -f "$PLIK.nowy" "$PLIK"; then
    echo "Klucz dopisany"
  else
    echo "BŁĄD: klucz nie został dopisany"
  fi
)
```
<!-- klucz:koniec -->

Wynik: `Klucz dopisany` albo `Klucz już jest, nic nie zmieniam`.

**Drugi blok** przekazuje ten sam klucz bazie. `shctl` uruchamia bazę z osobnego katalogu `/Users/Shared/sh/stan/db/redacta` i nie kopiuje tam `.env.local` z projektu, więc bez tego pliku API nie dostanie klucza.

<!-- klucz-bazy:start -->
```bash
(
  umask 077
  PLIK=.env.local
  KATALOG=/Users/Shared/sh/stan/db/redacta
  CEL="$KATALOG/.env.local"
  odczytaj() { sed -n 's/^REDACTA_KLUCZ_HMAC="\{0,1\}\([0-9a-f]\{64\}\)"\{0,1\}$/\1/p' "$1"; }
  if [ ! -f "$PLIK" ]; then
    echo "STOP: w tym katalogu nie ma pliku .env.local"
    exit
  fi
  KLUCZ="$(odczytaj "$PLIK")"
  if [ "${#KLUCZ}" -ne 64 ]; then
    echo "STOP: w .env.local nie ma jednego poprawnego klucza, wróć do pierwszego bloku"
  elif [ -f "$CEL" ] && grep -Eqv '^(REDACTA_KLUCZ_HMAC=.*)?$' "$CEL"; then
    echo "STOP: plik w katalogu bazy ma inne wpisy, nic nie zmieniam"
  elif mkdir -p "$KATALOG" && printf 'REDACTA_KLUCZ_HMAC=%s\n' "$KLUCZ" > "$CEL.nowy" && chmod 600 "$CEL.nowy" && mv -f "$CEL.nowy" "$CEL" && [ "$(odczytaj "$CEL")" = "$KLUCZ" ]; then
    echo "Klucz jest w obu plikach i jest ten sam"
  else
    echo "BŁĄD: klucz nie trafił do katalogu bazy"
  fi
)
```
<!-- klucz-bazy:koniec -->

Wynik: `Klucz jest w obu plikach i jest ten sam`. Przy innym komunikacie nie przechodź dalej.

- W pliku w katalogu bazy trzymaj **tylko ten klucz**, bez innych zmiennych. Czyta go tylko Twoje konto na Macu, a katalog jest poza repo, więc plik do niego nie trafi.
- Plik zostaje po zatrzymaniu bazy. Drugi blok powtórz tylko wtedy, gdy zmieni się klucz albo ktoś usunie katalog bazy.
- **Wartości klucza nikomu nie wysyłaj**, także orkiestratorowi. Nie wklejaj jej do rozmowy, zgłoszenia ani dokumentu.
- Nie zmieniaj klucza później. Po zmianie przestaną działać odnośniki „Wypisz się” z wysłanych wiadomości, a Redacta nie rozpozna osób, które już wykorzystały demo.

### 6. Uruchom bazę ponownie (raz)

Baza czyta klucz i nowe ustawienie API (`policy = "oneshot"`) tylko przy starcie. Zatrzymanie nie usuwa danych.

```bash
shctl db stop --projekt redacta
shctl db start --projekt redacta
```

Sprawdź, czy baza i API naprawdę wstały. Sam koniec komendy startu tego nie potwierdza:

```bash
docker exec supabase_db_redacta pg_isready -U postgres
curl --silent --show-error http://127.0.0.1:55621/functions/v1/api/health
```

| Wynik | Co oznacza |
|---|---|
| `accepting connections`, a potem odpowiedź z `"status":"ok"` | dobrze, przejdź do kroku 7 |
| `No such container`, `is not running`, `Cannot connect to the Docker daemon` albo `Failed to connect` | kontenery nie działają. Sprawdź, czy Docker Desktop jest uruchomiony, i powtórz `shctl db start --projekt redacta` |
| `no response`, `rejecting connections` albo inna odpowiedź API | baza jeszcze startuje. Odczekaj minutę i powtórz obie komendy |

Gdy po drugim starcie wynik nadal jest zły, zatrzymaj się i przekaż go orkiestratorowi. Bez działającej bazy strony się otworzą, ale logowanie i API zwrócą błąd `api_niedostepne`.

Później, np. po restarcie iMaca, wystarczy zwykłe `shctl db start --projekt redacta` i to samo sprawdzenie.

### 7. Uruchom aplikacje

```bash
pnpm dev
```

Zostaw to okno otwarte. Terminal wypisze adresy, m.in. `Serwis: https://localhost:3443/`.

### 8. Sprawdź

W **drugim** oknie Terminala:

```bash
curl --silent --cacert ~/.redacta/certyfikaty/localhost/redacta-ca.crt https://localhost:3443/api/health
curl --silent --cacert ~/.redacta/certyfikaty/localhost/redacta-ca.crt -H 'content-type: application/json' -d '{"id":"00000000-0000-4000-8000-000000000000","token":"0000000000000000000000000000000000000000000000000000000000000000"}' https://localhost:3443/api/zapisy/wypisz
```

Pierwsza odpowiedź ma zawierać `"status":"ok"`. Druga to próba ze zmyślonym odnośnikiem, która sprawdza klucz i niczego nie usuwa:

| Odpowiedź drugiej komendy | Co oznacza |
|---|---|
| `{"kod":"zly_token"}` | dobrze: API ma klucz |
| `"kod":"blad_serwera"` | API nie dostało klucza albo nie działa baza; powtórz drugi blok z kroku 5 i krok 6, a gdy to nie pomoże, zgłoś orkiestratorowi |
| `{"kod":"za_duzo_prob"}` | komenda była użyta kilka razy; odczekaj 15 minut |

Potem zaloguj się na `https://localhost:3443/iskt/`. W menu mają być nowe pozycje „Oczekujące” i „Zapisy na start”, a w „Klienci” Twoi dotychczasowi klienci. Aktualizacja jest gotowa.

Kopię bazy usuń dopiero, gdy sprawdzisz aplikację. Zawiera też dane osób, które później usuną konto.

## Pierwsze uruchomienie

Tylko na komputerze, na którym Redacta jeszcze nie działała. Potrzebne: Node 26, pnpm, uruchomiony Docker Desktop, `shctl` i internet.

1. Wejdź do katalogu, zainstaluj zależności i utwórz `.env.local`. `-n` chroni istniejący plik przed nadpisaniem.

   ```bash
   cd /Users/Shared/sh/projekty/redacta
   pnpm install --frozen-lockfile
   cp -n .env.example .env.local
   ```

   Gdy Terminal odpowie `command not found: pnpm`, uruchom `npm install --global pnpm@12.16.1` i powtórz.
2. Dodaj klucz: wklej **oba bloki** z [kroku 5 aktualizacji](#5-dodaj-klucz-demo-i-zapisów).
3. Uruchom bazę:

   ```bash
   shctl db start --projekt redacta
   shctl db status --projekt redacta
   open -e .env.local
   ```

   Przedostatnia komenda wypisuje lokalne klucze. Wpisz do pliku `SUPABASE_ANON_KEY` i `SUPABASE_SERVICE_ROLE_KEY`. Nikomu ich nie wysyłaj.
4. Załóż pierwszego administratora. Komenda pyta o hasło (12–72 znaki) i działa tylko, gdy nie ma jeszcze żadnego administratora:

   ```bash
   pnpm administrator --email adres@przyklad.pl --imie "Imię Nazwisko"
   ```

5. Uruchom `pnpm dev`. Przy pierwszym starcie powstają certyfikat i manifest wtyczki w `~/.redacta/certyfikaty/localhost/`.
6. W drugim oknie zaufaj certyfikatowi (macOS poprosi o hasło), a potem zamknij całą przeglądarkę (Cmd+Q) i otwórz ją ponownie:

   ```bash
   security add-trusted-cert -r trustRoot -k ~/Library/Keychains/login.keychain-db ~/.redacta/certyfikaty/localhost/redacta-ca.crt
   ```

7. Otwórz `https://localhost:3443/iskt/`, wpisz e-mail i hasło, wybierz „Zaloguj się”. Przy pierwszym logowaniu wybierz „Pokaż kod QR”, zeskanuj go aplikacją do kodów, wpisz „Kod z aplikacji” i wybierz „Potwierdź”.
8. Przygotuj listę „Umowa powierzenia”. Bez opublikowanej listy nie da się niczego sprawdzić ani założyć organizacji z demo. Masz dwie drogi:
   - import wcześniejszego eksportu ([Eksport i import](#eksport-i-import-list)),
   - ręcznie: w „Konta ISKT” wybierz „Zmień” przy swoim koncie i dodaj role „Ekspert” i „Zatwierdzający”, potem dodaj przepisy, szkic listy i dokumenty testowe, wybierz „Uruchom testy” i „Zatwierdź i opublikuj”.

## Przygotowanie pokazu

Zrób to przed spotkaniem.

1. **Zrób kopię bazy** (kroki 2 i 3 aktualizacji). Pozwala wrócić do stanu sprzed pokazu.
2. **Uruchom zbudowaną wersję.** Działa szybciej niż `pnpm dev` i nie ma ekranu „Próba”:

   ```bash
   cd /Users/Shared/sh/projekty/redacta
   pnpm build
   pnpm podglad
   ```

3. **Wgraj wtyczkę do Worda online** w Chrome na iMacu:
   1. Wgraj na OneDrive fikcyjną umowę `docs/07-realizacja/przyklad-umowa-60-stron.docx` i otwórz ją w Wordzie online.
   2. Wybierz **Narzędzia główne → Dodatki → Więcej ustawień → Przekaż mój dodatek**.
   3. W oknie wyboru pliku naciśnij Cmd+Shift+G, wklej `~/.redacta/certyfikaty/localhost/` i wybierz `redacta-manifest.xml`.
   4. Na karcie „Redacta” ma być przycisk „Sprawdź zgodność”.
4. **Otwórz trzy okna:**
   - Chrome, zwykłe okno: Word online oraz panel ISKT `https://localhost:3443/iskt/`, zalogowany jako administrator,
   - Chrome, okno incognito: serwis `https://localhost:3443/`, tu wcielasz się w kolejne osoby,
   - skrzynka z wiadomościami: `http://127.0.0.1:55624`.

### Gdzie czytać wiadomości

Wiadomości nie wychodzą do internetu. Wszystkie trafiają do lokalnej skrzynki **`http://127.0.0.1:55624`**, otwieranej na iMacu. Najnowsza jest na górze, a adresata widać na liście. Możesz więc używać zmyślonych adresów.

| Temat | Kiedy przychodzi |
|---|---|
| „Kod do Redacty” | po założeniu konta i przy pierwszym logowaniu osoby w Wordzie na danym komputerze; 6 cyfr, ważne 15 minut |
| „Masz dostęp do Redacty” | po przypisaniu osoby z „Oczekujące” do organizacji |
| „Zaproszenie do Redacty” | po „Nadaj dostęp” na stronie klienta; ważne 7 dni |
| „Potwierdź zapis na listę oczekujących” | po wysłaniu formularza zapisu; odnośnik działa 7 dni |
| „Jesteś na liście” | po „Powiadom mnie” na koncie albo w Wordzie |
| „Jesteś już na liście” | po ponownym zapisie tego samego adresu |
| „Masz już konto” | po próbie założenia drugiego konta na ten sam adres |
| „Zmiana hasła w Redakcie” | po „Nie pamiętam hasła” |

Po odrzuceniu prośby wiadomość nie przychodzi. Osoba widzi odmowę na swoim koncie.

### Osoby na pokaz

Wszystkie dane są fikcyjne. Przy następnym pokazie zmień adresy, np. na `ewa2@example.com`: jeden adres może mieć jedno konto i jedno demo na 12 miesięcy.

| Osoba | E-mail | Rola w pokazie |
|---|---|---|
| Ewa Próbna | `ewa@example.com` | pracuje samodzielnie, używa demo |
| Jan Testowy | `jan@example.com` | dostaje dostęp przez organizację |
| Anna Wzorcowa | `anna@example.com` | dostaje odmowę i wybiera demo |
| Gość | `gosc@example.com` | zapisuje się na listę |

## Scenariusz pokazu

Przechodź scenariusze w tej kolejności, bo następne korzystają z wyników poprzednich. O-13 jest po O-16, żeby było kogo szukać. Kroki „Serwis” robisz w oknie incognito.

### O-11: strona na komputerze i telefonie

| Krok | Gdzie | Co zrobić | Co ma się stać |
|---|---|---|---|
| 1 | `https://localhost:3443/` | Otwórz stronę i przewiń ją do końca | Nowy wygląd, w menu „Anonimizacja”, „Sprawdzanie dokumentów”, „Ochrona danych”, „Dla kogo”, „Pytania” i przycisk „Zapisz się” |
| 2 | stopka, kolumna „Poradniki” | Otwórz po kolei „Anonimizacja w BIP”, „Dokument a RODO i AI Act”, „Umowa powierzenia RODO”, „Klauzula informacyjna” i „Polityka korzystania z AI” | Każdy poradnik się otwiera, bez „Nie ma takiej strony” |
| 3 | dowolny poradnik | Wybierz „Zaloguj się” w nagłówku | Otwiera się `https://localhost:3443/logowanie` |
| 4 | `https://localhost:3443/` | Włącz widok telefonu: Cmd+Option+I, potem Cmd+Shift+M, szerokość 390. Powtórz kroki 1–3 | Nic nie wychodzi poza ekran, strona nie przesuwa się w bok |

**Powiedz na pokazie:** strona opisuje też anonimizację i ocenę AI, których jeszcze nie ma. Dlatego działa tylko lokalnie ([Warunki publikacji](#warunki-publikacji)).

### O-12: jeden wygląd od konta do raportu

| Krok | Gdzie | Co zrobić | Co ma się stać |
|---|---|---|---|
| 1 | Serwis, `https://localhost:3443/rejestracja` | Wpisz dane Ewy w „Imię i nazwisko”, „E-mail” i „Hasło” (co najmniej 12 znaków), zaznacz „Akceptuję regulamin”, wybierz „Załóż konto” | Strona „Potwierdź e-mail” |
| 2 | `http://127.0.0.1:55624` | Otwórz „Kod do Redacty” i skopiuj 6 cyfr | - |
| 3 | Serwis | Wpisz „Kod z wiadomości”, wybierz „Potwierdź” | Strona „Jak chcesz korzystać z Redacty?” pod `/dostep` |
| 4 | Serwis | Wybierz „Dla siebie” | Strona „Wypróbuj Redactę w trybie demo” |
| 5 | Serwis | Zaznacz „Będę używać Redacty do pracy zawodowej”, „Akceptuję regulamin trybu demo” i „Będę sprawdzać tylko dokumenty fikcyjne”, wybierz „Włącz tryb demo” | „Twoje konto” z napisem „Tryb demo jest włączony.”, Dostęp „Tryb demo”, Sprawdzenia „Wykorzystano 0 z 5” |
| 6 | Word online, fikcyjna umowa | Karta „Redacta” → „Sprawdź zgodność” | Panel „Zaloguj się do Redacty” |
| 7 | Panel w Wordzie | Wpisz „E-mail służbowy” i „Hasło” Ewy, wybierz „Zaloguj się” | „Potwierdź e-mail” |
| 8 | Panel i skrzynka | Przepisz **najnowszy** „Kod do Redacty”, wybierz „Potwierdź” | „Co sprawdzić w tym dokumencie?”, a na górze „Tryb demo. Używaj tylko dokumentów fikcyjnych. Wykorzystano 0 z 5” |
| 9 | Panel | Wybierz listę „Umowa powierzenia”, potem „Sprawdź dokument” | Lista wyników i „Wykorzystano 1 z 5” |
| 10 | Panel | Otwórz wynik „Brakuje zapisu” | „W dokumencie”, „Podstawa” i, jeśli lista go ma, „Proponowany zapis” |
| 11 | Panel | Ustaw kursor w umowie, wybierz „Wstaw zapis” | Zapis w umowie jako śledzona zmiana, w panelu „Cofnij” i „Następny wynik” |
| 12 | Panel | Wybierz „Cofnij”, potem „Dodaj komentarz” | Zapis znika, a w dokumencie jest komentarz |
| 13 | Panel | Wybierz „Wszystkie wyniki”, potem „Utwórz raport” | „Raport ze sprawdzenia” |
| 14 | Panel | Wybierz „Zapisz PDF” | „Raport pobrany. Zwykle trafia do folderu Pobrane.” Plik się otwiera |

Serwis, panel i raport mają to samo pismo i te same kolory.

### O-14: demo osoby

Ewa ma za sobą jedno sprawdzenie. Liczy się każde udane sprawdzenie, także tego samego dokumentu.

| Krok | Gdzie | Co zrobić | Co ma się stać |
|---|---|---|---|
| 1 | Panel w Wordzie | Wybierz logo „Redacta”, a potem „Sprawdź dokument”. Zrób to 4 razy | Licznik rośnie do „Wykorzystano 5 z 5”, za każdym razem są wyniki |
| 2 | Panel | Wybierz logo „Redacta” i „Sprawdź dokument” szósty raz | „Wykorzystano 5 z 5 sprawdzeń” i „To był ostatni dokument w trybie demo. Zapisane raporty zostają u Ciebie.” |
| 3 | Panel | Wybierz „Powiadom mnie” | „Napiszemy na ewa@example.com”, a w skrzynce wiadomość „Jesteś na liście” |
| 4 | Panel | Wybierz „Wszystkie wyniki”, „Utwórz raport”, „Zapisz PDF” | Ostatni raport nadal da się zapisać |
| 5 | Serwis, `https://localhost:3443/konto` | Odśwież stronę | Sprawdzenia „Wykorzystano 5 z 5”, w ramce „Co po zakończeniu demo?” napis „Napiszemy na ewa@example.com” |

Nie zamykaj panelu między krokami 2 i 4: ostatni wynik jest tylko w jego pamięci.

### O-15: osoba z organizacji

| Krok | Gdzie | Co zrobić | Co ma się stać |
|---|---|---|---|
| 1 | Serwis, `https://localhost:3443/konto` | Wybierz „Wyloguj” w nagłówku | Ewa jest wylogowana |
| 2 | Serwis, `https://localhost:3443/rejestracja` | Załóż konto Jana jak w O-12, kroki 1–3 | „Jak chcesz korzystać z Redacty?” |
| 3 | Serwis | Wybierz „Przez organizację” | „Poproś o dostęp” |
| 4 | Serwis | „Nazwa organizacji”: `Gmina Pokazowa`, „Rodzaj organizacji”: „Samorząd”, „NIP (nieobowiązkowo)” zostaw pusty, wybierz „Wyślij prośbę” | „Konto czeka na dostęp” i „ISKT potwierdzi prośbę z Twoją organizacją i wyśle Ci wiadomość.” |
| 5 | Panel ISKT, `https://localhost:3443/iskt/oczekujace` | Odśwież stronę | Jan jest na liście, a przy „Oczekujące” w menu jest licznik. Zapamiętaj liczbę |
| 6 | Panel ISKT | W wierszu Jana wybierz „Przypisz do organizacji” | Okno z danymi prośby |
| 7 | Okno | „Organizacja”: „Nowa organizacja”. Nazwa i typ są wpisane. „NIP”: `3333333333`, „Pierwsza jednostka”: `Urząd Gminy`, resztę zostaw. Wybierz „Przypisz do organizacji” | „Osoba ma dostęp. Organizacja ma demo do DD.MM.RRRR.”, data za 14 dni. Jan znika z listy, licznik jest mniejszy o 1 |
| 8 | `http://127.0.0.1:55624` | Otwórz „Masz dostęp do Redacty” | Odnośnik „Otwórz swoje konto” |
| 9 | Serwis, `/konto` | Odśwież stronę Jana | „Masz dostęp do Redacty w Wordzie.”, Organizacja „Gmina Pokazowa”, Dostęp „Pokazowy” |
| 10 | Panel w Wordzie | „Moje konto” → „Wyloguj”, zaloguj Jana i przepisz nowy „Kod do Redacty” | „Dostęp pokazowy. Używaj tylko dokumentów fikcyjnych.”, bez licznika 5 sprawdzeń |

NIP `3333333333` jest zmyślony, ale ma poprawną sumę kontrolną. Przy następnym pokazie użyj `4444444444` albo `5555555555`: NIP istniejącego klienta podpowie jego organizację zamiast nowej.

### O-16: odrzucenie i typy klientów

| Krok | Gdzie | Co zrobić | Co ma się stać |
|---|---|---|---|
| 1 | Serwis | Wyloguj Jana, załóż konto Anny, wybierz „Przez organizację” i wyślij prośbę dla organizacji `Firma Nieznana`, rodzaj „Firma” | „Konto czeka na dostęp” |
| 2 | Panel ISKT, „Oczekujące” | Odśwież, w wierszu Anny wybierz „Odrzuć” | Okno „Odrzuć: Anna Wzorcowa?” |
| 3 | Okno | Wybierz „Odrzuć” | „Prośba jest odrzucona.” |
| 4 | Serwis, `/konto` | Odśwież stronę Anny | „Nie potwierdziliśmy dostępu przez organizację.” |
| 5 | Serwis | Wybierz „Wypróbuj tryb demo”, zaznacz trzy zgody, wybierz „Włącz tryb demo” | „Tryb demo jest włączony.” |
| 6 | Panel ISKT, `https://localhost:3443/iskt/klienci` | „Typ klienta”: „Osoba indywidualna” | Tylko osoby, m.in. Ewa i Anna, stan „Demo”, w „Ważna do” np. „0 z 5 sprawdzeń” |

### O-13: szukanie klienta

| Krok | Gdzie | Co zrobić | Co ma się stać |
|---|---|---|---|
| 1 | Panel ISKT, `/iskt/klienci` | „Typ klienta”: „Wszystkie”, „Szukaj klienta”: `pokazowa` | Zostaje „Gmina Pokazowa” i inni klienci z tym słowem w nazwie |
| 2 | Panel ISKT | „Stan licencji”: „Próbna” | „Gmina Pokazowa” nadal jest na liście |
| 3 | Panel ISKT | „Stan licencji”: „Wygasła” | „Nie ma takiego klienta. Zmień nazwę albo stan licencji.” |

### O-17: zapis i wypisanie

| Krok | Gdzie | Co zrobić | Co ma się stać |
|---|---|---|---|
| 1 | Serwis, `https://localhost:3443/umowa-powierzenia-rodo#zapis` | „E-mail”: `gosc@example.com`, „Gdzie użyjesz Redacty?”: „W urzędzie lub samorządzie”, wybierz „Zapisz się na listę” | „Sprawdź pocztę i potwierdź zapis. Link działa 7 dni.” |
| 2 | Panel ISKT, `https://localhost:3443/iskt/zapisy` | Odśwież stronę | Gościa **jeszcze nie ma**: lista pokazuje tylko potwierdzone zapisy |
| 3 | `http://127.0.0.1:55624` | Otwórz „Potwierdź zapis na listę oczekujących”, wybierz „Potwierdź zapis” | Strona „Potwierdź zapis” |
| 4 | Serwis | Wybierz „Potwierdź zapis” | „Jesteś na liście. Napiszemy, gdy Redacta będzie gotowa.” |
| 5 | Panel ISKT, „Zapisy na start” | Odśwież stronę | Gość jest na liście, w kolumnie „Strona” ma „Umowa powierzenia RODO”. Jest też Ewa z O-14, ze stroną „Panel w Wordzie” |
| 6 | Panel ISKT | Wybierz „Pobierz całą listę” | „Lista jest pobrana. Zwykle trafia do folderu Pobrane.” Plik `zapisy-na-start.csv` |
| 7 | `http://127.0.0.1:55624` | W tej samej wiadomości wybierz „Wypisz się” | Strona „Wypisz się z listy” |
| 8 | Serwis | Wybierz „Wypisz się” | „Nie ma Cię już na liście. Usunęliśmy Twoje dane.” |
| 9 | Panel ISKT | Odśwież „Zapisy na start” | Gościa nie ma na liście |

### O-18: pokaz bez pomocy

Przejdź po kolei wszystkie scenariusze wyżej, korzystając tylko z tej instrukcji. Wynik jest dobry, gdy nie było błędu ani pytania do orkiestratora. Miejsce, w którym trzeba było zgadywać, zapisz (scenariusz, krok, co było na ekranie) i przekaż orkiestratorowi.

### Sprzątanie po pokazie

1. Zatrzymaj serwer (Ctrl+C).
2. Usuń z komputera raporty PDF, plik `zapisy-na-start.csv` i dokumenty z pokazu. Raport zawiera cytaty z dokumentu.
3. Wybierz, co zrobić z danymi z pokazu. **Bez resetu bazy:**
   - **Zostaw bazę i wyłącz dostępy:** w serwisie każda osoba wybiera na `/konto` „Usuń konto” → „Usuń konto na stałe”, z zaznaczonym „Wypisz mnie też z listy oczekujących”, jeśli to pole jest widoczne. „Gminę Pokazową” blokujesz w panelu ISKT: „Klienci” → „Gmina Pokazowa” → „Zablokuj”, podaj powód.
   - **Wróć do stanu sprzed pokazu:** przywróć kopię według [kopia-bazy.md, krok 4](../../07-realizacja/kopia-bazy.md#4-przywróć-kopię). Znika wtedy wszystko, co zapisano po kopii, nie tylko dane z pokazu.
4. Usuń wtyczkę z Worda online: wyczyść w przeglądarce dane witryn Microsoft 365.
5. Gdy Redacta nie będzie już używana na tym komputerze, usuń zaufanie do certyfikatu:

   ```bash
   security delete-certificate -t -c "Redacta lokalnie (localhost)" ~/Library/Keychains/login.keychain-db
   ```

## Powtórka prób 5, 6, 10 i 11 w Word online

30.12.2026 próby 5, 6 i 11 z [proba-word.md](../../07-realizacja/proba-word.md) skończyły się błędem. Po poprawce trzeba je powtórzyć. Próbę 10 powtarzasz tylko po to, żeby powstała kopia do próby 11. Baza nie jest potrzebna.

**Przygotowanie**

1. Zatrzymaj działający serwer (Ctrl+C) i uruchom wersję z ekranem „Próba”:

   ```bash
   cd /Users/Shared/sh/projekty/redacta
   pnpm proba
   ```

2. Otwórz w Chrome `https://localhost:3443/panel/#/proba`. Ma być „Próba możliwości Worda”, bez ostrzeżenia o certyfikacie.
3. Wgraj manifest jeszcze raz według „Przygotowania pokazu”, krok 3. `pnpm proba` zapisał nową wersję, z przyciskiem „Próba”.
4. **Wgraj umowę od nowa.** Usuń z OneDrive poprzednią `przyklad-umowa-60-stron.docx` albo przy wgrywaniu wybierz zachowanie obu plików. Wgraj plik z `docs/07-realizacja/` i otwórz tę nową kopię: poprzednia ma zmiany z wcześniejszych prób.
5. W nowej umowie wybierz **Redacta → Próba**.

**Próby**

| Próba | Co zrobić | Dobry wynik |
|---|---|---|
| 5. Wstawienie śledzonej zmiany | „Uruchom” i odczekaj kilka sekund: panel czeka na listę zmian Worda do 5 s | „Zapis próbny Redacty” jest na pierwszej stronie raz, oznaczony jako śledzona zmiana. Odpowiedz „Tak” |
| 6. Cofnięcie śledzonej zmiany | Tylko gdy próba 5 się udała. „Uruchom” | Zapis znika, a wcześniejsza zmiana „termin wynosi 30 dni” zostaje. Odpowiedz „Tak” |
| 10. Kopia dokumentu z etykietami | „Uruchom”. Gdy przeglądarka zapyta o nowe okno, zezwól. Nie zamykaj kopii. Wróć do oryginału | W kopii zamiast nazwisk są etykiety, np. `[OSOBA_1]`, oryginał jest bez zmian. Odpowiedz „Tak” w panelu oryginału |
| 11. Przywrócenie danych w kopii | Przejdź do karty **z kopią**, wybierz tam **Redacta → Próba** i „Uruchom” przy tej próbie. Odczekaj kilka sekund | W kopii znów są nazwiska. Odpowiedz „Tak”. Błąd `brak_etykiet` oznacza, że próba poszła w oryginale |

Błąd też jest wynikiem. Nie powtarzaj próby wiele razy. Przy błędzie `zmiana_niesledzona` albo `etykiety_pozostaly` panel podaje dodatkowe szczegóły, bez treści dokumentu: przekaż je w całości, bo wskazują przyczynę.

**Po próbach** wybierz „Kopiuj tabelę” w panelu oryginału, a gdy wyniku próby 11 w niej nie ma, także w panelu kopii. Przekaż tabele orkiestratorowi. Zatrzymaj serwer i przed pokazem uruchom `pnpm build`, a potem `pnpm podglad`: bez tego zostanie ekran „Próba”.

## Warunki publikacji

Redacta nie jest gotowa do pokazania w internecie. Publikacja wymaga **osobnego zlecenia** i spełnienia wszystkich warunków z [ADR-010](../../04-plan/adr/ADR-010-warunki-publikacji.md):

- [ ] Treść strony zgadza się z działającymi funkcjami albo jest wyraźnie oznaczona. Dziś strona opisuje anonimizację i ocenę AI, których nie ma.
- [ ] W stopce są dane kontaktowe ISKT (`REDACTA_ISKT_*`).
- [ ] Regulamin i informację o przetwarzaniu danych przygotował prawnik. Dziś to wersje robocze.
- [ ] Treść prawna pięciu poradników jest potwierdzona.
- [ ] Decyzja właściciela o publikacji jest zapisana w `docs/decyzje.md`.

Do tego czasu `REDACTA_ADRES_PUBLICZNY` zostaje pusty. Każda strona ma wtedy `noindex`, a mapa strony nie powstaje.

## Uruchomienie lokalne

| Polecenie | Buduje | Ekran „Próba” | Kto widzi | Do czego |
|---|---|---|---|---|
| `pnpm dev` | nie | tak | tylko iMac | praca i kontrola po aktualizacji |
| `pnpm podglad` | nie, najpierw `pnpm build` | nie | tylko iMac | pokaz na iMacu |
| `pnpm proba` | tak | tak | tylko iMac | próby w Wordzie online |
| `pnpm dev:siec` | tak | nie | sieć lokalna | pokaz na drugim Macu |
| `pnpm proba:siec` | tak | tak | sieć lokalna | próby na drugim Macu |

| Adres | Co to jest |
|---|---|
| `https://localhost:3443/` | serwis |
| `https://localhost:3443/iskt/` | panel ISKT, dla administratora, eksperta i zatwierdzającego |
| `https://localhost:3443/logowanie` | logowanie klientów, nie do panelu ISKT |
| `https://localhost:3443/panel/` | panel, który otwiera się w Wordzie |
| `https://localhost:3443/api/health` | sprawdzenie, czy API działa |
| `http://127.0.0.1:55624` | lokalna skrzynka z wiadomościami |

### Pokaz na drugim Macu

Ta droga nie była jeszcze sprawdzona w Wordzie. Potrzebny jest Word co najmniej 16.76, a do podkreśleń 16.79.

**Ryzyko:** Docker wystawia porty Supabase 55621–55629 na całą sieć lokalną. Bez zapory inne komputery mogą sięgnąć do bazy i skrzynki z kodami. Zanim uruchomisz `pnpm dev:siec`, sprawdź i zablokuj porty według README, [„Sprawdzenie portów Supabase z sieci”](../../../README.md#sprawdzenie-portów-supabase-z-sieci). Pracuj tylko w zaufanej sieci.

Przeniesienie certyfikatu i manifestu opisuje [proba-word.md, ścieżka B](../../07-realizacja/proba-word.md#ścieżka-b-word-na-drugim-macu); do pokazu użyj `pnpm dev:siec` zamiast `pnpm proba:siec`. Odnośniki w wiadomościach prowadzą do `localhost`, więc konta zakładaj na iMacu, a na drugim Macu tylko się loguj.

## Konfiguracja i zmienne środowiskowe

Polecenia `pnpm` czytają `.env.local` z katalogu projektu. Puste wartości oznaczają ustawienia domyślne.

| Zmienna | Do czego |
|---|---|
| `REDACTA_KLUCZ_HMAC` | klucz demo i odnośników „Wypisz się”; pusty wyłącza demo i zapisy; ta sama wartość musi być w `/Users/Shared/sh/stan/db/redacta/.env.local`, bo stamtąd czyta ją baza (krok 5 aktualizacji) |
| `REDACTA_ISKT_SIEDZIBA`, `REDACTA_ISKT_NIP`, `REDACTA_ISKT_EMAIL`, `REDACTA_ISKT_TELEFON` | dane ISKT w stopce serwisu; pustych strona nie pokazuje; działają po `pnpm build` |
| `REDACTA_ADRES_PUBLICZNY` | adres strony w internecie; zostaw pusty do publikacji |
| `SUPABASE_URL` | adres lokalnego Supabase; pusty to `http://127.0.0.1:55621` |
| `SUPABASE_ANON_KEY` | lokalny klucz publiczny z `shctl db status` |
| `SUPABASE_SERVICE_ROLE_KEY` | lokalny klucz systemowy; wymaga go `pnpm administrator` |
| `REDACTA_PORT` | port serwera; pusty to 3443 |
| `REDACTA_NAZWA_SIECI` | nazwa iMaca w trybie sieci; pusta to nazwa komputera |
| `REDACTA_CERT_DIR` | katalog certyfikatów poza repo |
| `REDACTA_PROBA` | zostaw puste, ustawiają ją polecenia `proba` |
| `REDACTA_DANE_DIR` | pełna ścieżka katalogu na eksport, poza repozytoriami git |
| `REDACTA_ADRES_ISKT` | e-mail do próśb o dostęp i „Napisz do ISKT”; pusty to adres przykładowy, który nie odbiera poczty; działa po `pnpm build` |
| `REDACTA_ADRES` | adres w odnośnikach z wiadomości; pusty to `https://localhost:3443` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_NADAWCA` | poczta; pusta to lokalna skrzynka |
| `SENTRY_DSN` | zgłaszanie błędów; puste to wyłączone |

`REDACTA_ADRES` i `SMTP_*` czyta API działające w Dockerze. Nie sprawdzono, czy wartości z `.env.local` do niego docierają, dlatego na pokaz zostaw je puste.

## Wdrożenie

W tym wydaniu nie ma wdrożenia. „Wydanie” to wybrany commit z `main`, uruchomiony na iMacu.

`scripts/deploy-prod.sh` nie służy do pokazu i odmawia działania na iMacu. Wdrożenie produkcyjne wykona wyłącznie właściciel ze swojego urządzenia, w osobnym zleceniu, po spełnieniu [warunków publikacji](#warunki-publikacji).

## Baza danych i migracje

Baza to Postgres w lokalnym Supabase, schemat `redacta`. Migracje są w `supabase/migrations/`. Dostęp do danych ograniczają reguły RLS, a zapis idzie przez funkcje bazy. Tekst sprawdzanego dokumentu nie trafia do bazy.

Pełną kopię i jej przywrócenie opisuje [kopia-bazy.md](../../07-realizacja/kopia-bazy.md). Migracje na danych poprzedniej wersji, kopię i przywrócenie sprawdza CI (job `baza`) na danych przykładowych.

### Eksport i import list

Eksport zapisuje przepisy, listy z wersjami, dokumenty testowe i ustawienie własnych szkiców. **Nie zastępuje kopii bazy**: nie obejmuje kont, organizacji, licencji, próśb, zapisów na start, sprawdzeń ani dziennika.

1. Utwórz katalog poza repozytoriami git i wpisz jego pełną ścieżkę (bez `~`) w `.env.local` jako `REDACTA_DANE_DIR`.
2. Uruchom `pnpm dane:eksport`. Powstaje plik `redacta-dane-….json` z treścią list. Nie dodawaj go do repo ani nie publikuj.

`pnpm dane:import` działa tylko w nowej bazie, bez przepisów, wersji list i dokumentów testowych. Bierze najnowszy plik, a inny wskazuje `--plik NAZWA`. W bazie z danymi odmawia i niczego nie zmienia. **Nie resetuj bazy, żeby zrobić import**: do odzyskania danych służy kopia.

## Lista migracji

Wszystkie migracje są zgodne wstecz: poprzednia wersja aplikacji działa na nowym schemacie.

Nowe w tym wydaniu:

| Migracja | Co zmienia | Zgodna wstecz | Faza (expand/contract) |
|---|---|---|---|
| `20261230100000_klienci_demo.sql` | typ klienta „osoba”, licencja demo i licznik sprawdzeń | tak | expand |
| `20261230100100_prosby.sql` | prośby o dostęp i ich obsługa w „Oczekujące” | tak | expand |
| `20261230100200_zapisy.sql` | zapisy na start i usuwanie starych danych | tak | expand |
| `20261230160000_zapis_moj_dane.sql` | zapis osoby zalogowanej: nowa wersja funkcji | tak | expand |
| `20261230170000_zapis_moj_bez_poczty.sql` | zapis osoby zalogowanej, gdy poczta nie działa: kolumna i trzy funkcje | tak | expand |

Wcześniejsze:

| Migracja | Co zmienia | Zgodna wstecz | Faza (expand/contract) |
|---|---|---|---|
| `20261226230000_klienci_konta_licencje.sql` | organizacje, jednostki, licencje, osoby, konta, role, urządzenia, dziennik, RLS | tak | expand |
| `20261226230100_operacje.sql` | funkcje zapisu organizacji, licencji, osób, kont i urządzeń | tak | expand |
| `20261227021100_listy.sql` | przepisy, listy, wersje, dokumenty testowe, wyniki testów, ustawienia | tak | expand |
| `20261227043600_listy_panelu.sql` | funkcja z regułami list dla panelu Worda | tak | expand |
| `20261227050000_sprawdzenia.sql` | sprawdzenia, wyniki punktów, wzory zapisów | tak | expand |
| `20261227054500_decyzje.sql` | decyzje przy punktach | tak | expand |
| `20261227093000_konto_panelu.sql` | funkcja z danymi ekranu „Moje konto” | tak | expand |

## Plan rollbacku

Cofamy, gdy po aktualizacji nie działa logowanie, sprawdzenie dokumentu albo raport, a poprawka nie jest pewna. Decyduje właściciel.

**Aplikacja.** Wracasz do numeru wersji zapisanego w kroku 1 aktualizacji. Upewnij się, że agenci nie pracują w tym katalogu, a `git status` nie pokazuje zmian. Zatrzymaj serwer (Ctrl+C) i wpisz ten numer zamiast `COMMIT`:

```bash
git switch --detach COMMIT
pnpm install --frozen-lockfile
shctl db stop --projekt redacta
shctl db start --projekt redacta
pnpm build
pnpm podglad
```

Ponowny start bazy jest potrzebny, bo API też wraca do starszej wersji. Powrót do nowej: `git switch main`, `pnpm install --frozen-lockfile` i kroki 6–8 aktualizacji. Klucza nie usuwaj ani nie zmieniaj: starsza wersja go nie używa, a nowa potrzebuje tego samego.

**Baza.** Zostaje bez zmian. Nie cofamy migracji i nie kasujemy tabel.

**Brakujące albo uszkodzone dane.** Przywróć kopię według [kopia-bazy.md, krok 4](../../07-realizacja/kopia-bazy.md#4-przywróć-kopię). Nigdy `shctl db reset`.

## Monitoring

Nie ma stałego monitoringu. Przed pokazem sprawdź `https://localhost:3443/api/health`, logowanie i jedno sprawdzenie fikcyjnego dokumentu na koncie organizacji, żeby nie zużyć demo.

| Objaw | Co zrobić |
|---|---|
| Demo albo zapis kończy się komunikatem o błędzie, reszta działa | API nie ma klucza: oba bloki z kroku 5 aktualizacji, potem kroki 6 i 8 |
| `command not found: pnpm` | `npm install --global pnpm@12.16.1` |
| API nie odpowiada | sprawdź Docker Desktop i `shctl db status --projekt redacta` |
| Przeglądarka ostrzega o certyfikacie | „Pierwsze uruchomienie”, krok 6, i ponowne uruchomienie przeglądarki |
| „Za dużo prób. Spróbuj ponownie za 15 minut.” | odczekaj 15 minut albo użyj innego fikcyjnego adresu |
| Nie przyszedł kod po rejestracji | sprawdź, czy przyszło „Masz już konto”: ten adres był już użyty |
| „Tryb demo był już włączony na koncie z tym adresem e-mail…” | użyj innego fikcyjnego adresu |
| „Nie ma opublikowanej listy kontrolnej…” przy przypisywaniu | opublikuj listę „Umowa powierzenia” |
| W panelu organizacji nie ma listy | sprawdź, czy lista ma opublikowaną wersję i jest zaznaczona w licencji |

## Znane ograniczenia

- **Word:** w całości nie jest sprawdzone żadne środowisko. W Wordzie online (Chrome na iMacu) działa 9 z 12 prób, a próby 5, 6 i 11 czekają na powtórzenie po poprawce. Word na Macu i Windowsie, Office 2024 i konta Personal albo Family są niesprawdzone.
- **Testy automatyczne** używają atrapy Worda. Przechodzą w Chromium i WebKit.
- Lokalne API jest wolniejsze niż wcześniej, bo każde zapytanie uruchamia nowy proces. To celowe ustawienie, które usuwa błędy zapisu.
- Redacta działa tylko, gdy iMac, Docker i serwer są włączone.
- Dostępna jest tylko lista „Umowa powierzenia”.
- Kopia bazy nie robi się sama.

## Przekazanie do eksploatacji

ISKT przejmuje: przypisywanie osób z „Oczekujące” (prośby znikają po 90 dniach), listę „Zapisy na start”, konta i licencje, treść list oraz kopie bazy przed każdą aktualizacją. Błędy aplikacji zgłasza się orkiestratorowi: co było na ekranie, w którym kroku i o której godzinie, bez haseł, kodów, klucza i treści dokumentów.
