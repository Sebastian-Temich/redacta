# Lista startowa

Wszystko zewnętrzne, czego realizacja potrzebuje od właściciela: konta, dostępy, domeny, klucze
testowe, limity i płatności usług, materiały. Spisuje ją `sh-intake` na początku zlecenia jedną listą,
a orkiestrator zaznacza pozycję po potwierdzeniu właściciela (na `main`).

`shctl task ready` i `shctl task dispatch` nie startują realizacji, dopóki jest tu choć jedno pole
`- [ ]`. Pole bez zastosowania: `- [-] treść (nie dotyczy: powód)`.

Wartości sekretów nigdy nie trafiają do tego pliku: właściciel wpisuje je do `.env.local` w repo głównym
albo do panelu usługi, a tu tylko potwierdza, że są.

Format pozycji: `- [ ] CO, PO CO (W-NN), JAK: kroki dla właściciela; GDZIE wpisać; JAK sprawdzimy`.

## Konta i dostępy

- [-] Drugi Mac z Wordem co najmniej 16.76, w tej samej sieci co iMac (nie dotyczy startu: właściciel sprawdzi później, termin przed próbą w Wordzie po T2) (W-01, W-15), JAK: Word → O programie Word;
  na iMacu jest wersja 16.66.1 (26 grudnia 2026); GDZIE: potwierdzenie w rozmowie, bez haseł; sprawdzimy: podajesz
  numer wersji Worda i systemu macOS
- [-] Supabase, projekt testowy w chmurze (nie dotyczy: baza działa lokalnie przez `shctl db`)
- [-] Vercel (nie dotyczy: serwis i panele działają lokalnie na iMacu)

## Domeny i DNS

- [-] Domena serwisu i nadawcy poczty (nie dotyczy: adres lokalny)

## Klucze testowe i zmienne

- [-] Usługa pocztowa (nie dotyczy: kody i zaproszenia trafiają do lokalnej skrzynki testowej)

## Limity i płatności usług

Brak pozycji: ocena AI i jej koszty wchodzą w późniejszym zleceniu.

## Materiały

- [-] Lista „Umowa powierzenia” (nie dotyczy startu: decyzja właściciela, termin przed QA kamienia 3) (W-06, W-08), JAK: 12 punktów z podstawą prawną, wagą, wskazówkami,
  warunkiem spełnienia i wzorem zapisu, zatwierdzonych przez właściciela; GDZIE: poza repo, bo jest
  publiczne, docelowo baza przez panel ISKT; sprawdzimy: potwierdzasz gotową treść
- [-] Co najmniej 20 fikcyjnych umów z oczekiwanym wynikiem punktów (jest albo brak) (nie dotyczy startu: decyzja właściciela, termin przed QA kamienia 3) (W-06, W-08), JAK: poprawne, z
  brakami, graniczne i mylące, bez prawdziwych danych; GDZIE: poza repo; sprawdzimy: potwierdzasz komplet

<!-- Przykład (iskt-www, E-005–E-007):
- [ ] Vercel: Protection Bypass for Automation dla podglądów PR (W-12), JAK: Project → Settings →
  Deployment Protection → Protection Bypass for Automation → Add; wartość do `.env.local` jako
  VERCEL_AUTOMATION_BYPASS_SECRET; sprawdzimy: curl -sI na podgląd PR zwraca 200, nie 302
- [ ] Resend: domena nadawcy zweryfikowana albo CONTACT_TO = adres właściciela konta (W-04), JAK:
  Resend → Domains → Add domain, rekordy SPF i DKIM w DNS; sprawdzimy: wysyłka testowa na CONTACT_TO
- [ ] GitHub Actions: płatności konta aktywne i limit wydatków > 0 (CI, wszystkie W), JAK: Settings →
  Billing and plans → Payment information i Spending limits; sprawdzimy: job e2e startuje na PR
-->
