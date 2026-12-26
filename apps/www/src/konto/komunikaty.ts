/** Komunikaty z karty W-02; „złe dane logowania” i „dostęp wstrzymany” z karty W-03. */
export const KOMUNIKATY = {
  dane: 'Wpisz imię i nazwisko, poprawny e-mail i hasło.',
  hasloZaKrotkie: 'Hasło musi mieć co najmniej 12 znaków.',
  hasloZaDlugie: 'Hasło jest za długie. Może mieć najwyżej 72 znaki, a polskie litery liczą się podwójnie.',
  regulamin: 'Zaakceptuj regulamin, aby założyć konto.',
  kod: 'Kod jest nieprawidłowy albo wygasł. Sprawdź go lub wyślij nowy.',
  logowanie: 'Wpisz poprawny e-mail i hasło.',
  zleDane: 'E-mail lub hasło są nieprawidłowe.',
  email: 'Wpisz poprawny e-mail.',
  link: 'Link wygasł albo był już użyty. Wyślij nowy link.',
  awaria: 'Nie udało się połączyć z serwisem. Wpisane dane zostały. Spróbuj ponownie za chwilę.',
  limit: 'Za dużo prób. Spróbuj ponownie za 15 minut.',
  wczytanie: 'Nie udało się wczytać danych konta. Spróbuj ponownie.',
  administrator: 'Ostatniego administratora ISKT nie można usunąć.',
} as const;

const WEDLUG_KODU: Record<string, string> = {
  niepoprawne_dane: KOMUNIKATY.dane,
  haslo_za_krotkie: KOMUNIKATY.hasloZaKrotkie,
  haslo_za_dlugie: KOMUNIKATY.hasloZaDlugie,
  regulamin: KOMUNIKATY.regulamin,
  bledny_kod: KOMUNIKATY.kod,
  zle_dane: KOMUNIKATY.zleDane,
  link_wygasl: KOMUNIKATY.link,
  za_duzo_prob: KOMUNIKATY.limit,
  ostatni_administrator: KOMUNIKATY.administrator,
};

/** Kod spoza listy, brak połączenia i 5xx to dla użytkownika ta sama awaria. */
export const komunikatBledu = ({ kod }: { kod: string }): string => WEDLUG_KODU[kod] ?? KOMUNIKATY.awaria;
