/** Kontrola modelu przed startem i podział na słowa. Bez prawdziwego modelu. */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { PLIKI_MODELU, podzielNaSlowa, sprawdzModel } from './model.ts';

let katalog: string;
beforeEach(() => {
  katalog = mkdtempSync(path.join(tmpdir(), 'model-'));
});
afterEach(() => rmSync(katalog, { recursive: true }));

test('brak modelu: błąd mówi, czego brakuje i skąd to wziąć', async () => {
  await expect(sprawdzModel(katalog)).rejects.toThrow(/Brak modelu.*model_quantized\.onnx.*lexedit\/herbert-polish-legal-ner/);
});

test('inny skrót pliku modelu zatrzymuje pomiar, zgodny przechodzi', async () => {
  mkdirSync(path.join(katalog, 'onnx'));
  for (const p of PLIKI_MODELU) writeFileSync(path.join(katalog, p), 'abc');
  await expect(sprawdzModel(katalog)).rejects.toThrow(/inny skrót/);
  // sha256("abc")
  await sprawdzModel(katalog, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('słowa jak w BertPreTokenizer: interpunkcja osobno, pozycje w tekście', () => {
  const t = 'Nowak-Lis, tel.\n+48';
  expect(podzielNaSlowa(t).map((s) => t.slice(s.start, s.end))).toEqual(['Nowak', '-', 'Lis', ',', 'tel', '.', '+', '48']);
});
