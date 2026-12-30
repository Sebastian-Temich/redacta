import { expect, it } from 'vitest';
import { wiadomoscJuzNaLiscie, wiadomoscNaLiscie, wiadomoscZPotwierdzeniem } from './zapisy.ts';

const ID = '00000000-0000-4000-8000-000000000059';
const adresat = { email: 'osoba@example.com', adresAplikacji: 'https://redacta.test', id: ID, wypisanie: 'b'.repeat(64) };
const WYPISZ = `Wypisz się: https://redacta.test/zapis/wypisz#id=${ID}&token=${'b'.repeat(64)}`;

it('W-24: potwierdzenie ma link z tokenem po „#” i mówi, że działa 7 dni', () => {
  const w = wiadomoscZPotwierdzeniem({ ...adresat, potwierdzenie: 'a'.repeat(64) });
  expect(w).toMatchObject({ do: 'osoba@example.com', temat: 'Potwierdź zapis na listę oczekujących' });
  expect(w.tekst).toContain(`Potwierdź zapis: https://redacta.test/zapis/potwierdz#token=${'a'.repeat(64)}`);
  expect(w.tekst).toContain('Link działa 7 dni.');
});

it('W-24: w każdej wiadomości jest „Wypisz się”', () => {
  const wszystkie = [
    wiadomoscZPotwierdzeniem({ ...adresat, potwierdzenie: 'a'.repeat(64) }), wiadomoscJuzNaLiscie(adresat), wiadomoscNaLiscie(adresat),
  ];
  for (const w of wszystkie) {
    expect(w.tekst, w.temat).toContain(WYPISZ);
    expect(w.html, w.temat).toContain(`/zapis/wypisz#id=${ID}&amp;token=`);
  }
  expect(wszystkie.slice(1).map((w) => w.temat)).toEqual(['Jesteś już na liście', 'Jesteś na liście']);
});
