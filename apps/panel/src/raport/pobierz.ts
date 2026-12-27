/** Zapisuje plik z pamięci panelu w pobranych. Przeglądarka nie mówi, czy pobranie doszło do skutku. */
export function pobierzPlik(plik: Blob, nazwa: string) {
  const adres = URL.createObjectURL(plik);
  const odnosnik = document.createElement('a');
  odnosnik.href = adres;
  odnosnik.download = nazwa;
  document.body.append(odnosnik);
  try {
    odnosnik.click();
  } catch (blad) {
    URL.revokeObjectURL(adres);
    throw blad;
  } finally {
    odnosnik.remove();
  }
  // Przeglądarka czyta plik już po kliknięciu, więc wcześniejsze zwolnienie adresu przerwałoby pobranie.
  setTimeout(() => URL.revokeObjectURL(adres), 60_000);
}
