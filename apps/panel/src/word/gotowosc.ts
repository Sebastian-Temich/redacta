/**
 * Zgłasza Wordowi, że panel się uruchomił; bez tego Word pokazuje błąd dodatku. Poza Wordem albo bez
 * internetu Office.js nie ma i panel działa dalej. Wszystkie wywołania Worda są w tym katalogu (ADR-005).
 */
export async function zglosGotowosc(): Promise<void> {
  if (typeof Office === 'undefined') return;
  await Office.onReady();
}
