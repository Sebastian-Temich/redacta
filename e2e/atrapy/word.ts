import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { umowaPrzykladowa } from '../../apps/panel/src/ekrany/proba/umowa.ts';
import { akapityPakietu } from '../../apps/panel/src/word/pakiet.ts';

const ATRAPA = readFileSync(path.join(import.meta.dirname, 'office.js'), 'utf8');

/** Podstawia atrapę Office.js z otwartą umową przykładową zamiast skryptu z serwera Microsoftu. */
export async function otworzWAtrapieWorda(page: Page, ustawienia: Record<string, unknown> = {}) {
  const pakiet = umowaPrzykladowa();
  const stan = {
    akapity: akapityPakietu(pakiet),
    pakiet: Buffer.from(pakiet).toString('base64'),
    ...ustawienia,
  };
  await page.route('https://appsforoffice.microsoft.com/**', (trasa) =>
    trasa.fulfill({
      contentType: 'text/javascript; charset=utf-8',
      body: `globalThis.atrapaWorda = ${JSON.stringify(stan)};\n${ATRAPA}`,
    }),
  );
}
