import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { powodOdmowy, sprawdzRepo } from './dane-w-repo.ts';
import { REPO } from './ustawienia.ts';

describe('W-14/K3: dane w publicznym repo', () => {
  it('repo nie ma kluczy, certyfikatów ani nieoznaczonych list i umów', () => {
    const { pliki, odmowy } = sprawdzRepo();
    expect(pliki).toContain('package.json');
    expect(odmowy).toEqual([]);
  });

  it('kontrola działa w CI przy każdym PR, także z samą dokumentacją', () => {
    const ci = readFileSync(path.join(REPO, '.github/workflows/ci.yml'), 'utf8');
    // check-dod nie ma warunku zakresu zmian; pozostałe joby z testami go mają.
    const job = /\n {2}check-dod:\n([\s\S]*?)\n {2}[\w-]+:\n/.exec(ci)?.[1] ?? '';
    expect(job).not.toMatch(/^ {4}(if|needs):/m);
    const krok = job.split(/\n {6}- /).find((k) => k.includes('run: node scripts/dev/dane-w-repo.ts'));
    expect(krok).toBeDefined();
    expect(krok).not.toMatch(/^\s*(if|continue-on-error):/m);
  });

  const pem =(rodzaj: string) => `-----${'BEGIN'} ${rodzaj}-----\nAAAA`;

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
    ['lista.json', '{"punkty":[]}'],
    ['dane/lista.csv', 'punkt;podstawa'],
    ['docs/lista.csv', 'punkt;podstawa'],
    ['docs/umowa.txt', 'Umowa powierzenia'],
    ['docs/06-zadania/lista.yaml', 'punkty: []'],
    ['docs/00-intake/zrodla/makiety/umowa.html', '<p>Umowa powierzenia</p>'],
    ['.github/lista.yml', 'punkty: []'],
    ['.claude/lista.json', '{"punkty":[]}'],
    ['dane/umowa.md', 'Umowa powierzenia'],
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
