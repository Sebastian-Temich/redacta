import { expect, it } from 'vitest';
import {
  czyListaZapisow, czyNowyMojZapis, czyNowyZapis, czyOczekujacy, czyPotwierdzenieZapisu, czyProsbaODostep, czyPrzypisanie,
  czyStanProsby, czyStartSprawdzenia, czyUprawnienia, czyWlaczenieDemo, czyWynikStartu, czyWypisanieZapisu,
} from './index.ts';

const ID = 'dddddddd-0000-4000-8000-000000000001';
const TOKEN = 'a'.repeat(64);
const demo = {
  stan: 'probna', plan: 'demo', demo: { wykorzystane: 2, limit: 5 }, listy: ['umowa_powierzenia'],
  wazna_do: null, pelny_dostep_do: null, organizacja: null, jednostka: null,
};
const prosba = { organizacja: 'Gmina Przykładowa', rodzaj: 'samorzad', nip: null };
const nowa = { nazwa: 'Gmina Przykładowa', typ: 'samorzad', nip: '5555555555', jednostka: 'Urząd', stanowiska: 3 };
const oczekujacy = {
  konto: ID, imie_nazwisko: 'Jan Testowy', email: 'jan@gmina.example', od: '2026-12-30T10:00:00Z', ma_demo: true,
  prosba: { ...prosba, organizacja_id: null },
};
const zapis = { email: 'jan@gmina.example', organizacja: null, miejsce: 'urzad', prezentacja: true, strona: '/' };
const zapisany = { ...zapis, id: ID, zgoda_wersja: '1.0', zgoda_kiedy: '2026-12-30T10:00:00Z', potwierdzono: '2026-12-30T10:05:00Z' };

type Straznik = (dane: unknown) => boolean;
const przypadki: [string, Straznik, unknown[], unknown[]][] = [
  ['uprawnienia demo', czyUprawnienia, [demo], [
    { ...demo, demo: undefined }, { ...demo, demo: { wykorzystane: -1, limit: 5 } }, { ...demo, plan: 'organizacja' }, { ...demo, plan: 'inny' },
  ]],
  ['włączenie demo', czyWlaczenieDemo, [{ zgody: ['praca_zawodowa'] }, { zgody: [] }], [
    {}, { zgody: ['inna'] }, { zgody: [], limit: 50 }, { zgody: [], organizacja: ID },
  ]],
  ['prośba', czyProsbaODostep, [prosba, { ...prosba, nip: '555-555-55-55' }], [
    { ...prosba, organizacja: 1 }, { organizacja: 'x', rodzaj: 'firma' }, { ...prosba, konto: ID },
  ]],
  ['stan prośby', czyStanProsby, [{ ...prosba, stan: 'odrzucona', zlozono: '2026-12-30T10:00:00Z' }], [prosba, { ...prosba, stan: 'inny', zlozono: '' }]],
  ['start sprawdzenia', czyStartSprawdzenia, [{ id: ID, lista: 'umowa_powierzenia' }], [
    { id: 'x', lista: 'umowa_powierzenia' }, { id: ID }, { id: ID, lista: 'umowa_powierzenia', tekst: 'zdanie z umowy' },
  ]],
  ['wynik startu', czyWynikStartu, [{ demo: null }, { demo: demo.demo }], [{}, { demo: { limit: 5 } }]],
  ['przypisanie', czyPrzypisanie, [{ rola: 'iod', jednostka_id: ID }, { rola: 'iod', nowa }], [
    { rola: 'iod' }, { jednostka_id: ID }, { rola: 'iod', jednostka_id: ID, nowa }, { rola: 'iod', nowa: { ...nowa, stanowiska: '3' } },
    { rola: 'iod', nowa: { ...nowa, wazna_do: '2099-01-01' } }, { rola: 'iod', nowa: null },
  ]],
  ['oczekujący', czyOczekujacy, [[], [oczekujacy, { ...oczekujacy, prosba: null }]], [{}, [{ ...oczekujacy, ma_demo: 'tak' }], [{ ...oczekujacy, prosba: {} }]]],
  ['nowy zapis', czyNowyZapis, [zapis, { ...zapis, organizacja: 'Gmina' }], [
    { ...zapis, prezentacja: 'tak' }, { ...zapis, potwierdzono: 'teraz' }, { ...zapis, email: null }, null,
  ]],
  ['potwierdzenie zapisu', czyPotwierdzenieZapisu, [{ token: TOKEN }], [{ token: 'x' }, { token: TOKEN.toUpperCase() }, {}]],
  ['wypisanie', czyWypisanieZapisu, [{ id: ID, token: TOKEN }], [{ id: ID }, { token: TOKEN }, { id: 'x', token: TOKEN }]],
  ['„Powiadom mnie”', czyNowyMojZapis, [{ strona: 'konto' }, { strona: 'word' }], [{}, { strona: '/' }, { strona: 'konto', email: 'x@gmina.example' }]],
  ['lista zapisów', czyListaZapisow, [[], [zapisany]], [[{ ...zapisany, miejsce: 'dom' }], [{ ...zapisany, token_skrot: TOKEN }], {}]],
];

it.each(przypadki)('%s: przyjmuje tylko dane zgodne z kontraktem', (_, czy, dobre, zle) => {
  for (const d of dobre) expect(czy(d), JSON.stringify(d)).toBe(true);
  for (const d of zle) expect(czy(d), JSON.stringify(d)).toBe(false);
});
