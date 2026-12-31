/**
 * `node scripts/porownanie-wykrywania/lagodnie.ts`: dodatkowe obliczenie na umowach, dodane po pierwszym pomiarze.
 * Ile osób zostaje, gdy samo imię albo inicjał obok ukrytego nazwiska uznać za wystarczające ukrycie, i w ilu umowach
 * zostało cokolwiek. Nie zastępuje wyniku z `pnpm porownanie`; sprawdza, czy wniosek o progu zależy od surowej zasady.
 */
import path from 'node:path';
import { policzModelem } from './model-rownolegle.ts';
import { sprawdzModel } from './model.ts';
import { doNfc } from './nfc.ts';
import { ocenDokument, wilson } from './ocena.ts';
import { grupujOsoby, wyrazyOsoby } from './osoby.ts';
import { wykryjRegulami } from './reguly.ts';
import type { Span } from './typy.ts';
import { USTALENIA } from './ustalenia.ts';
import { wariantB, wariantC } from './warianty.ts';
import { wczytajUmowy } from './zrodla.ts';

const katalog = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '../../build/materialy/model-herbert'));
await sprawdzModel(katalog);
const umowy = wczytajUmowy().map((u) => u.dokument);
const slowa = await policzModelem(umowy.map((d) => doNfc(d.tekst).tekst), katalog);

for (const wariant of ['A', 'B', 'C'] as const) {
  let osob = 0;
  let zostalo = 0;
  let zOsoba = 0;
  let zCzyms = 0;
  umowy.forEach((d, i) => {
    const wykryte: Span[] =
      wariant === 'A' ? wykryjRegulami(d.tekst) : (wariant === 'B' ? wariantB : wariantC)(d.tekst, slowa[i]!, USTALENIA);
    const ukryte = (od: number, dokad: number) => {
      for (let p = od; p < dokad; p++) if (!wykryte.some((w) => w.start <= p && p < w.end)) return false;
      return true;
    };
    const osoby = d.zlote.filter((z) => z.kategoria === 'OSOBA');
    const numery = grupujOsoby(osoby.map((z) => d.tekst.slice(z.start, z.end)));
    const pominiete = new Set<number>();
    osoby.forEach((z, k) => {
      const wyrazy = wyrazyOsoby(d.tekst.slice(z.start, z.end));
      const widac = wyrazy.filter((w) => !ukryte(z.start + w.start, z.start + w.end));
      // Widać cały zapis albo człon nazwiska z łącznikiem.
      if (widac.length === wyrazy.length || widac.some((w) => w.slowo.includes('-'))) pominiete.add(numery[k]!);
    });
    osob += new Set(numery).size;
    zostalo += pominiete.size;
    const ocena = ocenDokument(d, wykryte);
    if (ocena.osoby.some((o) => o.pominieta)) zOsoba++;
    if (ocena.spany.some((s) => s.stan !== 'ukryte' && !s.samaMiejscowosc)) zCzyms++;
  });
  const [od, dokad] = wilson(zostalo, osob).map((x) => (x * 100).toFixed(1));
  console.log(
    `${wariant}: osoby liczone łagodnie ${zostalo} z ${osob}, ${((zostalo / osob) * 100).toFixed(1)}% (${od}–${dokad}%); ` +
      `umowy z pominiętą osobą ${zOsoba} z ${umowy.length}; umowy, w których zostało coś poza nazwą miejscowości ${zCzyms}`,
  );
}
