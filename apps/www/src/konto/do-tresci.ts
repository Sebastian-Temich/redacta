/**
 * „Przejdź do treści” bez zmiany adresu: linki z wiadomości mają po # token, który musi przetrwać odświeżenie strony.
 * Bez JavaScriptu działa samo `href="#tresc"`.
 */
export function uruchomDoTresci() {
  document.querySelector('.do-tresci')!.addEventListener('click', (e) => {
    e.preventDefault();
    document.querySelector<HTMLElement>('#tresc')!.focus();
  });
}
