import { rmSync } from 'node:fs';
import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import { czytnikPomiarow, ostrzezenia, raportWolnych, ZMIENNA_PLIKU } from '../../scripts/dev/pomiar-api.ts';

/**
 * #108: po czerwonym teście czasy wolnych zapytań do API z logami bramki i funkcji, po zielonym samo ostrzeżenie.
 * Pomiary zapisuje serwer deweloperski (scripts/dev/pomiar-api.ts), więc testy ich nie zbierają.
 */
export default class WolneZapytania implements Reporter {
  private readonly plik = process.env[ZMIENNA_PLIKU];
  private readonly nowe = this.plik ? czytnikPomiarow(this.plik) : undefined;
  private readonly raport: typeof raportWolnych;

  /** Playwright podaje tu opcje reportera, a test jednostkowy atrapę raportu. */
  constructor({ raport = raportWolnych }: { raport?: typeof raportWolnych } = {}) {
    this.raport = raport;
  }

  onTestEnd(test: TestCase, wynik: TestResult) {
    if (!this.nowe || wynik.status === 'skipped') return;
    const pomiary = this.nowe();
    // Nowa linia na początku: raporter `list` zostawia kursor za wierszem testu.
    if (wynik.status === test.expectedStatus) for (const w of ostrzezenia(pomiary)) console.log(`\n${w}`);
    else console.log(`\n${this.raport(pomiary)}`);
  }

  onEnd() {
    // Zapytania skończone po ostatnim teście.
    for (const w of ostrzezenia(this.nowe?.() ?? [])) console.log(w);
    if (this.plik) rmSync(this.plik, { force: true });
  }

  printsToStdio() {
    return false;
  }
}
