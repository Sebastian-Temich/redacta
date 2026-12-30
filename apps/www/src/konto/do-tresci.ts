/**
 * „Przejdź do treści” bez zmiany adresu: linki z wiadomości mają po # token, który musi przetrwać odświeżenie strony.
 * Bez JavaScriptu działa samo `href="#tresc"`.
 */
export function uruchomDoTresci() {
  document.querySelector('a[href="#tresc"]')!.addEventListener('click', (e) => {
    e.preventDefault();
    document.querySelector<HTMLElement>('#tresc')!.focus();
  });
}
