import { expect, it } from 'vitest';
import type { DaneKonta } from '@redacta/kontrakt';
import { opisKonta } from './dostep.ts';

const opis = (stan: string) => opisKonta({ dostep: { stan } as DaneKonta['dostep'] });

it('W-17: „Masz dostęp” widać tylko przy działającym dostępie', () => {
  for (const stan of ['aktywna', 'zalegla_platnosc', 'probna']) expect(opis(stan), stan).toBe('Masz dostęp do Redacty w Wordzie.');
  for (const stan of ['wygasla', 'zablokowana']) expect(opis(stan), stan).toBe('');
});

it('konto bez dostępu i po cofnięciu ma dotychczasowe wyjaśnienie', () => {
  for (const stan of ['czeka', 'cofniety']) {
    expect(opis(stan), stan).toBe(
      'E-mail jest potwierdzony. Twoje konto nie jest jeszcze przypisane do licencji organizacji.',
    );
  }
});
