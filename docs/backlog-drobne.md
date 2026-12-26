# Backlog drobnych uwag

Plik wspólny, aktualizuje orkiestrator. Zgłoszenia ⚪ z review i „Drobne uwagi” z raportów.

| Data | Źródło | Uwaga | Stan |
|---|---|---|---|
| 2026-12-26 | T-5 | Serwis nie ma jeszcze skryptów, więc zgłaszanie błędów podłączono tylko w panelu Worda i panelu ISKT. | otwarta |
| 2026-12-26 | T-5 | Nazwa przycisku „Sprawdź zgodność” pochodzi z planu, a W-08/K5 zabrania stwierdzeń o zgodności z prawem. Warto to rozstrzygnąć przed T6. | otwarta |
| 2026-12-26 | T-5 | Tryb sieci podaje zbudowaną wersję, a ekran „Próba” z T2 ma być tylko w trybie deweloperskim. T2 musi włączyć go osobną zmienną przy budowaniu. | otwarta |
| 2026-12-26 | review PR #19 | Wyjątek /^[\w-]+\.md$/ przepuszcza każdy plik .md w katalogu głównym, np. umowa.md, a „Ryzyka” w raporcie wymieniają tylko .md w docs/. Wpisz znane pliki z nazwy (AGENTS, CHANGELOG, CLAUDE, README). Waga drobna, bo poprzednie review dopuściło wyjątek dla dokumentów *.md. (`scripts/dev/dane-w-repo.ts:25`) | otwarta |
| 2026-12-26 | review PR #19 | Brak spacji po znaku równości w `const pem =(rodzaj: string)`; to przypadkowa zmiana formatowania, przywróć poprzedni zapis. (`scripts/dev/dane-w-repo.test.ts:24`) | otwarta |
| 2026-12-27 | T-6 | `README.md` i tabela stacku w `AGENTS.md` nie wymieniają poleceń `pnpm proba` i `pnpm proba:siec`. | otwarta |
| 2026-12-27 | T-6 | `pnpm podglad` podaje ostatni build. Po `pnpm proba` trzeba najpierw uruchomić `pnpm build`, jak mówi README. | otwarta |
| 2026-12-27 | T-6 | W sesji workera nie było `pnpm` w PATH; polecenia uruchamiano przez `npx pnpm@12.16.1`. | otwarta |
| 2026-12-27 | review PR #20 | Po zapisaniu błędu `sesja_utracona` ponowne kliknięcie „Uruchom” w tym samym otwarciu panelu zastępuje go w tabeli wpisem „niesprawdzone” i nie ponawia pytania, bo znacznik ma już bieżące uruchomienie. Tak samo dzieje się po omyłkowym „Nie”. Zachowaj zapisany błąd albo ponów pytanie, dopóki panel nie zostanie otwarty na nowo, lub dopisz w instrukcji, żeby po odpowiedzi nie uruchamiać próby drugi raz. (`apps/panel/src/ekrany/proba/proby.ts:213`) | otwarta |
| 2026-12-27 | QA M1 | Atrapa `e2e/atrapy/office.js` nie przesuwała znalezionych miejsc po zmianie tekstu. Poprawione w PR #22; zachowanie prawdziwego Worda pokaże próba nr 11. | zamknięta |
| 2026-12-27 | T-7 | Supabase Auth odrzuca hasła dłuższe niż 72 znaki, a W-02 dopuszcza 128. Do rozstrzygnięcia w T5. | otwarta |
| 2026-12-27 | T-7 | T4 i T6 potrzebują wysyłki zaproszeń i kodów urządzeń z API. To zadanie daje tokeny i kody, ale nie wysyłkę. | otwarta |
| 2026-12-27 | T-7 | Wpisy `iskt.*` w dzienniku mają identyfikator konta w `obiekt_id` i zostaje on po usunięciu konta ISKT, bez nazwiska i adresu. | otwarta |
| 2026-12-27 | T-7 | Adres cofniętej osoby zostaje zajęty, więc nie da się jej dodać w innej organizacji. | otwarta |
| 2026-12-27 | T-7 | `db lint` daje nieblokujące ostrzeżenia, bo nie wie, że `redacta.odmow` zawsze zgłasza błąd: `STABLE` przy `wymagaj_sesji` i `wymagaj_administratora` oraz brak `RETURN` w `organizacja_zapisz` i `osoba_dodaj`. Advisors wskazuje też tabelę `proby_logowania` bez polityk; to celowe, nikt jej nie czyta bezpośrednio. | otwarta |
