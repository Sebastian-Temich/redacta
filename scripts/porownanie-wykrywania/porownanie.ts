/** `pnpm porownanie`: warianty A, B i C na zestawach Let It Be i na umowach. Opis: README.md. */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { sprawdzModel } from './model.ts';
import { policzModelem } from './model-rownolegle.ts';
import { ocenDokument, podsumuj, wilson, type OcenaDokumentu, type Wynik } from './ocena.ts';
import type { Dokument } from './typy.ts';
import { USTALENIA } from './ustalenia.ts';
import { wariantA, wariantB, wariantC } from './warianty.ts';
import { NUMERY_ZESTAWOW, wczytajUmowy, wczytajZestawNr } from './zrodla.ts';

const REPO = path.resolve(import.meta.dirname, '../..');
const WYJSCIE = path.join(REPO, 'build/porownanie-wykrywania');
const WARIANTY = ['A', 'B', 'C'] as const;
type Wariant = (typeof WARIANTY)[number];

const liczba = (x: number) => (100 * x).toFixed(1).replace('.', ',');
function komorka(k: number, n: number): string {
  if (n === 0) return 'brak';
  const [d, g] = wilson(k, n);
  return `${k} z ${n}: ${liczba(k / n)}% (${liczba(d)}–${liczba(g)}%)`;
}

function tabela(tytul: string, w: Record<Wariant, Wynik>): string {
  const wiersz = (nazwa: string, f: (x: Wynik) => string | number) => `| ${nazwa} | ${WARIANTY.map((v) => f(w[v])).join(' | ')} |`;
  const zostalo = (nazwa: string, f: (x: Wynik) => { razem: number; pominiete: number; czesciowe: number }) => [
    wiersz(nazwa, (x) => komorka(f(x).pominiete + f(x).czesciowe, f(x).razem)),
    wiersz('– w tym ukryte tylko częściowo', (x) => f(x).czesciowe),
  ];
  return [
    `### ${tytul}`, '',
    '| Zostało w tekście | A: reguły | B: model | C: razem |', '|---|---|---|---|',
    wiersz('**Osoby w dokumencie**', (x) => komorka(x.osoby.pominiete, x.osoby.razem)),
    ...zostalo('Osoby, wystąpienia', (x) => x.kategorie.OSOBA),
    ...zostalo('Firmy', (x) => x.kategorie.FIRMA),
    ...zostalo('Adresy', (x) => x.kategorie.ADRES),
    wiersz('– z tego została tylko nazwa miejscowości', (x) => x.samaMiejscowosc),
    wiersz('Adresy bez tych z samą miejscowością', (x) =>
      komorka(x.kategorie.ADRES.pominiete + x.kategorie.ADRES.czesciowe - x.samaMiejscowosc, x.kategorie.ADRES.razem)),
    ...zostalo('Numery, e-maile, telefony', (x) => x.kategorie.NUMER),
    wiersz('– w tym numery z błędną sumą kontrolną', (x) => komorka(x.zlaSuma.pominiete + x.zlaSuma.czesciowe, x.zlaSuma.razem)),
    wiersz('Fałszywe alarmy', (x) => x.falszywe),
    wiersz('Zjedzone miejsca NIE', (x) => komorka(x.nie.zjedzone, x.nie.razem)),
    wiersz('Ukryta sama miejscowość (poza alarmami)', (x) => x.miejscowosci),
    wiersz('Ukryta data urodzenia albo działka (poza alarmami)', (x) => x.datyIDzialki),
  ].join('\n');
}

async function main() {
  const { values } = parseArgs({
    options: {
      model: { type: 'string', default: path.join(REPO, 'build/materialy/model-herbert') },
      'tylko-zestawy': { type: 'boolean', default: false },
      'bez-pamieci': { type: 'boolean', default: false },
    },
  });
  await sprawdzModel(values.model);
  const grupy: { nazwa: string; opis: string; dokumenty: { nazwa: string; dokument: Dokument }[] }[] = NUMERY_ZESTAWOW.map((nr) => ({
    nazwa: `zestaw-${nr}`,
    opis: `Zestaw ${nr}`,
    dokumenty: wczytajZestawNr(nr).map((dokument, i) => ({ nazwa: `z${nr}/${i + 1}`, dokument })),
  }));
  if (!values['tylko-zestawy']) grupy.push({ nazwa: 'umowy', opis: 'Umowy', dokumenty: wczytajUmowy() });

  const wszystkie = grupy.flatMap((g) => g.dokumenty);
  const slowa = await policzModelem(
    wszystkie.map((d) => d.dokument.tekst.normalize('NFC')),
    path.resolve(values.model),
    !values['bez-pamieci'],
  );
  let nr = 0;
  const oceny = grupy.map((g) => ({
    ...g,
    oceny: g.dokumenty.map(({ nazwa, dokument }) => {
      const s = slowa[nr++]!;
      const t = dokument.tekst;
      return {
        nazwa,
        A: ocenDokument(dokument, wariantA(t)),
        B: ocenDokument(dokument, wariantB(t, s, USTALENIA)),
        C: ocenDokument(dokument, wariantC(t, s, USTALENIA)),
      };
    }),
  }));
  type Wiersz = (typeof oceny)[number]['oceny'][number];
  const podsumowanie = (w: Wiersz[]) =>
    Object.fromEntries(WARIANTY.map((v) => [v, podsumuj(w.map((x): OcenaDokumentu => x[v]))])) as Record<Wariant, Wynik>;

  const zestawy = oceny.filter((g) => g.nazwa !== 'umowy');
  const czesci: [string, Record<Wariant, Wynik>][] = [
    [`Zestawy 1–5 razem (${zestawy.flatMap((g) => g.oceny).length} fragmentów)`, podsumowanie(zestawy.flatMap((g) => g.oceny))],
    ...oceny.filter((g) => g.nazwa === 'umowy').map((g): [string, Record<Wariant, Wynik>] => [
      `Umowy (${g.oceny.length} dokumentów)`, podsumowanie(g.oceny),
    ]),
    ...zestawy.map((g): [string, Record<Wariant, Wynik>] => [g.opis, podsumowanie(g.oceny)]),
  ];
  const wynik = JSON.stringify({ ustalenia: USTALENIA, wyniki: Object.fromEntries(czesci) }, null, 2);
  mkdirSync(WYJSCIE, { recursive: true });
  writeFileSync(path.join(WYJSCIE, 'wynik.json'), wynik);
  writeFileSync(path.join(WYJSCIE, 'szczegoly.json'), JSON.stringify(oceny.flatMap((g) => g.oceny), null, 1));
  console.log(czesci.map(([t, w]) => tabela(t, w)).join('\n\n'));
  console.log(`\nSkrót wyniku: ${createHash('sha256').update(wynik).digest('hex').slice(0, 16)}. Pliki: ${path.relative(REPO, WYJSCIE)}/`);
}

try {
  await main();
} catch (e) {
  console.error(`BŁĄD: ${(e as Error).message}`);
  process.exitCode = 1;
}
