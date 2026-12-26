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

- [ ] Word do prób ręcznych (W-01, W-15), JAK: przygotuj Microsoft 365 na Windows i na Macu, Worda w
  przeglądarce, konto Microsoft 365 Personal lub Family oraz Office 2024, i wskaż osobę, która wykona
  próby; GDZIE: potwierdzenie w rozmowie, bez haseł; sprawdzimy: osoba podaje wersję z „Plik → Konto”
  dla każdego środowiska
- [ ] Supabase, projekt testowy (W-02–W-14), JAK: New project, region Central EU (Frankfurt), nazwa
  `redacta-staging`; GDZIE: adres bazy do GitHub Secrets jako `STAGING_DB_URL`; sprawdzimy: workflow
  „Staging” łączy się z bazą
- [ ] Vercel (W-01–W-03, W-05, W-06), JAK: konto firmowe z planem płatnym, import repo `redacta`,
  potem Settings → Deployment Protection → Protection Bypass for Automation → Add; GDZIE: wartość do
  `.env.local` jako `VERCEL_AUTOMATION_BYPASS_SECRET`; sprawdzimy: podgląd PR odpowiada kodem 200

## Domeny i DNS

- [ ] Domena serwisu i nadawcy poczty (W-02, W-05), JAK: wskaż domenę, dodaj w DNS rekordy podane przez
  Vercel oraz SPF i DKIM podane przez usługę pocztową; GDZIE: panel DNS; sprawdzimy: domena odpowiada, a
  usługa pocztowa pokazuje ją jako zweryfikowaną

## Klucze testowe i zmienne

- [ ] Amazon Bedrock (W-01, W-10), JAK: konto AWS, dostęp do Claude Haiku 5.5 z profilem dla UE, osobny
  klucz API tylko do testów; GDZIE: `.env.local` jako `AWS_BEARER_TOKEN_BEDROCK` i `AWS_REGION`, dla
  środowiska testowego także sekrety funkcji w panelu Supabase; sprawdzimy: jedno zapytanie próbne
- [ ] Drugi dostawca modelu do porównania (W-01), JAK: wybierz dostawcę z przetwarzaniem w UE i utwórz
  klucz testowy; GDZIE: `.env.local` jako `MODEL_B_API_KEY`; sprawdzimy: jedno zapytanie próbne
- [ ] Usługa pocztowa do kodów i zaproszeń (W-02, W-03, W-05), JAK: załóż konto i wpisz dane SMTP w
  Supabase → Authentication → Emails; GDZIE: tylko panel Supabase; sprawdzimy: kod dochodzi na skrzynkę
  testową

## Limity i płatności usług

- [ ] Limit wydatków na model AI (W-01, W-10), JAK: AWS → Billing → Budgets, miesięczny budżet z alarmem
  e-mail, to samo u drugiego dostawcy; GDZIE: panele usług; sprawdzimy: potwierdzasz ustawiony budżet

## Materiały

- [ ] Lista „Umowa powierzenia” (W-06, W-08, W-10), JAK: 12 punktów z podstawą prawną, wagą, wskazówkami,
  warunkiem spełnienia i wzorem zapisu, zatwierdzonych przez właściciela; GDZIE: poza repo, bo jest
  publiczne, docelowo baza przez panel ISKT; sprawdzimy: potwierdzasz gotową treść
- [ ] Co najmniej 20 fikcyjnych umów z oczekiwanym wynikiem punktów (W-08, W-10), JAK: poprawne, z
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
