# ADR-001: Praca lokalna, stack i ochrona danych w lokalnej bazie

Status: proponowana
Data: 2026-12-26

## Kontekst

Właściciel zdecydował 26 grudnia 2026, że serwis, Supabase i Word działają na razie na iMacu. Chmura jest późniejszym zleceniem. Panel w Wordzie musi być podany przez HTTPS, a lokalny Supabase działa po HTTP. `shctl db` prowadzi jeden stack projektu, wspólny dla głównego klonu i wszystkich worktree, więc `shctl db reset` kasuje dane wpisane w panelu ISKT.

## Decyzja

- Monorepo pnpm: `apps/panel`, `apps/www`, `apps/iskt`, `packages/silnik`, `packages/kontrakt`, `supabase`.
- Jeden lokalny serwer HTTPS pod `https://localhost` z portem z konfiguracji podaje panel Worda (`/panel/`), panel ISKT (`/iskt/`) i serwis (`/`), a `/api/` przekazuje do Edge Functions. Przeglądarka i Word widzą jeden adres, więc nie ma treści mieszanej ani CORS.
- Serwery nasłuchują wyłącznie na `127.0.0.1`.
- API to jedna funkcja Supabase z Hono. Szkielet sprawdza ją testem dymnym przez `shctl db start`. Gdy Edge Functions nie ruszą w tym układzie, ta sama aplikacja Hono działa lokalnie w Node, a zmianę zapisuje ten ADR.
- Kod wspólny z `packages/silnik` trafia do funkcji jako plik zbudowany w `supabase/functions/_shared/`; CI sprawdza, że jest aktualny.
- Poczta idzie do lokalnej skrzynki Supabase. Adres SMTP jest zmienną środowiska.
- Przepisy, listy i umowy testowe mają eksport i import poleceniem do katalogu spoza repo wskazanego zmienną `REDACTA_DANE_DIR`. Eksport nie zawiera kont ani osób. Przed migracją, resetem i pokazem wykonuje się eksport.
- Sentry jest wyłączone, dopóki zmienna DSN jest pusta.

## Rozważane opcje

- Vercel i Supabase Cloud od razu: odrzucone decyzją właściciela.
- Osobny stack Supabase na pokaz: czystszy, ale `shctl db` obsługuje jeden stack naraz i jeden blok portów.
- Next.js zamiast Astro i Edge Functions: mniej aplikacji, ale API trzeba by przenosić przy przejściu do Supabase.

## Konsekwencje

- Pokaz odbywa się na iMacu. Osoba z innego komputera nie połączy się z Redactą, a kody odczytuje się z lokalnej skrzynki.
- Nie ma stagingu, podglądów PR ani Lighthouse na stagingu. Dowodem są testy E2E w CI i próby na iMacu.
- Przejście do chmury zmienia adresy, pocztę i wdrożenie. Wymaga nowego ADR i zlecenia.

Minimalne dowody w zadaniach:

- test dymny `/api/health` przez adres HTTPS;
- `shctl db reset`, import i porównanie: listy i umowy testowe wracają bez zmian;
- test, że eksport nie zawiera danych osobowych i nie zapisuje w repo.
