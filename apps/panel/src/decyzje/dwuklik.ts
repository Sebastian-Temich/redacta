import { useEffect } from 'react';

/**
 * Dwuklik w przycisk decyzji działa jak jedno kliknięcie. Widok zmienia się już po pierwszym, więc drugie
 * trafiłoby w „Cofnij” albo w puste tło pod krótszą sekcją, a przeglądarka zdjęłaby fokus z komunikatu.
 * Nasłuch jest na całej stronie, bo drugie kliknięcie bywa poza sekcją. Dwuklik zaczęty gdzie indziej działa zwykle.
 */
export function useDwuklikJakKlikniecie() {
  useEffect(() => {
    let zPrzycisku = false;
    const nacisniecie = (e: MouseEvent) => {
      if (e.detail < 2) zPrzycisku = e.target instanceof Element && e.target.closest('.decyzja :is(button, a)') !== null;
      else if (zPrzycisku) e.preventDefault();
    };
    const klikniecie = (e: MouseEvent) => {
      if (e.detail < 2 || !zPrzycisku) return;
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener('mousedown', nacisniecie, true);
    document.addEventListener('click', klikniecie, true);
    return () => {
      document.removeEventListener('mousedown', nacisniecie, true);
      document.removeEventListener('click', klikniecie, true);
    };
  }, []);
}
