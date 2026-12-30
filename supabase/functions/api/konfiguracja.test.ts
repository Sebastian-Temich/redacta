import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { kluczHmac } from './srodowisko.ts';

const czytaj = (plik: string) => readFileSync(new URL(`../../../${plik}`, import.meta.url), 'utf8');

/** Pola jednej sekcji config.toml. Wystarcza dla prostych par nazwa = wartość. */
function sekcja(nazwa: string): Record<string, string> {
  const [, reszta = ''] = czytaj('supabase/config.toml').split(`\n[${nazwa}]\n`);
  const tresc = reszta.split(/\n\[/)[0]!;
  return Object.fromEntries([...tresc.matchAll(/^(\w+) = (.+)$/gm)].map((m) => [m[1], m[2]!.replace(/^"|"$/g, '')]));
}

describe('config.toml', () => {
  it('hasło od 12 znaków, kod z 6 cyfr, link ważny godzinę, sesja 30 dni', () => {
    expect(sekcja('auth')).toMatchObject({ minimum_password_length: '12' });
    // Kod działa 15 minut: sprawdza to potwierdzKodKonta (trasy/sesja.test.ts, „kod z rejestracji”).
    expect(sekcja('auth.email')).toMatchObject({ otp_length: '6', otp_expiry: '3600', enable_confirmations: 'true' });
    expect(sekcja('auth.sessions')).toEqual({ timebox: '720h' });
  });

  it('TOTP jest włączone', () => {
    expect(sekcja('auth.mfa.totp')).toEqual({ enroll_enabled: 'true', verify_enabled: 'true' });
  });

  it('klucz HMAC trafia do funkcji ze zmiennej, a w repo nie ma wartości', () => {
    expect(sekcja('edge_runtime.secrets')).toEqual({ REDACTA_KLUCZ_HMAC: 'env(REDACTA_KLUCZ_HMAC)' });
    expect(czytaj('.env.example')).toMatch(/^REDACTA_KLUCZ_HMAC=$/m);
    expect(kluczHmac('a1'.repeat(32))).toEqual({ kluczHmac: 'a1'.repeat(32) });
    for (const zly of [undefined, '', 'env(REDACTA_KLUCZ_HMAC)', 'krotki']) expect(kluczHmac(zly)).toEqual({});
  });

  it.each([
    ['confirmation', '{{ .Token }}'],
    ['magic_link', '{{ .Token }}'],
    ['recovery', '{{ .TokenHash }}'],
    ['invite', '{{ .TokenHash }}'],
  ])('szablon %s jest po polsku i zawiera %s', (nazwa, pole) => {
    const { subject, content_path } = sekcja(`auth.email.template.${nazwa}`);
    expect(subject).toMatch(/Reda[ck]/);
    const tresc = czytaj(content_path!);
    expect(tresc).toContain('<html lang="pl">');
    expect(tresc).toContain(pole);
  });
});

it('seed ma tylko adresy z zastrzeżonej domeny .example i nie zakłada kont', () => {
  const seed = czytaj('supabase/seed.sql');
  const adresy = seed.match(/[\w.+-]+@[\w.-]+/g) ?? [];
  expect(adresy.length).toBeGreaterThan(0);
  for (const a of adresy) expect(a).toMatch(/\.example$/);
  expect(seed).not.toMatch(/insert into auth\./i);
});
