# Backlog drobnych uwag

Plik wspólny, aktualizuje orkiestrator. Zgłoszenia ⚪ z review i „Drobne uwagi” z raportów.

| Data | Źródło | Uwaga | Stan |
|---|---|---|---|
| 2026-12-26 | T-5 | Serwis nie ma jeszcze skryptów, więc zgłaszanie błędów podłączono tylko w panelu Worda i panelu ISKT. | otwarta |
| 2026-12-26 | T-5 | Nazwa przycisku „Sprawdź zgodność” pochodzi z planu, a W-08/K5 zabrania stwierdzeń o zgodności z prawem. Warto to rozstrzygnąć przed T6. | otwarta |
| 2026-12-26 | T-5 | Tryb sieci podaje zbudowaną wersję, a ekran „Próba” z T2 ma być tylko w trybie deweloperskim. T2 musi włączyć go osobną zmienną przy budowaniu. | otwarta |
| 2026-12-26 | review PR #19 | Wyjątek /^[\w-]+\.md$/ przepuszcza każdy plik .md w katalogu głównym, np. umowa.md, a „Ryzyka” w raporcie wymieniają tylko .md w docs/. Wpisz znane pliki z nazwy (AGENTS, CHANGELOG, CLAUDE, README). Waga drobna, bo poprzednie review dopuściło wyjątek dla dokumentów *.md. (`scripts/dev/dane-w-repo.ts:25`) | otwarta |
| 2026-12-26 | review PR #19 | Brak spacji po znaku równości w `const pem =(rodzaj: string)`; to przypadkowa zmiana formatowania, przywróć poprzedni zapis. (`scripts/dev/dane-w-repo.test.ts:24`) | otwarta |
