import { describe, expect, it } from 'vitest';
import { widokKonta, wiadomoscDoIskt } from './dostep.ts';
import { jednoNaRaz } from './formularz.ts';
import { komunikatBledu } from './komunikaty.ts';
import { bladHasla, bladKodu, bladLogowania, bladProsby, bladRejestracji } from './walidacja.ts';

const poprawne = { imie: 'Jan Testowy', email: 'jan@gmina.example', haslo: 'a'.repeat(12), regulamin: true };

describe('formularz rejestracji', () => {
  it('poprawne pola nie mają błędu', () => {
    expect(bladRejestracji(poprawne)).toBeUndefined();
  });

  it.each([
    [{ imie: ' J ' }, 'Wpisz imię i nazwisko, poprawny e-mail i hasło.', ['imie']],
    [{ imie: 'J'.repeat(121), email: 'bez-malpy', haslo: '' }, 'Wpisz imię i nazwisko, poprawny e-mail i hasło.', ['imie', 'email', 'haslo']],
    [{ email: `${'a'.repeat(250)}@example.com` }, 'Wpisz imię i nazwisko, poprawny e-mail i hasło.', ['email']],
    [{ haslo: 'a'.repeat(11) }, 'Hasło musi mieć co najmniej 12 znaków.', ['haslo']],
    [{ haslo: 'a'.repeat(11), regulamin: false }, 'Hasło musi mieć co najmniej 12 znaków.', ['haslo']],
    [{ regulamin: false }, 'Zaakceptuj regulamin, aby założyć konto.', ['regulamin']],
  ])('%j: treść z karty W-02 i błędne pola', (zmiana, komunikat, pola) => {
    expect(bladRejestracji({ ...poprawne, ...zmiana })).toEqual({ komunikat, pola });
  });

  it('hasło ma najwyżej 72 bajty', () => {
    expect(bladHasla('a'.repeat(72))).toBeUndefined();
    expect(bladHasla('ą'.repeat(36))).toBeUndefined();
    for (const haslo of ['a'.repeat(73), 'ą'.repeat(37)]) {
      expect(bladHasla(haslo)?.komunikat).toBe(
        'Hasło jest za długie. Może mieć najwyżej 72 znaki, a polskie litery liczą się podwójnie.',
      );
    }
  });
});

it('kod to 6 cyfr, spacje nie przeszkadzają', () => {
  expect(bladKodu(' 123 456 ')).toBeUndefined();
  for (const kod of ['', '12345', '1234567', '12345a']) {
    expect(bladKodu(kod)?.komunikat).toBe('Kod jest nieprawidłowy albo wygasł. Sprawdź go lub wyślij nowy.');
  }
});

it('prośba o dostęp: nazwa 2–200 znaków po obcięciu spacji, NIP z sumą kontrolną albo pusty', () => {
  const prosba = { organizacja: 'Gmina', rodzaj: 'samorzad', nip: '' };
  for (const nip of ['', '  ', '1234563218', '123-456-32-18', '123 456 32 18']) expect(bladProsby({ ...prosba, nip }), nip).toBeUndefined();
  for (const nip of ['123', '1234563219', '0000000000', '12345632180', 'abc']) expect(bladProsby({ ...prosba, nip })?.pola, nip).toEqual(['nip']);
  for (const organizacja of ['ab', 'x'.repeat(200)]) expect(bladProsby({ ...prosba, organizacja })).toBeUndefined();
  for (const organizacja of ['', ' x ', 'x'.repeat(201)]) expect(bladProsby({ ...prosba, organizacja })?.pola).toEqual(['organizacja']);
  expect(bladProsby({ ...prosba, rodzaj: 'osoba' })?.pola).toEqual(['rodzaj']);
});

it('logowanie wymaga adresu i hasła, bez reguły długości', () => {
  expect(bladLogowania('jan@gmina.example', 'x')).toBeUndefined();
  expect(bladLogowania('', '')?.pola).toEqual(['email', 'haslo']);
});

it('odpowiedzi API mają treść z karty W-02, a nieznany kod to awaria', () => {
  expect(komunikatBledu({ kod: 'za_duzo_prob' })).toBe('Za dużo prób. Spróbuj ponownie za 15 minut.');
  for (const kod of ['brak_polaczenia', 'blad_serwera', 'auth_niedostepne', 'api_niedostepne', '']) {
    expect(komunikatBledu({ kod })).toBe(
      'Nie udało się połączyć z serwisem. Wpisane dane zostały. Spróbuj ponownie za chwilę.',
    );
  }
});

describe('blokada podwójnego kliknięcia', () => {
  it('drugie wywołanie w trakcie pierwszego nic nie robi, a po błędzie można ponowić', async () => {
    let koniec: (wynik: boolean) => void = () => {};
    let ile = 0;
    const b = jednoNaRaz(() => {
      ile += 1;
      return new Promise((ok) => (koniec = ok));
    });
    const pierwsze = b.uruchom();
    await b.uruchom();
    expect(ile).toBe(1);
    koniec(false);
    await pierwsze;
    const drugie = b.uruchom();
    expect(ile).toBe(2);
    koniec(true);
    await drugie;
    await b.uruchom();
    expect(ile, 'strona już się zmienia').toBe(2);
  });
});

describe('ekran konta', () => {
  const licencja = {
    plan: 'organizacja' as const, listy: [], wazna_do: null, pelny_dostep_do: null, organizacja: 'Gmina', jednostka: 'Urząd',
  };
  it.each([
    ['aktywna', 'Aktywny'],
    ['zalegla_platnosc', 'Aktywny'],
    ['probna', 'Pokazowy'],
    ['wygasla', 'Licencja wygasła'],
  ] as const)('stan %s: organizacja i dostęp „%s”', (stan, dostep) => {
    expect(widokKonta({ dostep: { ...licencja, stan } })).toEqual({ widok: 'konto', dostep, organizacja: 'Gmina' });
  });

  it('bez dostępu i po cofnięciu widać „Konto czeka na dostęp”, a po blokadzie powód', () => {
    const czeka = { widok: 'czeka', dostep: 'Brak', organizacja: null };
    expect(widokKonta({ dostep: { ...licencja, stan: 'czeka', organizacja: null } })).toEqual(czeka);
    expect(widokKonta({ dostep: { stan: 'cofniety' } })).toEqual(czeka);
    expect(widokKonta({ dostep: { stan: 'zablokowana' } })).toMatchObject({
      widok: 'konto',
      uwaga: 'Dostęp do Redacty jest wstrzymany. Skontaktuj się z ISKT.',
    });
  });

  it('adres z „&” nie psuje wiadomości do ISKT', () => {
    const url = new URL(wiadomoscDoIskt('redacta@iskt.example', 'Prośba', 'konto a&b@example.com'));
    expect(url.searchParams.get('body')).toBe('konto a&b@example.com');
  });
});
