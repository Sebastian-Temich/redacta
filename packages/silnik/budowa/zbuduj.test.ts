import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import * as zbudowany from '../../../supabase/functions/_shared/silnik.js';
import * as zrodlo from '../src/index.ts';
import { PLIK, zbudujSilnik } from './zbuduj.ts';

it('plik w supabase/functions/_shared jest aktualny', async () => {
  const wRepo = readFileSync(PLIK, 'utf8');
  expect(wRepo, 'Uruchom: pnpm --filter @redacta/silnik zbuduj').toBe(await zbudujSilnik());
});

it('zbudowany silnik daje ten sam wynik i skrót co źródło', async () => {
  const akapity = ['Gmina ma  prawo kontroli.', 'Audytor'];
  const punkty = [{ id: 'a', waga: 'istotny' as const, frazy: ['prawo kontroli', 'audyt'] }];
  const klucz = Uint8Array.of(1, 2, 3);
  expect(Object.keys(zbudowany).sort()).toEqual(Object.keys(zrodlo).sort());
  expect(zbudowany.sprawdzDokument(akapity, punkty)).toEqual(zrodlo.sprawdzDokument(akapity, punkty));
  expect(await zbudowany.skrotDokumentu(akapity, klucz)).toBe(await zrodlo.skrotDokumentu(akapity, klucz));
});

it('silnik nie importuje niczego i nie używa Worda, sieci ani czasu', () => {
  const kod = readFileSync(PLIK, 'utf8');
  expect(kod).not.toMatch(/\bimport\b|\brequire\s*\(/);
  expect(kod).not.toMatch(/\b(Word|Office|fetch|XMLHttpRequest|WebSocket|Date|performance|setTimeout)\s*[.(]/);
});
