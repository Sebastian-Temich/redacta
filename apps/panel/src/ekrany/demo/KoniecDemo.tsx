import { Button } from '@fluentui/react-components';
import { SCIEZKI_ZAPISOW, type MojZapis, type NowyMojZapis } from '@redacta/kontrakt';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Akcje, Alert, fokusWPasku, Naglowek, Powrot, Przycisk, trescBledu, useCzynnosc } from '../../komponenty.tsx';
import { useSesja } from '../../sesja/kontekst.ts';
import { useSprawdzenie } from '../../sprawdzenie/kontekst.tsx';
import { TEKSTY_KONCA } from './teksty.ts';

/** „Powiadom mnie”, a po zapisie „Napiszemy na” i adres konta (W-24/K6). Wypisać się można na koncie i linkiem. */
function Powiadom({ email }: { email: string }) {
  const { sesja } = useSesja();
  const { trwa, blad, wykonaj } = useCzynnosc();
  const [zapisany, ustawZapisany] = useState(false);
  const wynik = useRef<HTMLParagraphElement>(null);
  const poKliknieciu = useRef(false);
  useEffect(() => {
    let aktualny = true;
    // Bez odpowiedzi zostaje przycisk: ponowny zapis niczego nie zmienia i nie wysyła drugiej wiadomości.
    sesja.zadanie<MojZapis>('GET', SCIEZKI_ZAPISOW.moje).then(
      (z) => aktualny && ustawZapisany((byl) => byl || z.zapisany),
      () => {},
    );
    return () => {
      aktualny = false;
    };
  }, [sesja]);
  // Kliknięty przycisk zniknął, więc fokus przechodzi na wynik w tej samej chwili, zanim ekran się narysuje.
  useLayoutEffect(() => {
    if (zapisany && poKliknieciu.current) fokusWPasku(wynik.current);
  }, [zapisany]);
  const zapisz = () =>
    void wykonaj(async () => {
      // Przed wysłaniem: odczyt z otwarcia ekranu może wrócić z tym zapisem wcześniej niż ta odpowiedź.
      poKliknieciu.current = true;
      const z = await sesja.zadanie<MojZapis>('POST', SCIEZKI_ZAPISOW.moje, { strona: 'word' } satisfies NowyMojZapis);
      ustawZapisany(z.zapisany);
    });
  return (
    <>
      <Alert>{blad === undefined ? null : trescBledu(blad)}</Alert>
      <p ref={wynik} role="status" tabIndex={-1}>{zapisany && TEKSTY_KONCA.napiszemy(email)}</p>
      {!zapisany && (
        <Przycisk appearance="primary" trwa={trwa} wTrakcie={TEKSTY_KONCA.zapisujemy} onClick={zapisz}>
          {TEKSTY_KONCA.powiadom}
        </Przycisk>
      )}
    </>
  );
}

/** Koniec demo po próbie ponad limit (W-22/K5). Ostatni wynik, decyzje i raport działają dalej (R6). */
export function KoniecDemo() {
  const { etap } = useSesja();
  const { wynik } = useSprawdzenie();
  const demo = etap.etap === 'dostep' ? etap.demo : undefined;
  const wykorzystane = demo !== undefined && demo.wykorzystane >= demo.limit;
  // Wolne sprawdzenia albo dostęp organizacji, także nadany, gdy ten ekran jest otwarty.
  useEffect(() => {
    if (!wykorzystane) window.location.hash = '/';
  }, [wykorzystane]);
  if (!wykorzystane || etap.etap !== 'dostep') return null;
  return (
    <div className="ekran">
      {!wynik && <Powrot href="#/" cel={TEKSTY_KONCA.start} />}
      <Naglowek>{TEKSTY_KONCA.tytul(demo)}</Naglowek>
      <p>{TEKSTY_KONCA.opis}</p>
      <section aria-labelledby="co-dalej">
        <h2 id="co-dalej">{TEKSTY_KONCA.coDalej}</h2>
        <p>{TEKSTY_KONCA.wPrzygotowaniu}</p>
      </section>
      <Akcje>
        <Powiadom email={etap.email} />
        {wynik && <Button as="a" href="#/wyniki">{TEKSTY_KONCA.wyniki}</Button>}
      </Akcje>
    </div>
  );
}
