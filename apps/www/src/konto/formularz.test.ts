// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { tekstPola, uruchomFormularz } from './formularz.ts';

type Wynik = { komunikat: string; pola: string[] } | undefined;
let oddaj: (wynik: Wynik) => void;
const wyslij = vi.fn((pola: FormData) => {
  void pola;
  return new Promise<Wynik>((ok) => (oddaj = ok));
});

beforeEach(() => {
  document.body.innerHTML = `<form hidden><input name="haslo" value="nowe-haslo-przykladowe" />
    <p id="blad" role="alert"></p><button type="submit">Zapisz hasło</button></form>`;
  uruchomFormularz({ wTrakcie: 'Zapisujemy hasło…', sprawdz: () => undefined, wyslij });
});
afterEach(() => wyslij.mockClear());

const pole = () => document.querySelector('input')!;
const przycisk = () => document.querySelector('button')!;
const zapisz = () => document.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));

it('podczas zapisu hasła pole i przycisk są zablokowane, a podwójne kliknięcie daje jeden zapis', async () => {
  zapisz();
  zapisz();
  expect(wyslij).toHaveBeenCalledTimes(1);
  expect(tekstPola(wyslij.mock.calls[0]![0], 'haslo')).toBe('nowe-haslo-przykladowe');
  expect([pole().disabled, przycisk().disabled, przycisk().textContent]).toEqual([true, true, 'Zapisujemy hasło…']);

  oddaj({ komunikat: 'Hasło jest za krótkie.', pola: ['haslo'] });
  await vi.waitFor(() => expect(pole().disabled).toBe(false));
  expect([przycisk().disabled, przycisk().textContent]).toEqual([false, 'Zapisz hasło']);
  expect(pole().value).toBe('nowe-haslo-przykladowe');
  expect(document.activeElement).toBe(pole());
  zapisz();
  expect(wyslij).toHaveBeenCalledTimes(2);
});

it('W-17: błąd jednego pola stoi zaraz za nim, a błąd bez pola wraca nad przycisk', async () => {
  document.body.innerHTML = `<form hidden>
    <div class="pole"><input name="email" /></div><div class="pole"><input name="haslo" /></div>
    <p id="blad" role="alert"></p><button type="submit">Zapisz</button></form>`;
  const formularz = uruchomFormularz({ wTrakcie: '…', sprawdz: () => undefined, wyslij });
  const alert = document.querySelector('#blad')!;
  const [email, haslo] = document.querySelectorAll('.pole');

  formularz.pokaz({ komunikat: 'Wpisz poprawny e-mail.', pola: ['email'] });
  expect([alert.previousElementSibling, alert.textContent]).toEqual([email, 'Wpisz poprawny e-mail.']);

  formularz.pokaz({ komunikat: 'E-mail lub hasło są nieprawidłowe.', pola: ['email', 'haslo'] });
  expect([alert.previousElementSibling, alert.nextElementSibling]).toEqual([haslo, przycisk()]);

  formularz.pokaz({ komunikat: 'Wpisz poprawny e-mail.', pola: ['email'] });
  formularz.wyczysc();
  formularz.pokaz({ komunikat: 'Awaria', pola: [] });
  expect(alert.nextElementSibling).toBe(przycisk());
});

it('po zapisie bez zmiany strony fokus wraca na przycisk', async () => {
  zapisz();
  oddaj(undefined);
  await vi.waitFor(() => expect(document.activeElement).toBe(przycisk()));
});

it('strona przywrócona przez „Wstecz” ma odblokowany formularz', () => {
  zapisz();
  window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
  expect([pole().disabled, przycisk().disabled]).toEqual([false, false]);
  zapisz();
  expect(wyslij).toHaveBeenCalledTimes(2);
});
