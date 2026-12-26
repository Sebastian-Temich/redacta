# ADR-001: Praca lokalna, stack i ochrona danych w lokalnej bazie

Status: proponowana
Data: 2026-12-26

## Kontekst

Właściciel zdecydował 26 grudnia 2026, że serwis i Supabase działają na razie na iMacu, a próby w Wordzie odbywają się na innym Macu z nowszym Wordem. Chmura jest późniejszym zleceniem. Panel w Wordzie musi być podany przez HTTPS, a lokalny Supabase działa po HTTP. `shctl db` prowadzi jeden stack projektu, wspólny dla głównego klonu i wszystkich worktree, więc `shctl db reset` kasuje dane wpisane w panelu ISKT.

## Decyzja

- Monorepo pnpm: `apps/panel`, `apps/www`, `apps/iskt`, `packages/silnik`, `packages/kontrakt`, `supabase`.
- Jeden lokalny serwer HTTPS pod `https://localhost` z portem z konfiguracji podaje panel Worda (`/panel/`), panel ISKT (`/iskt/`) i serwis (`/`), a `/api/` przekazuje do Edge Functions. Przeglądarka i Word widzą jeden adres, więc nie ma treści mieszanej ani CORS.
- Domyślnie serwer aplikacji nasłuchuje wyłącznie na `127.0.0.1`.
- Do prób na drugim Macu służy osobne polecenie, które włącza tryb sieci lokalnej: serwer HTTPS słucha w zaufanej sieci pod nazwą iMaca (`NAZWA.local`), a polecenie tworzy certyfikat i manifest dla tej nazwy. Tryb wyłącza się razem z poleceniem.
- W trybie sieci drugi Mac korzysta tylko z adresu HTTPS aplikacji. Aplikacja nie przekazuje dalej bazy, Studio, skrzynki pocztowej ani adresu Supabase Auth. T1 sprawdza, czy porty `55621-55629` są niedostępne z sieci; jeśli Docker je wystawia, instrukcja każe właścicielowi zablokować je zaporą przed próbą.
- Na drugi Mac trafiają tylko publiczny certyfikat i manifest. Klucz prywatny urzędu certyfikacji zostaje na iMacu, poza repo. Po próbach właściciel usuwa zaufanie do certyfikatu.
- API to jedna funkcja Supabase z Hono. Szkielet sprawdza ją testem dymnym przez `shctl db start`. Gdy Edge Functions nie ruszą w tym układzie, ta sama aplikacja Hono działa lokalnie w Node, a zmianę zapisuje ten ADR.
- Kod wspólny z `packages/silnik` trafia do funkcji jako plik zbudowany w `supabase/functions/_shared/`; CI sprawdza, że jest aktualny.
- Poczta idzie do lokalnej skrzynki Supabase. Adres SMTP jest zmienną środowiska.
- Przepisy, listy i umowy testowe mają eksport i import poleceniem do katalogu spoza repo wskazanego zmienną `REDACTA_DANE_DIR`. Eksport nie zawiera kont ani osób. Przed migracją, resetem i pokazem wykonuje się eksport.
- Sentry jest wyłączone, dopóki zmienna DSN jest pusta.

## Rozważane opcje

- Vercel i Supabase Cloud od razu: odrzucone decyzją właściciela.
- Osobny stack Supabase na pokaz: czystszy, ale `shctl db` obsługuje jeden stack naraz i jeden blok portów.
- Cała aplikacja uruchomiona na drugim Macu: wymaga tam Dockera, repo i osobnej bazy.
- Tunel SSH do iMaca: bez otwierania portu aplikacji, ale wymaga włączenia logowania zdalnego. Zostaje zapasem, gdy sieć blokuje połączenie.
- Next.js zamiast Astro i Edge Functions: mniej aplikacji, ale API trzeba by przenosić przy przejściu do Supabase.

## Konsekwencje

- Pokaz działa na Macu w tej samej sieci co iMac, po zaufaniu certyfikatowi i instalacji manifestu. iMac musi być włączony. Kody odczytuje się na iMacu z lokalnej skrzynki.
- Nie ma stagingu, podglądów PR ani Lighthouse na stagingu. Dowodem są testy E2E w CI i próby na iMacu.
- Przejście do chmury zmienia adresy, pocztę i wdrożenie. Wymaga nowego ADR i zlecenia.

Minimalne dowody w zadaniach:

- test dymny `/api/health` przez adres HTTPS;
- test, że bez trybu sieci serwer słucha tylko na `127.0.0.1`, a w trybie sieci nie przekazuje ścieżek Supabase Auth, Studio i REST;
- test, że klucze i certyfikaty nie trafiają do repo;
- `shctl db reset`, import i porównanie: listy i umowy testowe wracają bez zmian;
- test, że eksport nie zawiera danych osobowych i nie zapisuje w repo.
