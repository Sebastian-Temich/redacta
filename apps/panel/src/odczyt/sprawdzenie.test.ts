import { regulyListyWersji2, type TrescListy } from '@redacta/kontrakt';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import listaOgolna from '../../../../packages/silnik/dane/lista-ogolna-przykladowa.json';
import listaPrzykladowa from '../../../../packages/silnik/dane/lista-przykladowa.json';
import { AtrapaWorda } from '../word/atrapa.ts';
import { plikDocx, zdanie } from './plikTestowy.ts';
import { odczytaj, punktyNaDzien, rozpocznij, type ListaOgolna, type ListaSzczegolowa } from './sprawdzenie.ts';

const reguly = regulyListyWersji2({ ...(listaPrzykladowa as TrescListy), zastepuje: ['przyklad-opiekun'] }, 'szczegolowa');
const [pierwszy, drugi] = reguly.punkty;
const lista = {
  id: 'umowa_powierzenia', nazwa: 'Umowa powierzenia', rodzaj: 'szczegolowa', wersja: '1.0', reguly,
  od: { [pierwszy!.id]: '2027-01-01', [drugi!.id]: '2018-05-25' },
} as ListaSzczegolowa;
const przeglad = {
  id: 'przeglad_ogolny', nazwa: 'Przegląd', rodzaj: 'ogolna', wersja: '3.0', od: {},
  reguly: regulyListyWersji2(listaOgolna as TrescListy, 'ogolna'),
} as ListaOgolna;
const FRAZA = 'fraza kontrolna Redacty';
const word = (pakiet = plikDocx(zdanie(FRAZA))) => new AtrapaWorda(pakiet);

let konsola: string[];
beforeEach(() => {
  konsola = [];
  vi.spyOn(console, 'error').mockImplementation((t: string) => void konsola.push(t));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('W-06/R7: punkt z przyszłą datą przepisu odpada do północy czasu polskiego', async () => {
  expect(punktyNaDzien(lista, '2026-12-31')).toHaveLength(reguly.punkty.length - 1);
  expect(punktyNaDzien(lista, '2027-01-01')).toHaveLength(reguly.punkty.length);

  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T22:59:59Z') });
  const punkty = async () => {
    const w = await rozpocznij(word(), { szczegolowa: lista }, 'dokument');
    return w.stan === 'gotowy' ? w.sprawdzenia[0]!.punkty.map((p) => p.id) : undefined;
  };
  expect(await punkty()).not.toContain(pierwszy!.id);
  vi.setSystemTime(new Date('2026-12-31T23:00:00Z'));
  expect(await punkty()).toContain(pierwszy!.id);
});

it('W-18/K3, K5: obie listy powstają z jednego odczytu, a przegląd bez listy szczegółowej niczego nie zastępuje', async () => {
  const w = word();
  const obie = await rozpocznij(w, { szczegolowa: lista, ogolna: przeglad }, 'dokument');
  if (obie.stan !== 'gotowy') throw new Error(obie.stan);
  expect(obie.sprawdzenia).toMatchObject([
    { lista: { id: 'umowa_powierzenia' } }, { lista: { id: 'przeglad_ogolny' }, zastapione: ['przyklad-opiekun'] },
  ]);
  expect(w.wywolania).toEqual(['pobierzPakiet']);
  const sam = await rozpocznij(w, { ogolna: przeglad }, 'dokument');
  if (sam.stan !== 'gotowy') throw new Error(sam.stan);
  expect(sam.sprawdzenia).toMatchObject([{ lista: { id: 'przeglad_ogolny' }, zastapione: [] }]);
});

it('W-07/K6: odczyt dokumentu i zaznaczenia nie woła żadnej operacji, która zmienia dokument', async () => {
  const w = word();
  w.zaznaczenie = 'a'.repeat(200);
  expect((await rozpocznij(w, { szczegolowa: lista }, 'dokument')).stan).toBe('gotowy');
  expect((await rozpocznij(w, { szczegolowa: lista }, 'zaznaczenie')).stan).toBe('gotowy');
  expect(w.wywolania).toEqual(['pobierzPakiet', 'czytajZaznaczenie']);
});

it('zaznaczenie: 199 znaków to za mało, 200 wystarcza, a ponad limit jest za długie', async () => {
  const w = word();
  const stan = async (n: number) => {
    w.zaznaczenie = 'a'.repeat(n);
    return (await rozpocznij(w, { szczegolowa: lista }, 'zaznaczenie')).stan;
  };
  expect(await stan(0)).toBe('za_krotkie_zaznaczenie');
  expect(await stan(199)).toBe('za_krotkie_zaznaczenie');
  expect(await stan(200)).toBe('gotowy');
  expect(await stan(180_001)).toBe('za_dlugi');
});

it('błąd Worda i uszkodzony plik zostawiają w konsoli sam kod', async () => {
  const w = word();
  w.bledy.pobierzPakiet = { code: 5001, message: FRAZA };
  expect(await rozpocznij(w, { szczegolowa: lista }, 'dokument')).toEqual({ stan: 'blad' });
  expect(konsola).toEqual(['{"zdarzenie":"odczyt.blad","kod":"5001"}']);
  w.pobierzPakiet = () => Promise.resolve(new Uint8Array(10));
  expect(await odczytaj(w)).toBeUndefined();
  expect(konsola[1]).toBe('{"zdarzenie":"odczyt.blad","kod":"pakiet_uszkodzony"}');
});

it('W-07/K4: Word, który nie odpowiada, nie zawiesza panelu', async () => {
  vi.useFakeTimers();
  const w = word();
  w.pobierzPakiet = () => new Promise(() => {});
  const wynik = rozpocznij(w, { szczegolowa: lista }, 'dokument');
  await vi.advanceTimersByTimeAsync(60_000);
  expect(await wynik).toEqual({ stan: 'blad' });
  expect(konsola).toEqual(['{"zdarzenie":"odczyt.blad","kod":"limit_czasu"}']);
});
