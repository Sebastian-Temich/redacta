import { expect, it, vi } from 'vitest';
import { uruchomZgloszenia, usunTresc } from './zgloszenia.ts';

it.each([undefined, '', '  '])('Sentry jest wyłączone przy pustym DSN (%j) i nie jest pobierane', async (dsn) => {
  const zaladuj = vi.fn();
  expect(await uruchomZgloszenia(dsn, zaladuj)).toBe(false);
  expect(zaladuj).not.toHaveBeenCalled();
});

it('z DSN włącza się raz, z filtrem treści', async () => {
  const init = vi.fn();
  expect(await uruchomZgloszenia('https://klucz@example.com/1', async () => ({ init }))).toBe(true);
  expect(init).toHaveBeenCalledWith(expect.objectContaining({ maxBreadcrumbs: 0, beforeSend: usunTresc }));
});

it('zgłoszenie nie zawiera komunikatu, adresu strony ani zmiennych', () => {
  const wynik = usunTresc({
    type: undefined,
    message: 'TAJNE',
    request: { url: 'https://localhost/TAJNE' },
    extra: { a: 'TAJNE' },
    user: { email: 'TAJNE' },
    breadcrumbs: [{ message: 'TAJNE' }],
    exception: {
      values: [
        { type: 'TypeError', value: 'TAJNE', stacktrace: { frames: [{ function: 'f', lineno: 3, vars: { a: 'TAJNE' } }] } },
      ],
    },
  });
  expect(JSON.stringify(wynik)).not.toContain('TAJNE');
  expect(wynik.exception?.values?.[0]).toMatchObject({ type: 'TypeError', stacktrace: { frames: [{ lineno: 3 }] } });
});
