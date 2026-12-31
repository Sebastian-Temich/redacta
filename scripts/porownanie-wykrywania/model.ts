/** Uruchomienie modelu lexedit/herbert-polish-legal-ner w onnxruntime-web (WASM), tak jak w panelu. */
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Tokenizer } from '@huggingface/tokenizers';
import * as ort from 'onnxruntime-web';
import { najlepszeOkna, podzielNaOkna } from './okna.ts';
import type { Etykieta, SlowoModelu } from './spany-modelu.ts';

export const REWIZJA = '3b0f37e527cd65f863dde911ab908da6b3b2534a';
export const SKROT_MODELU = '5ed91aabec29e07d2d5c7f370a5463283d4d88acbf44dd1ceedd0bca67330b50';
export const PLIK_MODELU = 'onnx/model_quantized.onnx';
/** Pliki, które pobrałby panel. */
export const PLIKI_MODELU = [PLIK_MODELU, 'tokenizer.json', 'tokenizer_config.json', 'config.json'];

/** Okno modelu to 512 tokenów razem z <s> i </s>. */
const LIMIT = 510;
const ZAKLADKA = 128;

export async function sprawdzModel(katalog: string, skrot = SKROT_MODELU): Promise<void> {
  const brak = PLIKI_MODELU.filter((p) => !existsSync(path.join(katalog, p)));
  if (brak.length > 0) {
    throw new Error(
      `Brak modelu w ${katalog} (nie ma: ${brak.join(', ')}). Pobierz lexedit/herbert-polish-legal-ner, ` +
        `rewizja ${REWIZJA}, i podaj katalog w --model. Opis: scripts/porownanie-wykrywania/README.md.`,
    );
  }
  const h = createHash('sha256');
  for await (const kawalek of createReadStream(path.join(katalog, PLIK_MODELU))) h.update(kawalek as Buffer);
  const mam = h.digest('hex');
  if (mam !== skrot) throw new Error(`Plik ${PLIK_MODELU} ma inny skrót niż ustalony: ${mam}, oczekiwany ${skrot}.`);
}

/** Podział jak BertPreTokenizer: odstępy rozdzielają, każdy znak interpunkcyjny to osobne słowo. */
export const podzielNaSlowa = (tekst: string) =>
  [...tekst.matchAll(/[\p{P}$+<=>^`|~]|[^\s\p{P}$+<=>^`|~]+/gu)].map((m) => ({ start: m.index, end: m.index + m[0].length }));

export interface Model {
  slowa(tekst: string): Promise<SlowoModelu[]>;
  tokeny(tekst: string): number;
}

const json = (plik: string) => JSON.parse(readFileSync(plik, 'utf8')) as object;

export async function wczytajModel(katalog: string): Promise<Model> {
  const tokenizer = new Tokenizer(
    json(path.join(katalog, 'tokenizer.json')),
    json(path.join(katalog, 'tokenizer_config.json')),
  );
  const { id2label } = json(path.join(katalog, 'config.json')) as { id2label: Record<string, string> };
  const etykiety = Object.keys(id2label).map((i) => id2label[i]!);
  const grupa = etykiety.map((e) => e.replace(/^[BI]-/, '') as Etykieta);
  const [bPer, iPer] = [etykiety.indexOf('B-PER'), etykiety.indexOf('I-PER')];

  // Panel w Wordzie nie ma izolacji COOP/COEP, więc liczymy na jednym wątku.
  ort.env.wasm.numThreads = 1;
  const sesja = await ort.InferenceSession.create(readFileSync(path.join(katalog, PLIK_MODELU)), {
    executionProviders: ['wasm'],
  });

  const pamiec = new Map<string, number[]>();
  const koduj = (slowo: string) => {
    let ids = pamiec.get(slowo);
    if (!ids) pamiec.set(slowo, (ids = tokenizer.encode(slowo, { add_special_tokens: false }).ids.slice(0, LIMIT)));
    return ids;
  };

  /** Prawdopodobieństwa [token][etykieta] dla jednego okna, bez tokenów <s> i </s>. */
  async function licz(ids: number[]): Promise<Float64Array[]> {
    const wejscie = [0, ...ids, 2];
    const tensor = (w: number[]) => new ort.Tensor('int64', BigInt64Array.from(w, BigInt), [1, w.length]);
    const dane: Record<string, ort.Tensor> = {
      input_ids: tensor(wejscie),
      attention_mask: tensor(wejscie.map(() => 1)),
      token_type_ids: tensor(wejscie.map(() => 0)),
    };
    const wynik = await sesja.run(Object.fromEntries(sesja.inputNames.map((n) => [n, dane[n]!])));
    const logity = wynik[sesja.outputNames[0]!]!.data as Float32Array;
    const n = etykiety.length;
    return ids.map((_, t) => {
      const w = Float64Array.from(logity.subarray((t + 1) * n, (t + 2) * n));
      const max = Math.max(...w);
      const e = w.map((x) => Math.exp(x - max));
      const suma = e.reduce((a, b) => a + b, 0);
      return e.map((x) => x / suma);
    });
  }

  return {
    tokeny: (tekst) => podzielNaSlowa(tekst).reduce((s, x) => s + koduj(tekst.slice(x.start, x.end)).length, 0),
    async slowa(tekst) {
      // Słowo bez tokenów (na przykład sam znak sterujący) nie trafia do modelu.
      const slowa = podzielNaSlowa(tekst)
        .map((s) => ({ ...s, ids: koduj(tekst.slice(s.start, s.end)) }))
        .filter((s) => s.ids.length > 0);
      const okna = podzielNaOkna(slowa.map((s) => s.ids.length), LIMIT, ZAKLADKA);
      const wybrane = najlepszeOkna(okna, slowa.length);
      const out: SlowoModelu[] = [];
      for (const [nr, okno] of okna.entries()) {
        const p = await licz(slowa.slice(okno.od, okno.do).flatMap((s) => s.ids));
        let t = 0;
        for (let i = okno.od; i < okno.do; i++) {
          const s = slowa[i]!;
          const moje = p.slice(t, (t += s.ids.length));
          if (wybrane[i] !== nr) continue;
          const srednie: SlowoModelu['p'] = {};
          for (const w of moje) w.forEach((x, e) => (srednie[grupa[e]!] = (srednie[grupa[e]!] ?? 0) + x / moje.length));
          const najlepsza = moje[0]!.indexOf(Math.max(...moje[0]!));
          out.push({
            start: s.start,
            end: s.end,
            p: srednie,
            osobaMax: Math.max(...moje.map((w) => w[bPer]! + w[iPer]!)),
            poczatek: etykiety[najlepsza]!.startsWith('B-'),
          });
        }
      }
      return out;
    },
  };
}
