import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { czytajUstawienia, REPO, srodowiskoBudowania } from './ustawienia.ts';

const czytaj = (plik: string) => readFileSync(path.join(REPO, plik), 'utf8');

describe('ustawienia serwera', () => {
  it('pnpm dev i pnpm podglad nie włączają trybu sieci', () => {
    const { scripts } = JSON.parse(czytaj('package.json')) as { scripts: Record<string, string> };
    for (const nazwa of ['dev', 'podglad']) {
      const argumenty = scripts[nazwa]?.split(' ').slice(2) ?? [];
      const u = czytajUstawienia(argumenty, { REDACTA_NAZWA_SIECI: 'imac' }, 'imac.local');
      expect(u).toMatchObject({ siec: false, nazwa: 'localhost', port: 3443 });
    }
  });

  it('pnpm dev:siec włącza sieć pod NAZWA.local i podaje tylko zbudowane pliki', () => {
    const { scripts } = JSON.parse(czytaj('package.json')) as { scripts: Record<string, string> };
    const argumenty = scripts['dev:siec']?.split(' ').slice(2) ?? [];
    const u = czytajUstawienia(argumenty, {}, 'iMac-ISKT.local');
    expect(u).toMatchObject({ siec: true, zbudowane: true, nazwa: 'imac-iskt.local' });
    expect(czytajUstawienia(['--siec'], {}, 'imac.dom.lan').nazwa).toBe('imac.local');
    expect(czytajUstawienia(['--siec'], { REDACTA_NAZWA_SIECI: 'inny' }).nazwa).toBe('inny.local');
  });

  it('ekran Próba budują tylko pnpm proba (localhost) i pnpm proba:siec (NAZWA.local)', () => {
    const { scripts } = JSON.parse(czytaj('package.json')) as { scripts: Record<string, string> };
    const dla = (nazwa: string) => czytajUstawienia(scripts[nazwa]?.split(' ').slice(2) ?? [], {}, 'imac.local');
    expect(dla('proba')).toMatchObject({ proba: true, zbudowane: true, siec: false, nazwa: 'localhost' });
    expect(dla('proba:siec')).toMatchObject({ proba: true, zbudowane: true, siec: true, nazwa: 'imac.local' });
    for (const nazwa of ['proba', 'proba:siec']) {
      expect(srodowiskoBudowania(dla(nazwa), { PATH: '/bin' })).toEqual({ PATH: '/bin', REDACTA_PROBA: '1' });
    }
    // Zmienna z powłoki albo .env.local nie włącza ekranu w trybie sieci do pokazów.
    expect(srodowiskoBudowania(dla('dev:siec'), { REDACTA_PROBA: '1' }).REDACTA_PROBA).toBe('');
  });

  it('odrzuca niepoprawny port', () => {
    expect(() => czytajUstawienia(['--port', 'abc'], {})).toThrow('port');
  });
});

describe('konfiguracja repo', () => {
  it('wszystkie porty Supabase są z bloku 55621-55629 i się nie powtarzają', () => {
    const toml = czytaj('supabase/config.toml');
    const porty = [...toml.matchAll(/^\s*(\w*port)\s*=\s*(\d+)/gm)].map((m) => [m[1], Number(m[2])] as const);
    const nazwy = porty.map(([n]) => n);
    expect(nazwy).toEqual(expect.arrayContaining(['port', 'shadow_port', 'inspector_port']));
    // api, db, shadow, pooler, studio, poczta, inspector, analytics: brak wpisu to port domyślny CLI.
    expect(porty).toHaveLength(8);
    for (const [, p] of porty) {
      expect(p).toBeGreaterThanOrEqual(55621);
      expect(p).toBeLessThanOrEqual(55629);
    }
    expect(new Set(porty.map(([, p]) => p)).size).toBe(porty.length);
  });

  it('.env.example ma nazwy zmiennych planu bez wartości', () => {
    const wiersze = czytaj('.env.example')
      .split('\n')
      .filter((w) => w && !w.startsWith('#'));
    for (const w of wiersze) expect(w).toMatch(/^[A-Z][A-Z0-9_]*=$/);
    const nazwy = wiersze.map((w) => w.slice(0, -1));
    expect(nazwy).toEqual(
      expect.arrayContaining([
        'SUPABASE_URL',
        'SUPABASE_ANON_KEY',
        'SUPABASE_SERVICE_ROLE_KEY',
        'REDACTA_PORT',
        'REDACTA_NAZWA_SIECI',
        'REDACTA_CERT_DIR',
        'REDACTA_DANE_DIR',
        'REDACTA_ADRES_ISKT',
        'SMTP_HOST',
        'SENTRY_DSN',
      ]),
    );
  });

  it('funkcja API używa tej samej wersji Hono co testy', () => {
    const deno = JSON.parse(czytaj('supabase/functions/api/deno.json')) as { imports: Record<string, string> };
    const pakiet = JSON.parse(czytaj('package.json')) as { devDependencies: Record<string, string> };
    expect(deno.imports.hono).toBe(`npm:hono@${pakiet.devDependencies.hono}`);
  });
});
