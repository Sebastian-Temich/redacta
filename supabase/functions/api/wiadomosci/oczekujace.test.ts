import { expect, it } from 'vitest';
import { wiadomoscODostepie } from './oczekujace.ts';

it('W-23: „Masz dostęp do Redacty” ma nazwę organizacji i odnośnik do konta, a nazwa nie wstawia HTML', () => {
  const w = wiadomoscODostepie({
    email: 'osoba@example.com', organizacja: 'Firma <b>A</b> & B', adresAplikacji: 'https://redacta.test',
  });
  expect(w).toMatchObject({ do: 'osoba@example.com', temat: 'Masz dostęp do Redacty' });
  expect(w.tekst).toContain('Firma <b>A</b> & B daje Ci dostęp do Redacty.');
  expect(w.tekst).toContain('Otwórz swoje konto: https://redacta.test/konto');
  expect(w.html).toContain('Firma &lt;b&gt;A&lt;/b&gt; &amp; B');
  expect(w.html).not.toContain('<b>');
});
