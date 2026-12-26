import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { powodOdmowy } from './dane-w-repo.ts';
import { REPO } from './ustawienia.ts';

describe('W-14/K3: dane w publicznym repo', () => {
  it('repo nie ma kluczy, certyfikatów ani nieoznaczonych list i umów', () => {
    // Pliki śledzone i nowe, bez ignorowanych.
    const pliki = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
      cwd: REPO,
      encoding: 'utf8',
    })
      .split('\0')
      .filter((p) => p && existsSync(path.join(REPO, p)));
    expect(pliki).toContain('package.json');
    const odmowy = pliki.flatMap((p) => {
      const powod = powodOdmowy(p, () => readFileSync(path.join(REPO, p), 'utf8'));
      return powod ? [`${p}: ${powod}`] : [];
    });
    expect(odmowy).toEqual([]);
  });

  const pem = (rodzaj: string) => `-----${'BEGIN'} ${rodzaj}-----\nAAAA`;

  it.each([
    ['certs/serwer.key', ''],
    ['docs/redacta-ca.crt', ''],
    ['scripts/dev/x.ts', pem('RSA PRIVATE KEY')],
    ['docs/notatka.md', pem('CERTIFICATE')],
    ['e2e/dane/umowa-klienta.docx', ''],
    ['docs/umowa.pdf', ''],
    ['packages/silnik/dane/lista.json', '{"punkty":[]}'],
    ['supabase/seed.sql', "insert into listy values ('x');"],
    ['scripts/dane/listy.yaml', 'punkty: []'],
    ['apps/panel/src/umowa.txt', 'Umowa powierzenia'],
  ])('odrzuca %s', (plik, tresc) => {
    expect(powodOdmowy(plik, () => tresc)).toBeDefined();
  });

  it.each([
    ['e2e/dane/umowa-przyklad-1.docx', ''],
    ['packages/silnik/dane/lista.json', '{"opis":"Lista przykładowa"}'],
    ['supabase/seed.sql', '-- Dane przykładowe\nselect 1;'],
    ['apps/panel/package.json', '{}'],
    ['docs/plan.md', 'Plan'],
  ])('dopuszcza %s', (plik, tresc) => {
    expect(powodOdmowy(plik, () => tresc)).toBeUndefined();
  });
});
