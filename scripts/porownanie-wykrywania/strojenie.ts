/** Wybór progu osoby i sposobu łączenia. Czyta wyłącznie zestawy 1–5, nigdy umowy. */
import path from 'node:path';
import { sprawdzModel } from './model.ts';
import { policzModelem } from './model-rownolegle.ts';
import { ocenDokument, podsumuj } from './ocena.ts';
import type { Span } from './typy.ts';
import { wariantA, wariantB, wariantC } from './warianty.ts';
import { wczytajZestawy } from './zrodla.ts';

const katalog = path.resolve(process.argv[2] ?? 'build/materialy/model-herbert');
await sprawdzModel(katalog);
const dokumenty = wczytajZestawy();
const slowa = await policzModelem(dokumenty.map((d) => d.tekst.normalize('NFC')), katalog);

const wiersze: Record<string, string | number>[] = [];
const dodaj = (wariant: string, wykryj: (i: number) => Span[]) => {
  const w = podsumuj(dokumenty.map((d, i) => ocenDokument(d, wykryj(i))));
  const k = w.kategorie;
  const zostalo = (x: { pominiete: number; czesciowe: number }) => `${x.pominiete}+${x.czesciowe}`;
  wiersze.push({
    wariant, osoby: `${w.osoby.pominiete}/${w.osoby.razem}`, OSOBA: zostalo(k.OSOBA), FIRMA: zostalo(k.FIRMA),
    ADRES: zostalo(k.ADRES), NUMER: zostalo(k.NUMER), NIE: w.nie.zjedzone, falszywe: w.falszywe,
    miejsc: w.miejscowosci, daty: w.datyIDzialki,
  });
};

dodaj('A', (i) => wariantA(dokumenty[i]!.tekst));
for (const progOsoby of [0.02, 0.05, 0.1, 0.2, 0.3, 0.5]) {
  dodaj(`B próg ${progOsoby}`, (i) => wariantB(dokumenty[i]!.tekst, slowa[i]!, { progOsoby, numery: true }));
  for (const [opis, reszta] of [
    ['suma', { numery: true, filtr: false, propagacja: false }],
    ['suma+filtr', { numery: true, filtr: true, propagacja: false }],
    ['suma+filtr+propagacja', { numery: true, filtr: true, propagacja: true }],
    ['bez numerów modelu', { numery: false, filtr: true, propagacja: true }],
  ] as const) {
    dodaj(`C próg ${progOsoby} ${opis}`, (i) => wariantC(dokumenty[i]!.tekst, slowa[i]!, { progOsoby, ...reszta }));
  }
}
console.log('Zostało: całkiem pominięte + częściowo ukryte.');
console.table(wiersze);
