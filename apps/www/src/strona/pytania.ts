/** Pytania ze strony głównej. Te same trafiają do danych strukturalnych. */
export const PYTANIA: { pytanie: string; odpowiedz: string }[] = [
  {
    pytanie: 'Czy Redacta wysyła mój dokument do internetu?',
    odpowiedz:
      'Nie wysyła całego dokumentu. Wtyczka działa w Wordzie na Twoim komputerze i tam ukrywa dane. Przegląd dokumentu też robi na miejscu, bez AI. Jeśli dodatkowo poprosisz AI o ocenę zapisów, wyślemy fragmenty z etykietami zamiast ukrytych danych, po Twojej zgodzie. Mogą one nadal zawierać dane, których nie ukryto, dlatego najpierw zatwierdzasz listę.',
  },
  {
    pytanie: 'Czy Redacta ukrywa też dane firm?',
    odpowiedz:
      'Tak. NIP, REGON i numer konta wtyczka znajduje sama. Nazwę spółki, adres i inne informacje zaznaczasz w tekście, a Redacta ukrywa je w całym dokumencie.',
  },
  {
    pytanie: 'Czym różni się kopia do AI od kopii do publikacji?',
    odpowiedz:
      'W kopii do AI dane zastępują etykiety, na przykład OSOBA_1, i możesz je potem przywrócić. W kopii do publikacji dane są usunięte na stałe.',
  },
  {
    pytanie: 'Czy Redacta zastępuje prawnika?',
    odpowiedz:
      'Nie. Redacta wskazuje braki i ryzyka oraz podaje przepis. Nie potwierdza zgodności z prawem i nie decyduje za Ciebie. Proponowane zapisy to wzory do sprawdzenia, a o tym, co ukryć przed publikacją, decyduje człowiek.',
  },
  {
    pytanie: 'Czym sprawdzanie dokumentów różni się od wklejenia tekstu do ChatGPT?',
    odpowiedz:
      'Redacta przechodzi dokument punkt po punkcie według stałej listy, podaje przepis i nie wysyła tekstu do AI bez Twojej zgody. Na końcu dostajesz raport. W ogólnym czacie zakres sprawdzenia zależy od tego, jak zadasz pytanie.',
  },
  {
    pytanie: 'Czy Redacta sama zmieni mój dokument?',
    odpowiedz:
      'Nie. Anonimizacja tworzy osobną kopię, a oryginał zostaje bez zmian. Poprawka do umowy trafia do tekstu dopiero po kliknięciu, jako śledzona zmiana, którą możesz przyjąć albo odrzucić.',
  },
  {
    pytanie: 'Jaki Word jest potrzebny i kto instaluje wtyczkę?',
    odpowiedz:
      'Word z Microsoft 365 na Windows lub Macu. W organizacji wtyczkę udostępnia administrator Microsoft 365. Jeśli pracujesz samodzielnie, dodajesz ją z Microsoft Marketplace.',
  },
  {
    pytanie: 'Kiedy będzie można korzystać z Redacty?',
    odpowiedz:
      'Pracujemy nad pierwszą wersją. Zapisz się na listę oczekujących, a napiszemy, gdy będzie gotowa.',
  },
];
