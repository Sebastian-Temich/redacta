# Próba możliwości Worda: instrukcja i wyniki

Instrukcja dla właściciela (W-01, O-1). Są dwie osobne ścieżki. Zacznij od A, potem powtórz próby w B:

| Ścieżka | Gdzie działa Word | Polecenie startu na iMacu | Adres |
|---|---|---|---|
| A | Word online w przeglądarce na iMacu | `pnpm proba` | `https://localhost:3443` |
| B | Word na drugim Macu | `pnpm proba:siec` | `https://NAZWA.local:3443` |

Używaj **wyłącznie** przykładowej umowy `docs/07-realizacja/przyklad-umowa-60-stron.docx`. Ma 60 stron i same fikcyjne
dane. Nie otwieraj w próbach dokumentów klientów. Baza (Supabase) nie jest potrzebna.

## Przygotowanie na iMacu (raz)

W Terminalu:

```bash
cd /Users/Shared/sh/projekty/redacta
pnpm install --frozen-lockfile
```

Gdy Terminal odpowie `command not found: pnpm`, uruchom `npm install --global pnpm@12.16.1` i powtórz.

## Ścieżka A: Word online na iMacu

Serwer działa tylko dla tego iMaca. Trybu sieci nie włączaj.

### A1. Uruchom serwer

```bash
cd /Users/Shared/sh/projekty/redacta
pnpm proba
```

Polecenie buduje aplikację i wypisuje adresy. Zostaw to okno otwarte. Serwer zatrzymuje Ctrl+C.

### A2. Zaufaj certyfikatowi

W drugim oknie Terminala (macOS poprosi o hasło):

```bash
security add-trusted-cert -r trustRoot -k ~/Library/Keychains/login.keychain-db ~/.redacta/certyfikaty/localhost/redacta-ca.crt
```

Zamknij całą przeglądarkę (Cmd+Q) i otwórz ją ponownie.

### A3. Sprawdź połączenie

Otwórz w przeglądarce `https://localhost:3443/panel/#/proba`. Ma się pojawić „Próba możliwości Worda”, bez ostrzeżenia
o certyfikacie. Poza Wordem działają tu tylko próby połączenia, PDF i sesji.

### A4. Wgraj wtyczkę

1. Zaloguj się na `https://www.office.com`, wgraj umowę przykładową na OneDrive i otwórz ją w Wordzie online.
2. Wybierz **Narzędzia główne → Dodatki → Więcej ustawień → Przekaż mój dodatek**. W angielskim Wordzie:
   **Home → Add-ins → More Settings → Upload My Add-in**. Polskie nazwy mogą się nieco różnić.
3. W oknie wyboru pliku naciśnij Cmd+Shift+G, wklej `~/.redacta/certyfikaty/localhost/` i wybierz `redacta-manifest.xml`.
4. Na karcie **Redacta** wybierz **Próba**.

Microsoft nie potwierdza w dokumentacji, że Word online połączy się z `localhost`. To pierwsza rzecz do sprawdzenia:

- gdy przeglądarka zapyta o dostęp do sieci lokalnej albo do urządzeń w sieci, zezwól;
- gdy panel się nie otworzy, wpisz w tabeli A przy „Połączenie z iMakiem” wynik `błąd` i komunikat z panelu. Powtórz w
  innej przeglądarce. Gdy w żadnej nie działa, reszta tabeli A zostaje „niesprawdzone”. Przejdź do ścieżki B.

### A5. Wykonaj próby

Przejdź do części „Próby”. Wynik wklej do tabeli A.

### A6. Posprzątaj

1. Zatrzymaj serwer (Ctrl+C).
2. Usuń wtyczkę: Word online trzyma ją w pamięci przeglądarki, więc wyczyść dane witryn Microsoft 365 w ustawieniach
   przeglądarki. Zrób to po skopiowaniu tabeli.
3. Usuń zaufanie do certyfikatu:

```bash
security delete-certificate -t -c "Redacta lokalnie (localhost)" ~/Library/Keychains/login.keychain-db
```

## Ścieżka B: Word na drugim Macu

Drugi Mac musi mieć Worda co najmniej 16.76 (Word → O programie Word) i być w tej samej, zaufanej sieci. Podkreślenia
wymagają wersji 16.79.

### B1. Uruchom serwer w trybie sieci

Na iMacu:

```bash
cd /Users/Shared/sh/projekty/redacta
pnpm proba:siec
```

Gdy macOS zapyta, czy `node` może przyjmować połączenia, zezwól. Polecenie wypisze adres `https://NAZWA.local:3443`; w
dalszych krokach wstaw tę nazwę zamiast `NAZWA`.

Porty bazy mają być niedostępne z sieci. Gdy na iMacu działa Supabase projektu, zatrzymaj go (`shctl db stop --projekt
redacta`) albo sprawdź porty według `README.md`, „Sprawdzenie portów Supabase z sieci”.

### B2. Sprawdź połączenie z iMakiem

W Terminalu **na drugim Macu**:

```bash
curl --insecure --silent --show-error --output /dev/null --write-out '%{http_code}\n' https://NAZWA.local:3443/panel/
```

Wynik `200` oznacza, że połączenie działa. Przy innym wyniku sprawdź, czy oba komputery są w tej samej sieci i czy
zapora na iMacu przepuszcza `node`. Bez połączenia nie idź dalej: zapisz komunikat i przekaż go orkiestratorowi
(zapasem jest tunel SSH, ADR-001).

### B3. Przenieś trzy pliki

Na iMacu w Finderze naciśnij Cmd+Shift+G i wklej `~/.redacta/certyfikaty/NAZWA.local/`. Przez AirDrop wyślij na drugi
Mac tylko:

- `redacta-ca.crt`,
- `redacta-manifest.xml`,
- umowę przykładową z `docs/07-realizacja/`.

Pliku `serwer.key` nie przenoś. Dalsze komendy zakładają, że pliki są w folderze Pobrane.

### B4. Zaufaj certyfikatowi

Na drugim Macu:

```bash
security add-trusted-cert -r trustRoot -k ~/Library/Keychains/login.keychain-db ~/Downloads/redacta-ca.crt
```

Otwórz w Safari `https://NAZWA.local:3443/panel/#/proba`. Strona ma się otworzyć bez ostrzeżenia.

### B5. Zainstaluj wtyczkę

Zamknij Worda (Cmd+Q). Na drugim Macu:

```bash
mkdir -p ~/Library/Containers/com.microsoft.Word/Data/Documents/wef
cp ~/Downloads/redacta-manifest.xml ~/Library/Containers/com.microsoft.Word/Data/Documents/wef/
```

Otwórz umowę przykładową w Wordzie. Wybierz **Narzędzia główne → Dodatki → Redacta**, a potem na karcie **Redacta**
przycisk **Próba**.

### B6. Wykonaj próby

Przejdź do części „Próby”. Wynik wklej do tabeli B.

### B7. Posprzątaj

1. Na iMacu zatrzymaj serwer (Ctrl+C). To wyłącza tryb sieci.
2. Na drugim Macu zamknij Worda. W Finderze naciśnij Cmd+Shift+G, wklej
   `~/Library/Containers/com.microsoft.Word/Data/Documents/wef` i usuń zawartość folderu. Jeśli są tam pliki innych
   dodatków, najpierw je skopiuj: Microsoft zaleca czyścić cały folder, a nie pojedyncze pliki.
3. Na drugim Macu usuń zaufanie do certyfikatu:

```bash
security delete-certificate -t -c "Redacta lokalnie (NAZWA.local)" ~/Library/Keychains/login.keychain-db
```

## Próby

Popraw w panelu wersję systemu (menu Apple → Ten Mac). Wykonuj próby po kolei przyciskiem **Uruchom**. Gdy panel zada
pytanie, sprawdź dokument i odpowiedz **Tak** albo **Nie**. Błąd też jest wynikiem: nie powtarzaj próby w
nieskończoność, przejdź do następnej.

| Nr | Próba | Co zrobić i sprawdzić |
|---|---|---|
| 1 | Połączenie z iMakiem | Sam przycisk. Jeśli panel w ogóle się nie otworzył, wpisz błąd ręcznie |
| 2 | Odczyt dokumentu | Sam przycisk. Panel podaje czas i pominięte części |
| 3 | Przejście do miejsca w tekście | Najpierw przewiń umowę na koniec |
| 4 | Podkreślenie | Szukaj na pierwszej stronie słów „Miejsce próby Redacty” |
| 5 | Wstawienie śledzonej zmiany | Zapis ma być oznaczony jako zmiana, a nie zwykły tekst |
| 6 | Cofnięcie śledzonej zmiany | Zapis znika, a wcześniejsza zmiana „termin wynosi 30 dni” zostaje |
| 7 | Dodanie komentarza | Komentarz przy tych samych słowach |
| 8 | Cofnięcie komentarza | Znika tylko komentarz próbny |
| 9 | Pobranie pliku PDF z panelu | Znajdź i otwórz `redacta-proba.pdf`. Microsoft nie potwierdza, że panel może pobrać plik; gdy nic się nie zapisze, odpowiedz „Nie” |
| 10 | Kopia dokumentu z etykietami | Zezwól na nowe okno, jeśli przeglądarka zapyta. Nie zamykaj kopii |
| 11 | Przywrócenie danych w kopii | W otwartej kopii wybierz **Redacta → Próba** i uruchom tę próbę tam |
| 12 | Sesja po ponownym uruchomieniu | Uruchom, zamknij całego Worda albo całą przeglądarkę (Cmd+Q), otwórz umowę i panel ponownie, uruchom jeszcze raz. Na pytanie „Czy to już drugie uruchomienie…” odpowiedz za pierwszym razem „Nie”. Jeśli pojawi się także po zamknięciu Worda, odpowiedz „Tak”: panel zapisze błąd `sesja_utracona`. Jeśli Word nie był zamknięty, odpowiedz „Nie” na pytanie o zamknięcie i powtórz próbę |

Zanim zamkniesz Worda w próbie 12, wybierz **Kopiuj tabelę** i zapisz ją, np. w Notatkach: gdy Word zgubi pamięć panelu,
zgubi też wyniki prób 1–11. Po próbie 12 skopiuj tabelę jeszcze raz i wklej ją niżej w miejsce pustej. Jeśli wyniki
zniknęły, wklej tabelę zapisaną wcześniej i zmień w niej tylko wiersz próby 12.

Wypełnione tabele przekaż orkiestratorowi. On zapisuje je tutaj i uzupełnia ADR-005.

## Tabela A: Word online na iMacu

### Wynik z 2026-12-30

Powtórka wszystkich prób, wyniki przekazane przez właściciela 2026-12-30. Działa 9 z 12, także 8, 10 i 12. Dokument nie był
świeży: miał 8 komentarzy zamiast 6 i 94901 znaków zamiast 94938.

- 5 (wstawienie) i 11 (przywrócenie): przyczyna nie jest ustalona. Po zmianie z #86 panel czeka na listę zmian do 5 s,
  ponawia zamianę etykiet, a przy błędzie podaje szczegóły bez treści dokumentu.
- 6 (cofnięcie): skutek próby 5, w dokumencie nie było zapisu do cofnięcia.

Do powtórzenia na świeżo wgranej umowie: 5, 6, 10 (tylko żeby powstała kopia) i 11. Instrukcja:
[pokaz.md](../wydanie/techniczna/pokaz.md#powtórka-prób-5-6-10-i-11-w-word-online).

| Środowisko | Wersja Worda | System | Próba | Wynik | Kod i szczegóły | Zamiennik |
|---|---|---|---|---|---|---|
| Word w przeglądarce | WordApi 1.12 | macOS, Chrome 159 | Połączenie z iMakiem | działa | - | - |
| Word w przeglądarce | WordApi 1.12 | macOS, Chrome 159 | Odczyt dokumentu | działa | czas: 0,95 s (tekst 0,05 s, plik 0,90 s); akapity: 388, znaki: 94901, tabele: 12; pominięte: nagłówki (1), stopki (1), przypisy dolne (15), komentarze (8), pola tekstowe (1), śledzone zmiany (1), metadane (autor, tytuł) (2) | - |
| Word w przeglądarce | WordApi 1.12 | macOS, Chrome 159 | Przejście do miejsca w tekście | działa | - | - |
| Word w przeglądarce | WordApi 1.12 | macOS, Chrome 159 | Podkreślenie | działa | - | - |
| Word w przeglądarce | WordApi 1.12 | macOS, Chrome 159 | Wstawienie śledzonej zmiany | błąd | zmiana_niesledzona | brak w ADR-005, decyduje właściciel |
| Word w przeglądarce | WordApi 1.12 | macOS, Chrome 159 | Cofnięcie śledzonej zmiany | błąd | brak_zapisu | brak w ADR-005, decyduje właściciel |
| Word w przeglądarce | WordApi 1.12 | macOS, Chrome 159 | Dodanie komentarza | działa | - | - |
| Word w przeglądarce | WordApi 1.12 | macOS, Chrome 159 | Cofnięcie komentarza | działa | - | - |
| Word w przeglądarce | WordApi 1.12 | macOS, Chrome 159 | Pobranie pliku PDF z panelu | działa | 11 KB | - |
| Word w przeglądarce | WordApi 1.12 | macOS, Chrome 159 | Kopia dokumentu z etykietami | działa | - | - |
| Word w przeglądarce | WordApi 1.12 | macOS, Chrome 159 | Przywrócenie danych w kopii | błąd | etykiety_pozostaly: Liczba nieprzywróconych etykiet: 1. | brak w ADR-005, decyduje właściciel |
| Word w przeglądarce | WordApi 1.12 | macOS, Chrome 159 | Sesja po ponownym uruchomieniu | działa | panel pamięta zapis z 2026-12-27T19:19:02.401Z | - |

### Wynik z 2026-12-27

Pierwsze uruchomienie, wyniki przekazane przez właściciela 2026-12-27. Próby 8 i 10–12 powtórzono 2026-12-30 (wyżej).
Uwagi z tamtego czasu:

- 8 (cofnięcie komentarza): powtórzona 2026-12-30, nadal `komentarz_zmieniony`, ale przyczyna jest ustalona. Word online
  podaje na liście odpowiedzi sam komentarz (ten sam identyfikator i treść), a Redacta uznaje to za cudzą odpowiedź.
  Poprawka: QA-M4-4 w `docs/08-qa/zadania-M4.yaml`. Po niej próba do powtórzenia.
- 10 (kopia): brak odpowiedzi „Tak” albo „Nie” w panelu.
- 11 (przywrócenie): panel nie znalazł etykiet, czyli próba poszła w dokumencie bez etykiet, prawdopodobnie w oryginale.
- 12 (sesja): wynik zależy od tego, czy przeglądarka była w całości zamknięta między uruchomieniami; do potwierdzenia.

| Środowisko | Wersja Worda | System | Próba | Wynik | Kod i szczegóły | Zamiennik |
|---|---|---|---|---|---|---|
| Word w przeglądarce | 0.0.0.0 (WordApi 1.12) | macOS, Chrome 159.0.0.0 | Połączenie z iMakiem | działa | https://localhost:3443 | - |
| Word w przeglądarce | 0.0.0.0 (WordApi 1.12) | macOS, Chrome 159.0.0.0 | Odczyt dokumentu | działa | czas: 0,94 s (tekst 0,05 s, plik 0,89 s); akapity: 388, znaki: 94938, tabele: 12; pominięte: nagłówki (1), stopki (1), przypisy dolne (15), komentarze (6), pola tekstowe (1), śledzone zmiany (1), metadane (autor, tytuł) (2) | - |
| Word w przeglądarce | 0.0.0.0 (WordApi 1.12) | macOS, Chrome 159.0.0.0 | Przejście do miejsca w tekście | działa | przejście wykonane | - |
| Word w przeglądarce | 0.0.0.0 (WordApi 1.12) | macOS, Chrome 159.0.0.0 | Podkreślenie | działa | podkreślenie dodane | - |
| Word w przeglądarce | 0.0.0.0 (WordApi 1.12) | macOS, Chrome 159.0.0.0 | Wstawienie śledzonej zmiany | działa | zapis wstawiony, tryb śledzenia przywrócony | - |
| Word w przeglądarce | 0.0.0.0 (WordApi 1.12) | macOS, Chrome 159.0.0.0 | Cofnięcie śledzonej zmiany | działa | zapis cofnięty | - |
| Word w przeglądarce | 0.0.0.0 (WordApi 1.12) | macOS, Chrome 159.0.0.0 | Dodanie komentarza | działa | komentarz dodany | - |
| Word w przeglądarce | 0.0.0.0 (WordApi 1.12) | macOS, Chrome 159.0.0.0 | Cofnięcie komentarza | błąd | komentarz_zmieniony: Ktoś zmienił ten komentarz albo na niego odpowiedział. | brak w ADR-005, decyduje właściciel |
| Word w przeglądarce | 0.0.0.0 (WordApi 1.12) | macOS, Chrome 159.0.0.0 | Pobranie pliku PDF z panelu | działa | PDF utworzony, 11 KB | - |
| Word w przeglądarce | 0.0.0.0 (WordApi 1.12) | macOS, Chrome 159.0.0.0 | Kopia dokumentu z etykietami | niesprawdzone | czeka na odpowiedź osoby testującej | - |
| Word w przeglądarce | 0.0.0.0 (WordApi 1.12) | macOS, Chrome 159.0.0.0 | Przywrócenie danych w kopii | błąd | brak_etykiet: W tym dokumencie nie ma etykiet. Otwórz panel w kopii. | brak w ADR-005, decyduje właściciel |
| Word w przeglądarce | 0.0.0.0 (WordApi 1.12) | macOS, Chrome 159.0.0.0 | Sesja po ponownym uruchomieniu | błąd | sesja_utracona: po ponownym uruchomieniu panel nie pamięta poprzedniego zapisu | brak w ADR-005, decyduje właściciel |

## Tabela B: Word na drugim Macu

| Środowisko | Wersja Worda | System | Próba | Wynik | Kod i szczegóły | Zamiennik |
|---|---|---|---|---|---|---|
| Word na Macu | - | - | Połączenie z iMakiem | niesprawdzone | - | - |
| Word na Macu | - | - | Odczyt dokumentu | niesprawdzone | - | - |
| Word na Macu | - | - | Przejście do miejsca w tekście | niesprawdzone | - | - |
| Word na Macu | - | - | Podkreślenie | niesprawdzone | - | - |
| Word na Macu | - | - | Wstawienie śledzonej zmiany | niesprawdzone | - | - |
| Word na Macu | - | - | Cofnięcie śledzonej zmiany | niesprawdzone | - | - |
| Word na Macu | - | - | Dodanie komentarza | niesprawdzone | - | - |
| Word na Macu | - | - | Cofnięcie komentarza | niesprawdzone | - | - |
| Word na Macu | - | - | Pobranie pliku PDF z panelu | niesprawdzone | - | - |
| Word na Macu | - | - | Kopia dokumentu z etykietami | niesprawdzone | - | - |
| Word na Macu | - | - | Przywrócenie danych w kopii | niesprawdzone | - | - |
| Word na Macu | - | - | Sesja po ponownym uruchomieniu | niesprawdzone | - | - |

## Pozostałe środowiska

| Środowisko | Próba | Wynik |
|---|---|---|
| Word na Windows | wszystkie próby | niesprawdzone |
| Office 2024 | wszystkie próby | niesprawdzone |
| Konto Personal lub Family | wszystkie próby | niesprawdzone |

## Źródła

- [Wgranie dodatku w Wordzie online](https://learn.microsoft.com/en-us/office/dev/add-ins/testing/sideload-office-add-ins-for-testing)
- [Instalacja dodatku na Macu](https://learn.microsoft.com/en-us/office/dev/add-ins/testing/sideload-an-office-add-in-on-mac)
- [Usuwanie dodatku i pamięci podręcznej](https://learn.microsoft.com/en-us/office/dev/add-ins/testing/clear-cache)
- [Wersje Worda i zestawy WordApi](https://learn.microsoft.com/en-us/javascript/api/requirement-sets/word/word-api-requirement-sets)
