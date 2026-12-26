import { expect, it } from 'vitest';
import { czyUprawnienia } from './index.ts';

const poprawne = {
  stan: 'aktywna',
  plan: 'organizacja',
  listy: ['umowa_powierzenia'],
  wazna_do: '2027-12-31',
  pelny_dostep_do: '2028-01-14',
  organizacja: 'Gmina Przykładowa',
  jednostka: 'Urząd Gminy',
};

it('przyjmuje uprawnienia z licencją i konto bez dostępu', () => {
  expect(czyUprawnienia(poprawne)).toBe(true);
  const puste = { plan: null, listy: [], wazna_do: null, pelny_dostep_do: null, organizacja: null, jednostka: null };
  expect(czyUprawnienia({ stan: 'czeka', ...puste })).toBe(true);
});

it.each([null, {}, { ...poprawne, stan: 'cofniety' }, { ...poprawne, listy: [1] }, { ...poprawne, wazna_do: 5 }])(
  'odrzuca niepoprawne uprawnienia: %j',
  (dane) => {
    expect(czyUprawnienia(dane)).toBe(false);
  },
);
