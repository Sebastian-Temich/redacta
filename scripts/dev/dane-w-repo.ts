/**
 * Publiczne repo nie może mieć kluczy, certyfikatów, prawdziwej listy ani umów testowych właściciela
 * (W-14/K3, ADR-004). Sekrety w treści szuka gitleaks; tu pilnujemy plików z danymi.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { REPO } from './ustawienia.ts';

const KLUCZE = new Set(
  ['.pem', '.key', '.crt', '.cer', '.der', '.p12', '.pfx', '.p7b', '.jks', '.keystore', '.mobileconfig'],
);
const DOKUMENTY = new Set(
  ['.doc', '.docx', '.docm', '.dotx', '.odt', '.rtf', '.pdf', '.xls', '.xlsx', '.ods', '.pages', '.zip'],
);
const DANE = new Set(['.json', '.jsonl', '.yaml', '.yml', '.csv', '.tsv', '.txt', '.sql', '.xml', '.md', '.html']);

// Znacznik jest wymagany w całym repo. To jedyne wyjątki: konfiguracja, kod i znane dokumenty procesu.
const NIE_DANE = [
  /(^|\/)(package|deno|tsconfig(\.[\w-]+)?)\.json$/,
  /^pnpm-(lock|workspace)\.yaml$/,
  /^\.github\/(workflows|ISSUE_TEMPLATE)\/[\w-]+\.yml$/,
  /^\.claude\/roles\/[\w-]+\/settings\.json$/,
  /(^|\/)README\.md$/,
  /^[\w-]+\.md$/,
  /^\.github\/[\w-]+\.md$/,
  /^docs\/.+\.md$/,
  /^scripts\/tests\/dane\/docs\/.+\.md$/,
  /^docs\/06-zadania\/zadania\.yaml$/,
  /^docs\/00-intake\/zrodla\/makiety\/(\w+\.dc\.html|canvas\.json)$/,
  /^docs\/00-intake\/zrodla\/sciezka-uzytkownika\.html$/,
  /^apps\/[\w-]+\/index\.html$/,
  /^apps\/panel\/manifest\/[\w-]+\.xml$/,
  /^supabase\/migrations\/\d{14}_[\w-]+\.sql$/,
  /^supabase\/tests\/[\w/-]+\.sql$/,
  /^supabase\/templates\/[\w-]+\.html$/,
];

const NAGLOWEK_PEM = new RegExp(`-----${'BEGIN'} [A-Z0-9 ]*(PRIVATE KEY|CERTIFICATE)`);
const ZNACZNIK = /przyk[łl]adow/i;

/** Zwraca powód, dla którego plik nie może być w repo, albo undefined. */
export function powodOdmowy(plik: string, czytaj: () => string): string | undefined {
  const rozszerzenie = path.extname(plik).toLowerCase();
  if (KLUCZE.has(rozszerzenie)) return 'klucz albo certyfikat';
  if (DOKUMENTY.has(rozszerzenie)) {
    return /przyklad/i.test(path.basename(plik)) ? undefined : 'dokument bez „przyklad” w nazwie pliku';
  }
  const tresc = czytaj();
  if (NAGLOWEK_PEM.test(tresc)) return 'klucz albo certyfikat w treści';
  const wymagaZnacznika = DANE.has(rozszerzenie) && !NIE_DANE.some((wzor) => wzor.test(plik));
  if (wymagaZnacznika && !ZNACZNIK.test(tresc)) return 'dane bez oznaczenia, że są przykładowe';
  return undefined;
}

/** Sprawdza pliki śledzone i nowe, bez ignorowanych. Zwraca odmowy w postaci „plik: powód”. */
export function sprawdzRepo(): { pliki: string[]; odmowy: string[] } {
  const pliki = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: REPO,
    encoding: 'utf8',
  })
    .split('\0')
    .filter((p) => p && existsSync(path.join(REPO, p)));
  const odmowy = pliki.flatMap((p) => {
    const powod = powodOdmowy(p, () => readFileSync(path.join(REPO, p), 'utf8'));
    return powod ? [`${p}: ${powod}`] : [];
  });
  return { pliki, odmowy };
}

// Bez zależności z npm: CI uruchamia ten plik w jobie check-dod przed instalacją pakietów.
if (import.meta.main) {
  const { pliki, odmowy } = sprawdzRepo();
  for (const o of odmowy) console.error(`BŁĄD: ${o}`);
  if (odmowy.length > 0) process.exit(1);
  console.log(`Dane w repo: OK (${pliki.length} plików)`);
}
