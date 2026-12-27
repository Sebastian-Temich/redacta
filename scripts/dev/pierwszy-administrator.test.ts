import { afterAll, beforeAll, expect, it } from 'vitest';
import { CZAS_STARTU, utworzStanowisko, type Stanowisko } from '../../supabase/functions/api/testy/stanowisko.ts';
import { zalozPierwszegoAdministratora, type Sql } from './pierwszy-administrator.ts';

let s: Stanowisko;
beforeAll(async () => {
  s = await utworzStanowisko();
}, CZAS_STARTU);
afterAll(() => s?.zamknij());

const dane = { email: ' Pierwszy@Iskt.example ', imie: ' Pierwsza Osoba ', haslo: 'przykladowe-haslo-1' };
const konta = () => s.sql("select email from auth.users where email like '%@iskt.example' order by email");

it.each([
  [{ email: 'x' }, /adres/], [{ imie: ' ' }, /imię/], [{ haslo: 'jedenascie1' }, /12/], [{ haslo: 'ą'.repeat(37) }, /72/],
])('błędne dane %j nie zakładają konta', async (zmiany, tresc) => {
  await expect(zalozPierwszegoAdministratora(s.authAdmin, s.sql, { ...dane, ...zmiany })).rejects.toThrow(tresc);
  expect(await konta()).toEqual([]);
});

it('gdy administrator pojawi się w trakcie, polecenie usuwa założone konto', async () => {
  const wyscig: Sql = async (tresc, parametry) => {
    if (tresc.includes('pierwszy_administrator')) throw new Error('administrator_istnieje');
    return s.sql(tresc, parametry);
  };
  await expect(zalozPierwszegoAdministratora(s.authAdmin, wyscig, dane)).rejects.toThrow('Administrator już istnieje');
  expect(await konta()).toEqual([]);
});

it('zakłada potwierdzone konto z rolą, a drugi raz odmawia i niczego nie zmienia', async () => {
  await zalozPierwszegoAdministratora(s.authAdmin, s.sql, dane);
  const role = () =>
    s.sql(`select u.email, u.email_confirmed_at is not null as potwierdzone, r.rola, k.imie_nazwisko
           from redacta.role_iskt r join auth.users u on u.id = r.user_id join redacta.konta k on k.user_id = r.user_id`);
  const oczekiwane = [
    { email: 'pierwszy@iskt.example', potwierdzone: true, rola: 'administrator', imie_nazwisko: 'Pierwsza Osoba' },
  ];
  expect(await role()).toEqual(oczekiwane);
  await expect(
    zalozPierwszegoAdministratora(s.authAdmin, s.sql, { ...dane, email: 'drugi@iskt.example' }),
  ).rejects.toThrow('Administrator już istnieje');
  expect(await role()).toEqual(oczekiwane);
  expect(await konta()).toEqual([{ email: 'pierwszy@iskt.example' }]);
});
