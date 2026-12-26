/** `pnpm proba:umowa`: odtwarza plik umowy przykładowej w docs/. */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { umowaPrzykladowa } from './umowa.ts';

const plik = path.resolve(
  import.meta.dirname,
  '../../../../..',
  'docs/07-realizacja/przyklad-umowa-60-stron.docx',
);
writeFileSync(plik, umowaPrzykladowa());
console.log(`Zapisano: ${plik}`);
