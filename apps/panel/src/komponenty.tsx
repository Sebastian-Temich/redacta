import { Button, type ButtonProps } from '@fluentui/react-components';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { BladZadania } from './sesja/klient.ts';
import { TEKSTY } from './teksty.ts';

/** `true`, gdy panel pokazał już jakiś ekran. Pierwszy nie zabiera fokusu z dokumentu. */
export const PoPierwszymEkranie = createContext<{ current: boolean }>({ current: false });

/**
 * Fokus na elemencie w pasku na dole. Przeglądarka przewinęłaby ekran, chociaż przyklejony pasek już widać, więc
 * panel przewija sam i tylko wtedy, gdy element jest poza oknem (niskie okno bez przyklejonego paska).
 */
export function fokusWPasku(element: HTMLElement | null) {
  if (!element) return;
  element.focus({ preventScroll: true });
  const { top, bottom } = element.getBoundingClientRect();
  if (top < 0 || bottom > window.innerHeight) element.scrollIntoView({ block: 'nearest' });
}

/** Nagłówek ekranu. Po zmianie ekranu dostaje fokus, żeby czytnik od razu go przeczytał, a panel wraca na górę. */
export function Naglowek({ id, children }: { id?: string; children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const poPierwszym = useContext(PoPierwszymEkranie);
  useEffect(() => {
    if (poPierwszym.current) ref.current?.focus({ preventScroll: true });
    // Adres po # nie zmienia przewinięcia, więc po długiej liście logo i „Moje konto” byłyby poza widokiem.
    window.scrollTo(0, 0);
    poPierwszym.current = true;
  }, [poPierwszym]);
  return (
    <h1 id={id} ref={ref} tabIndex={-1}>
      {children}
    </h1>
  );
}

/** „Wróć” nad nagłówkiem. `cel` mówi czytnikowi ekranu, dokąd prowadzi. */
export const Powrot = ({ href, cel }: { href: string; cel: string }) => (
  <a className="powrot" href={href}>
    {TEKSTY.powrot}<span className="ukryty">: {cel}</span>
  </a>
);

/** Pasek na dole ekranu z głównym przyciskiem i komunikatami o jego skutku. Ostatni element w `.ekran`. */
export const Akcje = ({ children }: { children: ReactNode }) => <div className="akcje">{children}</div>;

const WEDLUG_KODU: Record<string, string> = {
  zle_dane: TEKSTY.zleDane,
  niepoprawne_dane: TEKSTY.dane,
  bledny_kod: TEKSTY.kod,
  za_duzo_prob: TEKSTY.limit,
};
/** Kod spoza listy, brak internetu i awaria to dla użytkownika ta sama sytuacja. */
export const trescBledu = (kod: string) => WEDLUG_KODU[kod] ?? TEKSTY.polaczenie;

/** Jedna czynność naraz: drugie kliknięcie przed odpowiedzią nic nie wysyła. */
export function useCzynnosc() {
  const [trwa, ustawTrwa] = useState(false);
  const [blad, ustawBlad] = useState<string>();
  const wToku = useRef(false);
  const wykonaj = useCallback(async (praca: () => Promise<void>) => {
    if (wToku.current) return;
    wToku.current = true;
    ustawTrwa(true);
    ustawBlad(undefined);
    try {
      await praca();
    } catch (b) {
      ustawBlad(b instanceof BladZadania ? b.kod : '');
    } finally {
      wToku.current = false;
      ustawTrwa(false);
    }
  }, []);
  return { trwa, blad, ustawBlad, wykonaj };
}

/** Przycisk, który w trakcie pracy zostaje w kolejności fokusu. */
export function Przycisk({ trwa, wTrakcie, disabledFocusable, children, ...reszta }: ButtonProps & {
  trwa: boolean; wTrakcie?: string; ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <Button {...(reszta as object)} disabledFocusable={trwa || Boolean(disabledFocusable)}>
      {trwa && wTrakcie ? wTrakcie : children}
    </Button>
  );
}

/** Obszar komunikatu jest na stronie od początku, inaczej część czytników nie zauważy treści. */
export const Alert = ({ id, children }: { id?: string; children: ReactNode }) => (
  <p id={id} role="alert" className="blad">
    {children}
  </p>
);
