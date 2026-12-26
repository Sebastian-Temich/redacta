/**
 * Publiczne repo nie może mieć kluczy, certyfikatów, prawdziwej listy ani umów testowych właściciela
 * (W-14/K3, ADR-004). Sekrety w treści szuka gitleaks; tu pilnujemy plików z danymi.
 */
import path from 'node:path';

const KLUCZE = new Set(
  ['.pem', '.key', '.crt', '.cer', '.der', '.p12', '.pfx', '.p7b', '.jks', '.keystore', '.mobileconfig'],
);
const DOKUMENTY = new Set(
  ['.doc', '.docx', '.docm', '.dotx', '.odt', '.rtf', '.pdf', '.xls', '.xlsx', '.ods', '.pages', '.zip'],
);
const DANE = new Set(['.json', '.jsonl', '.yaml', '.yml', '.csv', '.tsv', '.txt', '.sql', '.xml', '.md', '.html']);

// Kod aplikacji i narzędzi. Dokumentacja (docs/) i pliki szablonu procesu są poza tą regułą.
const KATALOGI_KODU = ['apps/', 'packages/', 'supabase/', 'e2e/', 'scripts/dane/', 'scripts/dev/'];
const NIE_DANE = [
  /(^|\/)(package|deno|tsconfig(\.[\w-]+)?)\.json$/,
  /(^|\/)README\.md$/,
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
  const wymagaZnacznika =
    DANE.has(rozszerzenie) &&
    KATALOGI_KODU.some((k) => plik.startsWith(k)) &&
    !NIE_DANE.some((wzor) => wzor.test(plik));
  if (wymagaZnacznika && !ZNACZNIK.test(tresc)) return 'dane bez oznaczenia, że są przykładowe';
  return undefined;
}
