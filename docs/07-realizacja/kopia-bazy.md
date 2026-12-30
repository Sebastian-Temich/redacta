# Pełna kopia lokalnej bazy

Dla właściciela. Kopię robisz przed każdą zmianą bazy, czyli przed `shctl db migrate`. Zawiera wszystko: konta z hasłami (zaszyfrowanymi), organizacje, licencje, listy i sprawdzenia.

Komendy uruchamiasz w osobnym oknie Terminala, po kolei. Baza musi działać (`shctl db status --projekt redacta`).

Plik kopii zawiera dane osobowe. Zostaje na iMacu, poza repo. Nie wysyłaj go i nie wgrywaj do chmury.

## 1. Zrób kopię

```sh
umask 077
mkdir -p /Users/Shared/sh/stan/redacta-dane/kopie
chmod 700 /Users/Shared/sh/stan/redacta-dane/kopie
cd /Users/Shared/sh/stan/redacta-dane/kopie
KOPIA="redacta-$(date +%Y%m%d-%H%M%S).dump"
docker exec supabase_db_redacta bash -c 'PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -h 127.0.0.1 -U supabase_admin -d postgres -Fc' > "$KOPIA" && echo "Kopia gotowa: $KOPIA" || echo "BŁĄD: kopia się nie udała, nie zmieniaj bazy"
```

`umask 077` sprawia, że plik czyta tylko Twoje konto na Macu.

## 2. Sprawdź kopię

W tym samym oknie:

```sh
ls -l "$KOPIA"
docker exec -i supabase_db_redacta pg_restore --list < "$KOPIA" | grep -E "TABLE DATA (auth users|redacta (organizacje|licencje|osoby|sprawdzenia)) "
```

Kopia jest dobra, gdy:

- `ls` pokazuje na początku `-rw-------` i rozmiar większy od zera,
- druga komenda wypisuje 5 wierszy: `auth users` oraz `redacta` z tabelami `organizacje`, `licencje`, `osoby` i `sprawdzenia`.

Gdy czegoś brakuje, nie zmieniaj bazy i zrób kopię jeszcze raz.

Zapisz też, ile jest danych. Porównasz te liczby po zmianie:

```sh
docker exec supabase_db_redacta psql -U postgres -d postgres -c "select (select count(*) from auth.users) as konta, (select count(*) from redacta.organizacje) as organizacje, (select count(*) from redacta.licencje) as licencje, (select count(*) from redacta.sprawdzenia) as sprawdzenia"
```

## 3. Zmień bazę

Dopiero teraz, z głównej kopii projektu po scaleniu zmian:

```sh
cd /Users/Shared/sh/projekty/redacta
shctl db migrate --projekt redacta
```

Nigdy `shctl db reset`: usuwa wszystkie dane.

Powtórz ostatnią komendę z kroku 2. Liczby mają być takie same.

## 4. Przywróć kopię

Tylko gdy po zmianie danych brakuje albo aplikacja nie działa. Przywrócenie cofa bazę do chwili kopii: wszystko, co zapisano później, znika. Dlatego najpierw zrób kopię obecnego stanu (krok 1), a potem w nowym oknie Terminala wpisz nazwę pliku, do którego wracasz:

```sh
cd /Users/Shared/sh/stan/redacta-dane/kopie
ls -l
KOPIA="redacta-RRRRMMDD-GGMMSS.dump"
```

Przywróć dane. Baza zmienia się dopiero na końcu, w jednej transakcji, więc przy błędzie zostaje taka, jaka była:

```sh
docker cp "$KOPIA" supabase_db_redacta:/tmp/kopia.dump
docker exec -i supabase_db_redacta bash -s <<'KONIEC' && echo "Przywrócono" || echo "BŁĄD: baza bez zmian"
set -eu
cd /tmp
pg_restore --list kopia.dump | grep -E ' (auth|redacta|supabase_migrations) ' | grep -vE 'SCHEMA (- )?(auth|supabase_migrations) ' > kopia.lista
echo 'drop schema if exists redacta cascade;' > kopia.sql
pg_restore --clean --if-exists -L kopia.lista -f - kopia.dump >> kopia.sql
PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -U supabase_admin -d postgres -X -q -v ON_ERROR_STOP=1 --single-transaction -f kopia.sql > /dev/null
KONIEC
docker exec -u root supabase_db_redacta rm -f /tmp/kopia.dump /tmp/kopia.lista /tmp/kopia.sql
```

Ostatnia komenda usuwa kopię z kontenera, żeby dane nie leżały w dwóch miejscach. Te same komendy sprawdza CI na danych przykładowych (job `baza`, krok „Kopia, migracje na danych poprzedniej wersji i przywrócenie”).

Potem uruchom bazę od nowa i sprawdź liczby komendą z kroku 2:

```sh
shctl db stop --projekt redacta
shctl db start --projekt redacta
```

Gdy widzisz „BŁĄD”, niczego nie powtarzaj i niczego nie usuwaj. Skopiuj treść błędu i przekaż ją orkiestratorowi.

## Porządek w kopiach

Kopia zawiera też dane osób, które później usunęły konto. Trzymaj ją do czasu, aż sprawdzisz aplikację po zmianie, a potem usuń plik.
