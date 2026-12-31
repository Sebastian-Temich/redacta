/**
 * Liczenie wielu tekstów w kilku procesach, każdy na jednym wątku WASM jak w panelu. Wynik nie zależy od
 * liczby procesów. Odpowiedzi modelu trafiają do build/ (poza gitem) pod skrótem modelu, kodu i tekstu.
 */
import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { SKROT_MODELU, wczytajModel } from './model.ts';
import type { SlowoModelu } from './spany-modelu.ts';

const PAMIEC = path.resolve(import.meta.dirname, '../../build/porownanie-wykrywania/pamiec');

if (process.argv[2] === '--robotnik' && process.send) {
  const model = await wczytajModel(process.argv[3]!);
  process.on('message', async ({ nr, tekst }: { nr: number; tekst: string }) => {
    process.send!({ nr, slowa: await model.slowa(tekst) });
  });
  process.send({ gotowy: true });
}

const skrot = (...czesci: string[]) => {
  const h = createHash('sha256');
  for (const c of czesci) h.update(c).update('\0');
  return h.digest('hex');
};

export async function policzModelem(teksty: string[], katalog: string, zPamieci = true): Promise<SlowoModelu[][]> {
  const kod = ['model.ts', 'okna.ts'].map((p) => readFileSync(path.join(import.meta.dirname, p), 'utf8'));
  const plik = (t: string) => path.join(PAMIEC, `${skrot(SKROT_MODELU, ...kod, t)}.json`);
  mkdirSync(PAMIEC, { recursive: true });
  const wyniki: SlowoModelu[][] = [];
  const kolejka: number[] = [];
  teksty.forEach((t, i) => {
    if (zPamieci && existsSync(plik(t))) wyniki[i] = JSON.parse(readFileSync(plik(t), 'utf8')) as SlowoModelu[];
    else kolejka.push(i);
  });
  // Najdłuższe najpierw, żeby procesy skończyły w podobnym czasie.
  kolejka.sort((a, b) => teksty[b]!.length - teksty[a]!.length);
  const procesy = Math.min(4, Math.max(1, Math.floor(availableParallelism() / 2)), kolejka.length);
  const robotnik = () =>
    new Promise<void>((gotowe, blad) => {
      const p = fork(import.meta.filename, ['--robotnik', katalog]);
      p.on('error', blad);
      p.on('exit', (kodWyjscia) => (kodWyjscia ? blad(new Error(`Proces modelu skończył się kodem ${kodWyjscia}`)) : gotowe()));
      p.on('message', (m: { nr?: number; slowa?: SlowoModelu[] }) => {
        if (m.nr !== undefined && m.slowa) {
          wyniki[m.nr] = m.slowa;
          writeFileSync(plik(teksty[m.nr]!), JSON.stringify(m.slowa));
        }
        const nastepny = kolejka.shift();
        if (nastepny === undefined) p.disconnect();
        else p.send({ nr: nastepny, tekst: teksty[nastepny] });
      });
    });
  await Promise.all(Array.from({ length: procesy }, robotnik));
  return wyniki;
}
