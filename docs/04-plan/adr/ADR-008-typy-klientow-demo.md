# ADR-008: Typy klientów i licencja demo

Status: proponowana
Data: 2026-12-30

## Kontekst

Dostęp daje dziś tylko organizacja z NIP i licencją z datami (ADR-003). Osoba indywidualna ma dostać 5 sprawdzeń bez udziału ISKT (W-22), a organizacja 14 dni po zatwierdzeniu (W-23). Lokalna baza ma dane właściciela, więc nie wolno jej resetować.

## Decyzja

- Osoba indywidualna to organizacja typu `osoba` bez NIP, z jedną jednostką, jednym stanowiskiem i jedną osobą. Dzięki temu RLS, licencje i dziennik działają bez osobnej ścieżki. NIP pozostaje wymagany dla `samorzad` i `firma` (ograniczenie w bazie).
- Nowy rodzaj licencji `demo`: `limit_sprawdzen = 5`, bez daty końca, z listami liczonymi na bieżąco jako wszystkie opublikowane. Demo organizacji to istniejący rodzaj `pokazowa` na 14 dni.
- Demo włącza funkcja bazy na podstawie sesji. Nie przyjmuje od klienta typu, limitu ani organizacji. Blokada na koncie gwarantuje jedno demo.
- Limit liczy serwer: `sprawdzenie_start` blokuje wiersz licencji, dopisuje użycie z identyfikatorem z panelu i odmawia po piątym. Powtórka identyfikatora nie zużywa limitu. `sprawdzenie_zapisz` bez wcześniejszego startu samo rejestruje użycie, więc starszy panel też podlega limitowi.
- `licz_stan` zostaje jedynym miejscem stanu. Wykorzystane demo ma osobną informację o limicie, a nie stan `wygasla`, bo ostatni wynik, wzory i raport działają dalej.
- Przypisanie osoby z demo do organizacji przenosi ją w jednej transakcji; wpis klienta indywidualnego zostaje bez osoby i danych osobowych, z historią liczbową.
- Prośby są w osobnej tabeli, jedna na konto, ze stanami `czeka`, `przypisana`, `odrzucona`.
- Usunięcie konta z demo zostawia HMAC adresu z kluczem serwera na 12 miesięcy, tylko do odmowy ponownego demo.

Minimalne dowody: pgTAP pozytywne i negatywne dla każdej funkcji i roli, dwa równoczesne starty przy jednym wolnym, krok CI z migracją na danych poprzedniej wersji, RLS nowych tabel.

## Rozważane opcje

1. Osoba jako organizacja typu `osoba` (wybrana): najmniej nowych ścieżek dostępu.
2. Licencja bezpośrednio przy koncie: druga ścieżka w każdej funkcji i polityce RLS.
3. Licznik w panelu Worda: łatwy do obejścia.

## Konsekwencje

Zmiany są zgodne wstecz: nowe kolumny są opcjonalne, a ograniczenia tylko poszerzane. Osoba może obejść limit nowym adresem e-mail; przyjmujemy to ryzyko w wersji pokazowej. Panel liczy wynik na komputerze, więc serwer pilnuje liczby startów i dostępu do wzorów, a nie samego szukania fraz.
