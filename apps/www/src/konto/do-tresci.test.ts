// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { uruchomDoTresci } from './do-tresci.ts';

it('„Przejdź do treści” przenosi fokus, a token z linku zostaje w adresie', () => {
  document.body.innerHTML = `<a class="do-tresci" href="#tresc">Przejdź do treści</a><main id="tresc" tabindex="-1"></main>`;
  uruchomDoTresci();
  for (const token of ['#token=abc', '#zaproszenie=abc']) {
    location.hash = token;
    const klik = new MouseEvent('click', { bubbles: true, cancelable: true });
    document.querySelector('a')!.dispatchEvent(klik);
    // Bez preventDefault przeglądarka wpisałaby do adresu #tresc.
    expect(klik.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(document.querySelector('main'));
    expect(location.hash).toBe(token);
    document.querySelector('a')!.focus();
  }
});
