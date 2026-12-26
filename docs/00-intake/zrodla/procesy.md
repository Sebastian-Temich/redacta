# Redacta: procesy w aplikacji

> Kopia z 26 grudnia 2026 bez fragmentów o cenach, sprzedaży i konkurencji, bo repozytorium jest publiczne. Diagramy są zapisane jako tekst.

22 gru 2026 · @ST

## Kto co robi

Klient w Redakcie pracuje na dokumentach i wysyła prośby. Organizacje, osoby, licencje, regulacje i wersje aplikacji zmienia wyłącznie ISKT w swoim panelu. Wyjątkiem jest osoba indywidualna, która sama włącza dla siebie tryb demo. Opis uzupełnia [plan budowy](plan-budowy.md) i [ścieżkę użytkownika](sciezka-uzytkownika.html). Liczby dni i podział ról to propozycje do akceptacji.

| Rola | Strona | Co może |
| --- | --- | --- |
| Użytkownik | Klient | Sprawdza dokumenty, podejmuje decyzje, tworzy raporty i bezpieczne kopie |
| IOD | Klient | W pierwszej wersji to samo co użytkownik; rola jest zapisana na potrzeby późniejszego panelu klienta |
| Osoba kontaktowa | Klient | Jako jedyna zleca zmiany osób i licencji; wskazana w umowie |
| Informatyk | Klient | Dodaje wtyczkę w Microsoft 365 i wskazuje, kto ją widzi |
| Osoba indywidualna | Klient | Sama instaluje wtyczkę i włącza tryb demo; poza tym to samo co użytkownik |
| Administrator Redacty | ISKT | Zakłada organizacje, osoby i licencje; nie widzi treści dokumentów |
| Ekspert merytoryczny | ISKT | Dodaje regulacje, przygotowuje listy i reguły, uruchamia testy |
| Zatwierdzający listy, dalej „radca” | ISKT | Zatwierdza i publikuje wersje list. Tę rolę pełni ST (decyzja z 26 grudnia 2026) |
| Programista | ISKT | Wydaje nowe wersje aplikacji, reaguje na awarie. Tę rolę pełni ST ze swoim software house’em |

**Zasady wspólne dla wszystkich procesów**

- Każda zmiana w panelu ISKT zapisuje w dzienniku, kto, kiedy i co zmienił.
- Osoba, która przygotowała listę, nie zatwierdza jej sama.
- O dostępie decyduje serwer przed każdą oceną, a nie to, co pokazuje panel w Wordzie.
- Zmianę osób lub licencji organizacji ISKT przyjmuje tylko od osoby kontaktowej, z adresu zapisanego w umowie. Osoba indywidualna zmienia tylko własny dostęp, po zalogowaniu.

## Spis procesów

Redacta ma 34 procesy w pięciu grupach. Litera oznacza grupę: O to organizacje, U użytkownicy, R regulacje i reguły, T technika, W praca i wsparcie.

| Proces | Zaczyna się, gdy | Wykonuje |
| --- | --- | --- |
| O1. Dodanie organizacji | Umowa jest podpisana | Administrator Redacty |
| O2. Uruchomienie u klienta | Organizacja jest założona | Informatyk klienta |
| O3. Zmiana danych i jednostek | Zmienia się nazwa, kontakt lub liczba jednostek | Administrator Redacty |
| O4. Zmiana licencji | Klient chce więcej stanowisk, list lub sprawdzeń | Administrator Redacty |
| O5. Płatność i odnowienie | Zbliża się data ważności | System i administrator Redacty |
| O6. Zablokowanie i odblokowanie | Jest nadużycie lub zagrożenie | Administrator Redacty |
| O7. Zakończenie współpracy | Umowa się kończy | Administrator Redacty |
| O8. Tryb demo dla osoby indywidualnej | Ktoś chce używać Redacty bez organizacji | Osoba indywidualna i system |
| O9. Płatność osoby indywidualnej (później) | Ruszają płatności przez Easytools | System i osoba indywidualna |
| U1. Dodanie osoby lub listy osób | Prosi o to osoba kontaktowa | Administrator Redacty |
| U2. Rejestracja i pierwsze logowanie | Osoba dostaje zaproszenie albo klika „Załóż konto” | Użytkownik |
| U3. Prośba o dostęp | Konto zakłada osoba spoza listy | Użytkownik |
| U4. Zmiana danych osoby | Zmienia się nazwisko, e-mail, rola lub jednostka | Administrator Redacty |
| U5. Cofnięcie dostępu | Osoba odchodzi lub zmienia obowiązki | Administrator Redacty |
| U6. Usunięcie danych osoby | Dane nie są już potrzebne | Administrator Redacty |
| U7. Konta pracowników ISKT | Ktoś dołącza do zespołu lub z niego odchodzi | Administrator Redacty |
| R1. Dodanie regulacji | Nowy akt wchodzi do zakresu | Ekspert |
| R2. Śledzenie zmian prawa | Co tydzień | Ekspert |
| R3. Nowa lista kontrolna | Pojawia się nowy typ dokumentu | Ekspert i radca |
| R4. Zmiana punktu lub reguły | Zmienia się prawo albo wynik jest błędny | Ekspert i radca |
| R5. Pilna korekta listy | Opublikowana lista ma poważny błąd | Radca |
| R6. Przepis z późniejszą datą | Akt wchodzi w życie etapami | Ekspert i system |
| R7. Przegląd okresowy | Mija data przeglądu punktu | Radca |
| R8. Wycofanie listy lub regulacji | Akt traci moc | Radca |
| T1. Aktualizacja panelu i serwera | Gotowa jest nowa wersja | Programista |
| T2. Zmiana pliku instalacyjnego | Zmienia się nazwa, ikona, adres lub uprawnienia | Programista i informatyk klienta |
| T3. Zmiana modelu językowego | Dostawca wycofuje model albo jest lepszy | Programista i radca |
| T4. Cofnięcie wydania | Nowa wersja działa źle | Programista |
| T5. Publikacja w Microsoft Marketplace | Pierwsze wydanie albo zmiana pliku instalacyjnego | Programista i Microsoft |
| W1. Praca z dokumentem | Użytkownik otwiera dokument | Użytkownik |
| W2. Zgłoszenie problemu | Coś nie działa lub wynik jest błędny | Użytkownik i ISKT |
| W3. Awaria | Serwer lub model nie odpowiada | Programista |
| W4. Incydent bezpieczeństwa | Podejrzenie naruszenia danych | ISKT |
| W5. Kopie zapasowe i odtworzenie | Codziennie oraz po awarii | System i programista |

## Organizacje i licencje

Organizacja to płatnik, na przykład gmina lub firma. Ma jedną lub więcej jednostek, na przykład urząd i szkoły, a osoby należą do jednostek. Osoba indywidualna jest w bazie osobnym klientem z jednym stanowiskiem.

*Diagram: Po terminie płatności dostęp maleje stopniowo (Stany licencji i przejścia między nimi)*

Próbna · pełny dostęp · do ustalonego limitu\
Aktywna · pełny dostęp · do daty „ważna do”\
Zaległa płatność · pełny dostęp · i pasek z przypomnieniem\
Zablokowana · brak dostępu, · możliwa z każdego stanu\
Wygasła · ukrywanie danych · i kilka podstawowych punktów\
umowa\
mija data ważności\
wpłata\
odnowienie\
po 14 dniach\
decyzja ISKT

Stan „Próbna” służy do trybu demo osób indywidualnych (O8) i do pokazania Redacty organizacji przed umową. Nie jest pilotażem.

### O1. Dodanie organizacji

**Gdzie:** panel ISKT, zakładka „Organizacje”.

1. Administrator sprawdza, jaki plan Microsoft 365 i jaką wersję Worda ma klient oraz czy podpisał umowę i umowę powierzenia. Bez poczty Exchange Online wtyczkę instaluje się z Microsoft Marketplace.
2. Klika „Dodaj organizację” i wpisuje nazwę, NIP oraz typ: samorząd albo firma. Panel sprawdza poprawność NIP i to, czy taka organizacja już istnieje.
3. Dodaje jednostki i domeny ich służbowych adresów e-mail.
4. Ustawia licencję: listy, liczbę stanowisk, miesięczny limit sprawdzeń, daty „od” i „do”.
5. Wpisuje osobę kontaktową i informatyka.
6. Dodaje osoby według procesu U1 i klika „Zapisz licencję”.

**Efekt:** licencja ma stan „Aktywna”. Osoby z listy mogą założyć konto, a pracować zaczną, gdy wtyczka pojawi się w Wordzie.

**Wyjątki:** bez daty końca lub umowy powierzenia panel zapisuje organizację tylko jako szkic. Szkic nie daje dostępu.

### O2. Uruchomienie u klienta

1. ISKT wysyła informatykowi plik instalacyjny i jednostronicową instrukcję.
2. Informatyk zakłada w Microsoft 365 grupę „Redacta” i dodaje do niej osoby. Grupa nie może być zagnieżdżona w innej, bo [Microsoft tego nie obsługuje](https://learn.microsoft.com/microsoft-365/admin/manage/centralized-deployment-of-add-ins).
3. W centrum administracyjnym dodaje wtyczkę i wybiera grupę.
4. Czeka, aż wtyczka się pojawi. Nowe wdrożenie widać u wszystkich [do 24 godzin](https://learn.microsoft.com/en-us/microsoft-365/admin/manage/centralized-deployment-faq?view=o365-worldwide).
5. Potwierdza ISKT, że karta „Redacta” jest widoczna. Dopiero wtedy ISKT wysyła użytkownikom zaproszenia do założenia konta.
6. Jedna osoba zakłada konto, loguje się w Wordzie i sprawdza przykładową umowę.

**Efekt:** ISKT oznacza organizację jako uruchomioną i wystawia fakturę.

**Bez poczty Exchange Online:** kroki 1–4 zastępuje instalacja z Microsoft Marketplace, którą każdy użytkownik robi sam. Informatyk sprawdza tylko, czy organizacja nie zablokowała dodatków z Marketplace.

### O3. Zmiana danych i jednostek

1. Osoba kontaktowa pisze do ISKT.
2. Administrator zmienia nazwę, kontakt lub dodaje jednostkę. NIP zmienia się tylko po potwierdzeniu nową umową lub aneksem.
3. Przy łączeniu lub likwidacji jednostki przenosi osoby do innej, a starą zamyka. Historia sprawdzeń zostaje przy starej jednostce.

**Efekt:** zmiana działa od następnego otwarcia panelu. Zmiana osoby kontaktowej wymaga potwierdzenia przez kogoś, kto podpisał umowę.

### O4. Zmiana licencji

1. Osoba kontaktowa prosi o więcej stanowisk, sprawdzeń, jednostek lub list.
2. ISKT potwierdza cenę i datę, od której działa zmiana.
3. Administrator zmienia licencję. Panel pokazuje wartość przed zmianą i po niej.

**Efekt:** większy limit działa od razu. Zmniejszenie wchodzi od nowego okresu rozliczeniowego.

**Wyjątek:** gdy osób jest więcej niż nowych stanowisk, panel każe najpierw wskazać, komu cofnąć dostęp. Nigdy nie wybiera sam.

### O5. Płatność i odnowienie

1. System przypomina ISKT 60, 30 i 7 dni przed datą „ważna do”. Użytkownik widzi datę w „Moje konto”.
2. ISKT ustala odnowienie z osobą kontaktową i wystawia fakturę w programie księgowym.
3. Po wpłacie administrator przesuwa datę „ważna do”.
4. Gdy data minie bez wpłaty, system sam zmienia stan na „Zaległa płatność”, a po 14 dniach na „Wygasła”.

**Efekt:** po odnowieniu dostęp wraca bez ponownej instalacji. Rozpoczęte sprawdzenie zawsze można dokończyć.

### O6. Zablokowanie i odblokowanie

1. Administrator wybiera „Zablokowana” i wpisuje powód widoczny tylko dla ISKT.
2. Panel w Wordzie pokazuje komunikat o kontakcie, a serwer odrzuca oceny od następnego zapytania.
3. ISKT zawiadamia osobę kontaktową.
4. Po wyjaśnieniu administrator przywraca poprzedni stan.

**Kiedy nie używać:** przy zwykłym braku płatności. Do tego służą stany „Zaległa płatność” i „Wygasła”.

### O8. Tryb demo dla osoby indywidualnej

Pierwsza wersja jest także dla osób indywidualnych, na razie bez płatności, tylko do pracy zawodowej i z limitem 5 sprawdzeń; tak zdecydował ST 26 grudnia 2026. Ekrany pokazuje [ścieżka użytkownika](sciezka-uzytkownika.html#dla-siebie-1).

1. Osoba zakłada konto w serwisie według U2 i instaluje wtyczkę z Microsoft Marketplace.
2. Loguje się w Wordzie i widzi ekran „Wtyczka działa. Brakuje tylko licencji”.
3. Przycisk otwiera w serwisie ekran „Włącz tryb demo”. Osoba zaznacza „Będę używać Redacty do pracy zawodowej”, akceptuje regulamin i umowę powierzenia. Nie podaje karty, adresu ani NIP.
4. System tworzy klienta z jednym stanowiskiem i licencją „Próbna” na 5 sprawdzeń, bez daty końca.
5. Panel w Wordzie pokazuje „Tryb demo” oraz liczbę pozostałych sprawdzeń.

**Efekt:** po powrocie do Worda osoba od razu może sprawdzać dokumenty. ISKT niczego nie robi.

**Wyjątki:** po limicie licencja wygasa, zostają funkcje lokalne i nic nie jest pobierane. Na jedno konto przypada jedno demo; ISKT może je przedłużyć w panelu. Jeśli adres jest już na liście osób organizacji, osoba dostaje dostęp organizacji.

### O9. Płatność osoby indywidualnej (później)

Ten proces rusza dopiero z Easytools, które wybrał ST. Easytools wysyła [powiadomienia o zakupie, odnowieniu, nieudanej płatności i końcu subskrypcji](https://easy.tools/docs/list-of-webhook-events), a przez [połączenie z Fakturownią](https://fakturownia.pl/apps/easytools_partner) może wystawiać faktury.

1. Osoba kupuje dostęp w Easytools. Po powiadomieniu o zakupie system zmienia licencję na „Aktywna”, a po każdym odnowieniu przesuwa datę „ważna do”.
2. Gdy płatność się nie uda, licencja przechodzi w stan „Zaległa płatność”. Osoba ma 14 dni na zmianę karty w portalu Easytools, potem licencja wygasa.
3. Po rezygnacji w portalu dostęp działa do końca opłaconego miesiąca i kolejnej opłaty nie ma.
4. Dane osoby system usuwa według U6. Faktury zostają tak długo, jak wymagają tego przepisy podatkowe.

**Efekt:** osoba nie musi pisać do ISKT. Administrator widzi rezygnację i nieudane płatności w panelu.

## Użytkownicy

Każdy zakłada własne konto w serwisie Redacty. Samo konto nie daje jednak dostępu. Do pracy potrzebne są trzy rzeczy:

- potwierdzony adres e-mail,
- ten sam adres na liście osób w panelu ISKT albo własna licencja, na razie w trybie demo,
- wtyczka dodana w Wordzie przez informatyka albo zainstalowana z Microsoft Marketplace.

Konto Microsoft nie jest potrzebne do logowania. Nadal jest potrzebne informatykowi do dodania wtyczki. Czy wymaga go także instalacja z Marketplace, pokaże test A1.

### U1. Dodanie osoby lub listy osób

1. Osoba kontaktowa wysyła imię, nazwisko, służbowy e-mail, jednostkę i rolę.
2. Administrator klika „Dodaj osobę” albo wczytuje listę z pliku CSV.
3. Panel sprawdza adresy, powtórzenia i wolne stanowiska. Przy pliku pokazuje podgląd z błędnymi wierszami i nic nie zapisuje do zatwierdzenia.
4. Informatyk dodaje tę osobę do grupy „Redacta” w Microsoft 365.
5. System wysyła zaproszenie z przyciskiem „Załóż konto”. Link działa 7 dni i można go wysłać ponownie. Osoba, która ma już konto, dostaje dostęp od razu.

**Efekt:** osoba ma stan „Zaproszona” i zajmuje stanowisko.

**Wyjątek:** gdy brakuje stanowisk, panel proponuje cofnięcie dostępu innej osobie albo zmianę licencji według O4.

### U2. Rejestracja i pierwsze logowanie

1. Użytkownik otwiera stronę Redacty z zaproszenia albo przyciskiem „Załóż konto” w panelu. Podaje imię, nazwisko, służbowy e-mail i hasło o długości co najmniej 12 znaków, a potem akceptuje regulamin.
2. Potwierdza adres kodem z wiadomości. Serwer szuka tego adresu na liście osób i łączy konto z organizacją. Gdy go tam nie ma, osoba może poprosić o dostęp (U3) albo włączyć tryb demo (O8).
3. W Wordzie klika „Zaloguj się” i podaje e-mail oraz hasło. Na nowym komputerze wpisuje też kod z wiadomości. Panel pamięta logowanie przez 30 dni.

**Efekt:** stan zmienia się z „Zaproszona” na „Aktywna”, a panel otwiera wybór listy.

**Nie pamiętam hasła:** przycisk w panelu otwiera stronę Redacty. Użytkownik podaje e-mail, ustawia nowe hasło z linku i wraca do Worda. ISKT nie zna haseł i nie ustawia ich za nikogo.

**Serwis dla klienta:** pokazuje tylko stan konta, zmianę hasła i instrukcję otwarcia Worda. Osobami i licencją organizacji nadal zarządza ISKT. Osoba indywidualna widzi tam też stan i limit swojego demo.

### U3. Prośba o dostęp

1. Osoba spoza listy zakłada konto, widzi ekran „Konto czeka na dostęp” i klika „Poproś o dostęp”. Do czasu zgody albo włączenia demo nie może niczego sprawdzić, także gdy ma adres w domenie klienta.
2. Otwiera się gotowa wiadomość do ISKT z jej adresem i nazwą organizacji.
3. ISKT pyta osobę kontaktową, czy się zgadza. Prośba od samej zainteresowanej osoby nie wystarcza.
4. Po zgodzie rusza proces U1, po odmowie ISKT odpisuje.

### U4. Zmiana danych osoby

1. Administrator zmienia nazwisko, e-mail, rolę lub jednostkę.
2. Po zmianie adresu użytkownik potwierdza nowy linkiem z wiadomości. Hasło i historia zostają, bo osobę rozpoznaje identyfikator konta.
3. Gdy osoba omyłkowo założyła drugie konto, administrator klika „Połącz konta” i wskazuje to, które ma zostać.

**Efekt:** licznik sprawdzeń przechodzi do nowej jednostki od dnia zmiany, bez przeliczania historii.

### U5. Cofnięcie dostępu

1. Osoba kontaktowa zgłasza odejście pracownika.
2. Administrator klika „Cofnij” przy tej osobie. Stanowisko zwalnia się od razu.
3. Serwer odrzuca oceny od następnego zapytania.
4. Informatyk usuwa osobę z grupy „Redacta”. Karta może zniknąć z Worda [dopiero po 24 godzinach](https://learn.microsoft.com/en-us/microsoft-365/admin/manage/centralized-deployment-faq?view=o365-worldwide).

**Efekt:** dokumenty i zapisane raporty zostają u klienta. Przycisk „Przywróć” oddaje dostęp, jeśli jest wolne stanowisko.

**Ważne:** wyłączenie poczty lub konta Microsoft pracownika nie odcina go od Redacty. Klient musi zgłosić odejście. Dla bezpieczeństwa ISKT co kwartał wysyła osobie kontaktowej listę osób z dostępem do potwierdzenia.

**Uwaga:** klucz do „Przywróć dane” leży na komputerze pracownika. Jeśli komputer przejmuje ktoś inny, informatyk czyści profil użytkownika.

### U6. Usunięcie danych osoby

1. Proces rusza na polecenie klienta albo sam, 12 miesięcy po cofnięciu dostępu.
2. Panel pokazuje, co zniknie: konto z hasłem, imię, nazwisko i e-mail.
3. Po potwierdzeniu system zastępuje osobę losowym numerem. Statystyki sprawdzeń zostają, ale bez powiązania z nazwiskiem.

**Efekt:** usunięcia nie można cofnąć. Powrót tej osoby wymaga procesów U1 i U2. Konto bez przydzielonego dostępu system usuwa po 30 dniach. Kto odpowiada na żądanie samego pracownika, klient czy ISKT, zależy od tego, kto jest administratorem danych konta. To musi rozstrzygnąć radca.

### U7. Konta pracowników ISKT

1. Nowa osoba dostaje konto imienne z jedną rolą i drugim składnikiem logowania.
2. Role nadaje administrator Redacty. Drugi administrator dostaje o tym powiadomienie.
3. W dniu odejścia konto jest wyłączane, a hasła do usług zewnętrznych wymieniane.
4. Co kwartał administrator przegląda listę kont i ról.

**Efekt:** zawsze działają co najmniej dwa konta administratora, żeby choroba lub utrata telefonu nie odcięła ISKT od panelu.

## Regulacje, listy i reguły

Baza wiedzy ma trzy warstwy. Regulacja to akt prawny z numerowanymi przepisami. Lista kontrolna to zestaw pytań do jednego typu dokumentu. Reguła mówi, czego Word ma szukać i kiedy punkt jest spełniony. Każdy punkt listy wskazuje konkretną wersję przepisu, więc po zmianie prawa od razu widać, które punkty trzeba sprawdzić.

*Diagram: Żadna zmiana nie trafia do klienta bez testów i zgody radcy (Droga zmiany od powodu do Worda klienta)*

Powód zmiany · nowe prawo, błędny wynik · albo przegląd okresowy\
Szkic wersji · przygotowuje ekspert, · klienci go nie widzą\
Testy · porównanie starej i nowej · wersji na dokumentach\
Zgoda radcy · inna osoba niż autor · szkicu\
Publikacja · od razu albo z datą, · wersji nie da się zmienić\
Word klienta · nowa wersja przy otwarciu · panelu i krótka informacja\
do poprawki\
uwagi radcy\
testy przeszły

### R1. Dodanie regulacji

1. Ekspert klika „Dodaj regulację” i wpisuje nazwę, numer publikacji oraz adres źródła w EUR-Lex lub ELI.
2. Wczytuje tekst i dzieli go na artykuły, ustępy i punkty.
3. Przy każdym przepisie ustawia datę „obowiązuje od”, a gdy jest znana, także „obowiązuje do”.
4. Druga osoba porównuje tekst ze źródłem i potwierdza zgodność.

**Efekt:** na przepisy można się powoływać w punktach list. Samo dodanie regulacji niczego nie zmienia u klientów.

### R2. Śledzenie zmian prawa

1. Raz w tygodniu ekspert sprawdza regulacje z bazy w EUR-Lex i ELI oraz nowe wytyczne UODO i EROD.
2. Zapisuje wynik: „bez zmian” albo „zmiana”. Brak wpisu przez 10 dni wywołuje przypomnienie.
3. Przy zmianie dodaje nową wersję przepisu. Stara zostaje w bazie z datą końcową.
4. Panel pokazuje punkty list powiązane ze zmienionym przepisem.
5. Ekspert oznacza każdy z nich: „bez wpływu” z uzasadnieniem albo „do zmiany”, co uruchamia R4.

**Później:** pierwszą część da się zautomatyzować. Interfejs ELI udostępnia [listę aktów zmienionych od podanej daty](https://api.sejm.gov.pl/eli_pl.html). Ocena wpływu zostaje po stronie człowieka.

### R3. Nowa lista kontrolna

1. Ekspert klika „Nowa lista”, wpisuje nazwę, typ dokumentu i słowa, po których Redacta rozpozna taki dokument.
2. Dodaje punkty: pytanie, podstawę prawną, wagę, wskazówki dla Worda, warunek spełnienia i proponowany zapis.
3. Przygotowuje dokumenty testowe z oczekiwanym wynikiem: poprawne, z brakami i nietypowe. Nie używa prawdziwych dokumentów klientów.
4. Dalej lista przechodzi testy i zatwierdzenie tak samo jak w R4.
5. Administrator włącza ją wybranym organizacjom w ich licencji według O4.

### R4. Zmiana punktu lub reguły

1. Ekspert otwiera listę i tworzy szkic, na przykład 2.4. Klienci nadal pracują na wersji 2.3.
2. Zmienia punkt i wpisuje powód zmiany.
3. Klika „Uruchom testy”. Panel porównuje wyniki obu wersji i pokazuje każdą różnicę.
4. Gdy testy przejdą, szkic trafia do radcy. Radca czyta porównanie, a potem zatwierdza albo odsyła z uwagą.
5. Radca klika „Zatwierdź i opublikuj”, od razu albo z datą.
6. Panel w Wordzie pobiera nową wersję przy następnym otwarciu i pokazuje krótką informację, na przykład „W liście Umowa powierzenia zmieniły się 2 punkty”.

**Efekt:** opublikowanej wersji nie da się zmienić, można tylko wydać następną. Rozpoczęte sprawdzenie kończy się na starej wersji. Wcześniejsze raporty zachowują numer wersji, na której powstały.

**Rola AI:** może zaproponować treść punktu, ale nie publikuje niczego bez zatwierdzenia radcy.

### R5. Pilna korekta listy

1. Radca wybiera wersję z błędem i klika „Wycofaj”. Klienci wracają do poprzedniej wersji.
2. Jeżeli poprzednia też jest nieaktualna, radca wyłącza sam błędny punkt. Panel pokazuje wtedy „Punkt chwilowo wyłączony”.
3. ISKT sprawdza, które organizacje użyły błędnej wersji i kiedy.
4. Przy błędzie w punkcie krytycznym ISKT pisze do osób kontaktowych, co sprawdzić ponownie.
5. Poprawka przechodzi zwykłą ścieżkę R4.

### R6. Przepis z późniejszą datą

1. Ekspert dodaje przepis z przyszłą datą i tworzy punkt z tą samą datą rozpoczęcia.
2. Do tego dnia punkt ma oznaczenie „od dnia…” i nie obniża wyniku.
3. W dniu wejścia w życie system włącza go do oceny. Radca zatwierdza to wcześniej, razem z całą wersją.
4. Jeżeli ustawodawca przesunie termin, ekspert zmienia datę według R4.

**Przykład:** część obowiązków z AI Act dotyczących systemów wysokiego ryzyka ma terminy rozłożone na lata 2027 i 2028. Dokładne daty potwierdza radca.

### R7. Przegląd okresowy

1. Każdy punkt ma datę przeglądu, najpóźniej 12 miesięcy po zatwierdzeniu.
2. System przypomina 30 dni wcześniej.
3. Radca klika „Potwierdzam bez zmian” z nową datą albo zleca R4.

**Wyjątek:** punkt po terminie działa dalej, ale ISKT widzi go na czerwono. Decyzję o wyłączeniu podejmuje radca.

### R8. Wycofanie listy lub regulacji

1. Ekspert ustawia przepisowi datę „obowiązuje do” i sprawdza, które punkty z niego korzystają.
2. Radca wycofuje te punkty albo całą listę z datą i podaje następcę, jeśli istnieje.
3. Osoby kontaktowe dostają informację 30 dni wcześniej.

**Efekt:** listy nie można już wybrać. Raporty z nią zostają czytelne, bo niczego się nie kasuje.

## Aktualizacje aplikacji i modelu

Panel Redacty w Wordzie jest stroną internetową, więc większość zmian klient dostaje bez instalowania. Udziału jego informatyka wymaga tylko zmiana pliku instalacyjnego. W instalacjach z Marketplace taką zmianę najpierw weryfikuje Microsoft (T5).

| Co się zmienia | Kto działa u klienta | Kiedy widać |
| --- | --- | --- |
| Lista kontrolna lub reguła | Nikt | Przy następnym otwarciu panelu |
| Wygląd i funkcje panelu, serwer | Nikt | Przy następnym otwarciu panelu |
| Nazwa, ikona lub adres w pliku instalacyjnym | Informatyk wgrywa nowy plik | [Do 72 godzin](https://learn.microsoft.com/en-us/microsoft-365/admin/manage/centralized-deployment-faq?view=o365-worldwide) |
| Uprawnienia, obsługiwane programy lub zdarzenia | Informatyk wgrywa plik i ponawia zgodę | Po zgodzie; do tego czasu [wtyczka jest zablokowana](https://learn.microsoft.com/en-us/office/dev/add-ins/publish/maintain-breaking-changes) |

### T1. Aktualizacja panelu i serwera

1. Programista kończy zmianę i uruchamia testy w środowisku roboczym.
2. Wersja trafia do środowiska testowego. Ktoś z ISKT przechodzi główną ścieżkę w Wordzie dla Windows i na Macu.
3. Zmianę bazy danych poprzedza kopia zapasowa. Nowa baza musi działać także ze starą wersją panelu, bo część osób ma ją jeszcze otwartą.
4. Wersję dostaje najpierw ISKT, a po jednym dniu roboczym wszyscy klienci.
5. Przez godzinę po wydaniu programista obserwuje liczbę błędów.
6. Przy zmianie widocznej dla użytkownika panel raz pokazuje „Co nowego” w najwyżej trzech zdaniach.

**Zasada:** aktualizacja nie przerywa rozpoczętej pracy. Otwarty panel dokańcza sprawdzenie na starej wersji.

### T2. Zmiana pliku instalacyjnego

1. ISKT zbiera takie zmiany i wydaje je rzadko, najlepiej raz w roku.
2. Programista podnosi numer wersji pliku i sprawdza go na testowym koncie Microsoft 365.
3. ISKT pisze do informatyków 14 dni wcześniej: co się zmienia, dlaczego i co mają kliknąć.
4. Informatyk wgrywa plik i w razie potrzeby ponawia zgodę.
5. Administrator Redacty oznacza organizacje, które to zrobiły, i przypomina pozostałym.

**Zasada:** serwer obsługuje starą wersję pliku jeszcze przez 90 dni. Potrzebne uprawnienia ustalamy przed pierwszym klientem, żeby nie prosić o zgodę ponownie.

### T3. Zmiana modelu językowego

1. Proces rusza, gdy dostawca zapowie wycofanie modelu albo pojawi się lepszy. Amazon Bedrock daje zwykle [6 miesięcy, a dla części modeli 45 dni](https://docs.aws.amazon.com/bedrock/latest/userguide/model-lifecycle.html). Po tej dacie zapytania kończą się błędem i nic nie przełącza się samo.
2. Programista uruchamia nowy model na wszystkich dokumentach testowych i porównuje trafność, czas oraz koszt.
3. Radca ocenia różnice. Model nie może pogorszyć wyniku w żadnym punkcie krytycznym.
4. ISKT sprawdza region przetwarzania, umowę z dostawcą i listę podwykonawców. Nowego podwykonawcę zgłasza klientom zgodnie z umową powierzenia.
5. Zmiana wchodzi jak T1, a stary model zostaje w gotowości, dopóki jest dostępny.

**Ta sama ścieżka** obowiązuje przy zmianie instrukcji dla modelu. Raport zapisuje wersję modelu i instrukcji.

### T4. Cofnięcie wydania

1. Programista lub administrator cofa wydanie, gdy użytkownicy nie mogą się zalogować, sprawdzić dokumentu albo gdy wyniki są błędne.
2. Jednym poleceniem przywraca poprzednią wersję panelu i serwera. Bazy nie cofa, bo zgodność zapewnia krok 3 w T1.
3. Sprawdza główną ścieżkę i informuje klientów, jeśli awarię było widać.
4. W ciągu 5 dni zespół zapisuje przyczynę i dodaje test, który by ją wykrył.

**Granica:** pliku instalacyjnego nie da się cofnąć ze strony ISKT. Informatyk musi wgrać kolejny, więc błąd w T2 kosztuje najwięcej.

### T5. Publikacja w Microsoft Marketplace

1. Programista sprawdza wtyczkę na Windows, na Macu i w przeglądarce. Microsoft wymaga, aby dodatek [działał na platformach obsługujących użyte funkcje Worda](https://learn.microsoft.com/en-us/legal/marketplace/certification-policies).
2. Przygotowuje opis, ikonę, politykę prywatności, adres wsparcia oraz konto testowe z ważną licencją.
3. Wysyła zgłoszenie z konta wydawcy ISKT. Zanim ruszą płatności przez Easytools, zaznacza, że usługa wymaga płatnego dostępu.
4. Microsoft [weryfikuje zgłoszenie, zwykle 3–5 dni roboczych](https://learn.microsoft.com/en-us/partner-center/marketplace-offers/submit-to-appsource-via-partner-center). Uwagi poprawia programista i wysyła zgłoszenie ponownie.
5. Po publikacji ISKT instaluje wtyczkę z Marketplace na koncie indywidualnym i przechodzi główną ścieżkę.

**Zasada:** każda zmiana pliku instalacyjnego według T2 wymaga nowego zgłoszenia. Zmiany samego panelu wchodzą jak w T1. Konto testowe musi działać stale, bo Microsoft może sprawdzić wtyczkę o dowolnej porze.

## Praca użytkownika, wsparcie i awarie

### W1. Praca z dokumentem

Wszystkie kliknięcia i ekrany są w [ścieżce użytkownika](sciezka-uzytkownika.html). W skrócie:

1. Użytkownik otwiera panel, a Redacta proponuje listę pasującą do dokumentu.
2. Pierwszy wynik powstaje na komputerze, bez wysyłania treści.
3. Użytkownik sprawdza ukryte dane, zaznacza brakujące nazwiska i zgadza się na wysłanie.
4. Serwer sprawdza dostęp i limit, ocenia tekst i odsyła wynik. Treści nie zapisuje.
5. Przy każdym punkcie użytkownik wybiera „Wstaw zapis”, „Dodaj komentarz” albo „Pomiń”. Pominięcie punktu krytycznego wymaga powodu.
6. Pobiera raport PDF.

**Bezpieczna kopia:** użytkownik może utworzyć kopię dokumentu z ukrytymi danymi i wysłać ją dalej. Gdy wróci, klika „Przywróć dane”. Działa to tylko na tym samym komputerze i dopóki istnieje klucz, proponowane 30 dni.

**Limit:** sprawdzenie liczy się dopiero po otrzymaniu wyniku. Błąd serwera nie zmniejsza limitu.

### W2. Zgłoszenie problemu

1. Użytkownik klika „Zgłoś błąd” przy punkcie albo „Pomoc” w menu.
2. Panel pokazuje, co wyśle: numer punktu, wersje i opis. Fragment dokumentu dołącza tylko wtedy, gdy użytkownik sam go zaznaczy i się zgodzi.
3. ISKT odpowiada w ciągu jednego dnia roboczego.
4. Problem techniczny trafia do programisty, a błędny wynik do eksperta.
5. Potwierdzony błędny wynik staje się nowym dokumentem testowym z wymyślonymi danymi i uruchamia R4.
6. Zgłaszający dostaje odpowiedź, co zmieniono.

### W3. Awaria

1. Monitoring sprawdza co minutę logowanie, serwer i model. Alarm dostają dwie osoby.
2. Gdy nie działa tylko model, panel nadal pokazuje wynik lokalny i ukrywa dane, a przy ocenie pisze „Ocena chwilowo niedostępna”.
3. Gdy nie działa cały serwer, osoby zalogowane w ostatnich 24 godzinach zachowują funkcje lokalne.
4. Programista cofa wydanie według T4 albo zgłasza sprawę dostawcy.
5. Przy przerwie dłuższej niż godzina ISKT pisze do osób kontaktowych. Po naprawie wysyła krótkie wyjaśnienie.

## Dane, bezpieczeństwo i zakończenie współpracy

Terminy w tej części powinien potwierdzić radca, bo trafią do umowy powierzenia.

### W4. Incydent bezpieczeństwa

1. Każdy, kto podejrzewa naruszenie, zgłasza je od razu wyznaczonej osobie w ISKT.
2. ISKT zatrzymuje szkodę: blokuje konto lub organizację według O6, wymienia hasła i zabezpiecza dziennik.
3. Ustala, czyje dane, jakie i od kiedy były zagrożone.
4. Zawiadamia klienta bez zbędnej zwłoki, jak wymaga art. 33 ust. 2 RODO. Proponowany termin w umowie to 24 godziny od stwierdzenia naruszenia, żeby klient zdążył ze zgłoszeniem do UODO w swoich 72 godzinach.
5. Pomaga klientowi w zgłoszeniu. O zgłoszeniu decyduje klient jako administrator danych.
6. Jeśli naruszenie dotyczy danych, których administratorem jest ISKT, na przykład kontaktów handlowych, ISKT samo ocenia obowiązek zgłoszenia.
7. Po sprawie zapisuje przyczynę i poprawki w rejestrze naruszeń.

### W5. Kopie zapasowe i odtworzenie

1. System codziennie robi zaszyfrowaną kopię bazy i trzyma ją 30 dni w Unii Europejskiej.
2. Kopia nie zawiera treści dokumentów, bo serwer ich nie przechowuje.
3. Co kwartał programista odtwarza kopię w środowisku testowym i zapisuje, ile to trwało.
4. Po prawdziwym odtworzeniu ponownie usuwa osoby i organizacje, które usunięto po dacie kopii. Lista usunięć leży poza bazą i zawiera tylko numery.

### O7. Zakończenie współpracy

1. Osoba kontaktowa wypowiada umowę albo licencja wygasa i klient rezygnuje.
2. Administrator ustawia datę zakończenia. Do tego dnia wszystko działa normalnie.
3. ISKT przypomina użytkownikom, żeby przywrócili dane w bezpiecznych kopiach i pobrali raporty.
4. W dniu zakończenia dostęp gaśnie, a informatyk usuwa wtyczkę z Microsoft 365.
5. Na życzenie ISKT przekazuje w pliku listę osób i zestawienie sprawdzeń.
6. Po 30 dniach administrator klika „Usuń dane organizacji” i przepisuje jej nazwę. Drugi administrator potwierdza.
7. ISKT wysyła potwierdzenie usunięcia. Z kopii zapasowych dane znikają po kolejnych 30 dniach.

**Zostaje:** umowa, faktury i korespondencja o nich, tak długo, jak wymagają tego przepisy podatkowe.

**Powrót:** w ciągu 30 dni wystarczy przywrócić licencję. Później potrzebne są O1 i O2.

### Jak długo przechowujemy dane

| Dane | Gdzie | Propozycja |
| --- | --- | --- |
| Treść dokumentu | Pamięć serwera | Tylko na czas oceny |
| Klucz do „Przywróć dane” | Komputer użytkownika | 30 dni albo do ręcznego usunięcia |
| Informacja o sprawdzeniu, bez treści | Baza | Do końca umowy i 30 dni |
| Dane osoby po cofnięciu dostępu | Baza | 12 miesięcy albo wcześniej na polecenie klienta |
| Dziennik zmian w panelu ISKT | Baza | 12 miesięcy |
| Kopie zapasowe | Osobny magazyn w UE | 30 dni |
| Konto bez przydzielonego dostępu | Baza | 30 dni od rejestracji |

## Co ISKT robi regularnie

| Jak często | Obowiązek | Kto |
| --- | --- | --- |
| Codziennie | Odpowiedzi na zgłoszenia i prośby o dostęp | Administrator Redacty |
| Co tydzień | Przegląd zmian prawa (R2) | Ekspert |
| Co tydzień | Lista licencji kończących się w ciągu 60 dni (O5) | Administrator Redacty |
| Co miesiąc | Punkty z bliską datą przeglądu (R7) | Radca |
| Co miesiąc | Koszt modelu, zużycie limitów i zapowiedzi wycofania modeli (T3) | Programista |
| Co kwartał | Próbne odtworzenie kopii (W5) | Programista |
| Co kwartał | Przegląd kont ISKT (U7) | Administrator Redacty |
| Co rok | Przegląd umów powierzenia, podwykonawców i terminów przechowywania | Radca |
| Co kwartał | Lista osób z dostępem do potwierdzenia przez klienta (U5) | Administrator Redacty |

## Co musi działać przed pierwszym klientem

- **W aplikacji:** O1, O4–O6, U1–U5, R1, R3–R6, T1, T4, W1 i W5. Przed udostępnieniem osobom indywidualnym także O8.
- **Jako instrukcja i ręczna praca ISKT:** O2, O3, O7, U6, U7, R2, R7, R8, T2, T3, T5 i W2–W4. Automatyczne przypomnienia i usuwanie danych opisane w procesach na początku zastępuje kalendarz ISKT.
- **Później:** panel klienta z samodzielnym dodawaniem osób, płatności przez Easytools (O9) i automatyczne śledzenie zmian prawa.

## Decyzje do podjęcia

1. **Kto** przygotowuje listy i kto zastępuje ST? Listy zatwierdza ST, a przygotować musi je ktoś inny. Bez zastępcy nieobecność ST wstrzymuje R3–R8, także pilną korektę R5.
2. **Czy zmiany osób zgłasza wyłącznie osoba kontaktowa?** Rekomenduję tak, bo inaczej ISKT nie wie, czyjej prośbie zaufać.
3. **Czy po terminie płatności jest 14 dni pełnego dostępu?** Rekomenduję tak, bo spóźniony przelew nie powinien nagle zatrzymać pracy urzędu lub firmy.
4. **Czy przyjmujemy terminy przechowywania z tabeli?** Rekomenduję przyjąć je jako punkt wyjścia i dać radcy do potwierdzenia.
5. **Kto jest administratorem danych konta: ISKT czy klient?** Rejestracja z regulaminem oznacza bezpośrednią relację użytkownika z ISKT. Rekomenduję zadać to pytanie radcy przed napisaniem regulaminu i umowy powierzenia.
