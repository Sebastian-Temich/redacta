import { expect, it } from 'vitest';
import { wypelnijRejestracje } from './zaproszenie.ts';

const DANE = { email: 'zaproszona@gmina.example', imie_nazwisko: 'Ewa Próbna', organizacja: 'Gmina Przykładowa' };
const pola = (imie = '', email = '') => ({ imie: { value: imie }, email: { value: email } });

it('dane z zaproszenia mają pierwszeństwo przed adresem zapamiętanym w karcie', async () => {
  const p = pola();
  await wypelnijRejestracje(p, 'inna.osoba@gmina.example', Promise.resolve(DANE));
  expect(p).toEqual(pola('Ewa Próbna', 'zaproszona@gmina.example'));
});

it('bez linku albo z nieważnym linkiem zostaje adres zapamiętany w karcie', async () => {
  for (const zaproszenie of [undefined, Promise.resolve(undefined)]) {
    const p = pola();
    await wypelnijRejestracje(p, 'jan.testowy@gmina.example', zaproszenie);
    expect(p).toEqual(pola('', 'jan.testowy@gmina.example'));
  }
});

it('nie nadpisuje tego, co użytkownik wpisał przed odpowiedzią serwera', async () => {
  const p = pola();
  const praca = wypelnijRejestracje(p, 'zapamietany@gmina.example', Promise.resolve(DANE));
  p.email.value = 'wpisany@gmina.example';
  await praca;
  expect(p).toEqual(pola('Ewa Próbna', 'wpisany@gmina.example'));
});
