import { Button } from '@fluentui/react-components';
import { useEffect } from 'react';
import { Akcje, Naglowek, Powrot } from '../../komponenty.tsx';
import { useSesja } from '../../sesja/kontekst.ts';
import { useSprawdzenie } from '../../sprawdzenie/kontekst.tsx';
import { TEKSTY_KONCA } from './teksty.ts';

/** Koniec demo po próbie ponad limit (W-22/K5). Ostatni wynik, decyzje i raport działają dalej (R6). */
export function KoniecDemo() {
  const { etap } = useSesja();
  const { biezace } = useSprawdzenie();
  const demo = etap.etap === 'dostep' ? etap.demo : undefined;
  const wykorzystane = demo !== undefined && demo.wykorzystane >= demo.limit;
  // Wolne sprawdzenia albo dostęp organizacji, także nadany, gdy ten ekran jest otwarty.
  useEffect(() => {
    if (!wykorzystane) window.location.hash = '/';
  }, [wykorzystane]);
  if (!wykorzystane) return null;
  return (
    <div className="ekran">
      {!biezace && <Powrot href="#/" cel={TEKSTY_KONCA.start} />}
      <Naglowek>{TEKSTY_KONCA.tytul(demo)}</Naglowek>
      <p>{TEKSTY_KONCA.opis}</p>
      <section aria-labelledby="co-dalej">
        <h2 id="co-dalej">{TEKSTY_KONCA.coDalej}</h2>
        <p>{TEKSTY_KONCA.wPrzygotowaniu}</p>
      </section>
      {biezace && (
        <Akcje>
          <Button as="a" appearance="primary" href="#/wyniki">{TEKSTY_KONCA.wyniki}</Button>
        </Akcje>
      )}
    </div>
  );
}
