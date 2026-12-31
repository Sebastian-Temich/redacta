/**
 * `pnpm porownanie:koszt`: rozmiar pobrania, czas startu, czas umowy 60-stronicowej na jednym wątku i pamięć.
 * Każdy pomiar w nowym procesie. Uruchamiaj bez innych ciężkich programów w tle.
 */
import { fork } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { cpus, loadavg } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { PLIKI_MODELU, sprawdzModel, wczytajModel } from './model.ts';
import { wykryjRegulami } from './reguly.ts';

const REPO = path.resolve(import.meta.dirname, '../..');
const MB = 1e6;
const zaokr = (x: number, n = 1) => Number(x.toFixed(n));

function tekstUmowy(): string {
  const { unzipSync, strFromU8 } = createRequire(path.join(REPO, 'apps/panel/package.json'))('fflate') as {
    unzipSync: (b: Uint8Array) => Record<string, Uint8Array>;
    strFromU8: (b: Uint8Array) => string;
  };
  const pakiet = unzipSync(readFileSync(path.join(REPO, 'docs/07-realizacja/przyklad-umowa-60-stron.docx')));
  return [...strFromU8(pakiet['word/document.xml']!).matchAll(/<w:p[ >].*?<\/w:p>/gs)]
    .map((p) => [...p[0].matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((t) => t[1]).join(''))
    .filter(Boolean)
    .join('\n');
}

interface Pomiar {
  startMs: number;
  pierwszyMs: number;
  umowaMs?: number;
  umowaCpuMs?: number;
  regulyMs?: number;
  tokeny?: number;
  znaki?: number;
  rssPrzedMb: number;
  rssPoStarcieMb: number;
  szczytMb: number;
}

async function pomiar(katalog: string, zUmowa: boolean): Promise<Pomiar> {
  const rss = () => zaokr(process.memoryUsage().rss / MB, 0);
  const rssPrzedMb = rss();
  const t0 = performance.now();
  const model = await wczytajModel(katalog);
  const t1 = performance.now();
  await model.slowa('Umowę zawarto z Janem Kowalskim, zamieszkałym w Krakowie.');
  const t2 = performance.now();
  const p: Pomiar = { startMs: zaokr(t1 - t0, 0), pierwszyMs: zaokr(t2 - t1, 0), rssPrzedMb, rssPoStarcieMb: rss(), szczytMb: 0 };
  if (zUmowa) {
    const tekst = tekstUmowy().normalize('NFC');
    const t3 = performance.now();
    wykryjRegulami(tekst);
    const t4 = performance.now();
    const cpu = process.cpuUsage();
    await model.slowa(tekst);
    p.umowaMs = zaokr(performance.now() - t4, 0);
    // Czas procesora prawie nie zależy od innych programów, więc pokazuje, czy komputer był zajęty.
    p.umowaCpuMs = zaokr(process.cpuUsage(cpu).user / 1000, 0);
    p.regulyMs = zaokr(t4 - t3, 0);
    p.tokeny = model.tokeny(tekst);
    p.znaki = tekst.length;
  }
  p.szczytMb = zaokr((process.resourceUsage().maxRSS * 1024) / MB, 0);
  return p;
}

const wProcesie = (katalog: string, zUmowa: boolean) =>
  new Promise<Pomiar>((gotowe, blad) => {
    const p = fork(import.meta.filename, ['--pomiar', katalog, zUmowa ? 'umowa' : 'start']);
    p.once('message', (m) => gotowe(m as Pomiar));
    p.once('error', blad);
    p.once('exit', (kod) => kod && blad(new Error(`Proces pomiaru skończył się kodem ${kod}`)));
  });

if (process.argv[2] === '--pomiar') {
  const wynik = await pomiar(process.argv[3]!, process.argv[4] === 'umowa');
  process.send!(wynik, () => process.disconnect?.());
} else {
  const katalog = path.resolve(process.argv[2] ?? path.join(REPO, 'build/materialy/model-herbert'));
  try {
    await sprawdzModel(katalog);
    const ort = path.join(REPO, 'node_modules/onnxruntime-web/dist');
    const pliki = [
      ...PLIKI_MODELU.map((p) => path.join(katalog, p)),
      ...['ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.mjs', 'ort.wasm.min.mjs'].map((p) => path.join(ort, p)),
      path.join(REPO, 'node_modules/@huggingface/tokenizers/dist/tokenizers.min.mjs'),
    ];
    const rozmiary = pliki.map((p) => ({
      plik: path.basename(p), MB: zaokr(statSync(p).size / MB, 2), 'MB po gzip': zaokr(gzipSync(readFileSync(p)).length / MB, 2),
    }));
    const suma = (k: 'MB' | 'MB po gzip') => zaokr(rozmiary.reduce((s, r) => s + r[k], 0), 1);
    console.table([...rozmiary, { plik: 'RAZEM', MB: suma('MB'), 'MB po gzip': suma('MB po gzip') }]);
    console.log(`Procesor: ${cpus()[0]!.model}, Node ${process.version}, jeden wątek WASM. Obciążenie na starcie: ${loadavg()[0]!.toFixed(1)}.`);
    const starty = [];
    for (let i = 0; i < 3; i++) starty.push(await wProcesie(katalog, false));
    console.log('Trzy starty w nowych procesach:');
    console.table(starty);
    console.log('Umowa 60-stronicowa:');
    console.table([await wProcesie(katalog, true)]);
  } catch (e) {
    console.error(`BŁĄD: ${(e as Error).message}`);
    process.exitCode = 1;
  }
}
