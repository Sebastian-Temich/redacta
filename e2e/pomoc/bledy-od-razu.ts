import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter';

/**
 * Treść błędu w logu zaraz po czerwonym teście. Raporter `list` pokazuje ją dopiero w podsumowaniu, którego nie ma,
 * gdy limit czasu przerwie cały zestaw (#68).
 */
export default class BledyOdRazu implements Reporter {
  onTestEnd(test: TestCase, wynik: TestResult) {
    if (wynik.status === test.expectedStatus || wynik.status === 'skipped') return;
    const bledy = wynik.errors.map((b) => [b.stack ?? b.message ?? b.value, b.snippet].filter(Boolean).join('\n\n'));
    console.log(`\nBłąd: ${test.titlePath().filter(Boolean).join(' › ')} (${wynik.status})\n${bledy.join('\n\n')}\n`);
  }

  printsToStdio() {
    return false;
  }
}
