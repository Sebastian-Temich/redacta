import type { StanPunktu } from '@redacta/kontrakt';
import { Button } from '@fluentui/react-components';
import type { ReactNode } from 'react';
import { BLEDY_DECYZJI, opisDecyzji, TEKSTY_DECYZJI } from '../../decyzje/teksty.ts';
import { Akcje, Alert, Naglowek, Powrot, Przycisk } from '../../komponenty.tsx';
import { useSprawdzenie, ZWynikiem, type Biezace, type Wynik } from '../../sprawdzenie/kontekst.tsx';
import { podzial, type PunktWyniku } from '../../sprawdzenie/wynik.ts';
import { data } from '../../teksty.ts';
import { ostrzezenie, TEKSTY_WYBORU } from '../start/teksty.ts';
import { Niedokonczone } from './Niedokonczone.tsx';
import {
  adresPunktu, nieZnalezlismy, opisBraku, opisStanu, podsumowanie, pozaLicencja, pozostale, TEKSTY_WYNIKU, zwrocUwage,
} from './teksty.ts';

export type StanIkony = StanPunktu | 'gotowe' | 'informacja' | 'sygnal';
const KSZTALTY: Record<StanIkony, string> = {
  brak: 'M7 7l6 6M13 7l-6 6', jest: 'M6 7h8M6 10h8M6 13h5', gotowe: 'M6 10.3l2.7 2.7L14 7.5',
  informacja: 'M10 9v5M10 6v.1', sygnal: 'M10 5.5v5.5M10 14v.1',
};
/** Stan pokazują ikona, słowo i kolor. `gotowe`: punkt ma decyzję. */
export const Ikona = ({ stan }: { stan: StanIkony }) => (
  <svg className={`ikona ${stan}`} viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
    <circle cx="10" cy="10" r="9" />
    <path d={KSZTALTY[stan]} />
  </svg>
);
export const stanIkony = ({ stan, rodzaj }: PunktWyniku): StanIkony => rodzaj ?? stan;

export const DokumentZmieniony = ({ zmieniony }: { zmieniony: boolean }) => (
  <div role="status">
    {zmieniony && (
      <p className="uwaga">
        {TEKSTY_WYNIKU.dokumentZmieniony} <a className="powrot" href="#/wybor">Wróć do sprawdzania</a>
      </p>
    )}
  </div>
);
export const czyZmieniony = ({ czesci }: Wynik) => czesci.some((c) => c.zmienione !== undefined);

/** Tyle punktów grupy widać od razu (W-18 Z6). */
const WIDOCZNE = 5;

/** Przycisk zostaje na swoim miejscu i z fokusem, a punkty pojawiają się przed nim. */
function Grupa({ klucz, nazwa, czesc, punkty }: { klucz: string; nazwa: string; czesc: Biezace; punkty: PunktWyniku[] }) {
  const { rozwiniete, przelacz } = useSprawdzenie();
  const { decyzje, zmienione } = czesc;
  const wszystkie = rozwiniete.has(klucz);
  return (
    <>
      <ul className="punkty" id={klucz}>
        {punkty.slice(0, wszystkie ? undefined : WIDOCZNE).map((p) => {
          const decyzja = decyzje[p.id];
          const stan = decyzja ? 'gotowe' : stanIkony(p);
          return (
            <li key={p.id}>
              <a href={adresPunktu(czesc, p)}>
                <Ikona stan={stan} />
                <span>
                  <span className="nazwa">{p.nazwa}</span>{' '}
                  <span className={`stan ${stan}`}>
                    {decyzja ? opisDecyzji(decyzja) : stan === 'brak' ? opisBraku(p.waga) : opisStanu(p)}
                    {zmienione?.has(p.id) && `, ${TEKSTY_WYNIKU.zmieniony}`}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      {punkty.length > WIDOCZNE && (
        <Button size="small" className="rozwin" aria-expanded={wszystkie} aria-controls={klucz} onClick={() => przelacz(klucz)}>
          {TEKSTY_WYNIKU.pokazWszystkie}
          <span className="ukryty">: {nazwa}</span>
        </Button>
      )}
    </>
  );
}

function CzescListy({ czesc }: { czesc: Biezace }) {
  const { rozwiniete, przelacz } = useSprawdzenie();
  const { lista, zakres } = czesc.sprawdzenie;
  const { tytul, tresc } = podsumowanie(czesc.punkty, zakres);
  const { braki, znalezione } = podzial(czesc.punkty);
  const reszta = braki.length > 0 && znalezione.length > 0;
  const otwarte = !reszta || rozwiniete.has('pozostale');
  return (
    <section className="czesc" aria-labelledby="czesc-listy">
      <h2 id="czesc-listy">{lista.nazwa}</h2>
      <p role="status" className={braki.length > 0 ? 'stan brak' : 'stan'}>{tytul}</p>
      {tresc && <p>{tresc}</p>}
      {braki.length > 0 && <Grupa klucz="braki" nazwa="Brakuje zapisu" czesc={czesc} punkty={braki} />}
      {reszta && (
        <>
          <Button
            appearance="transparent" className="rozwin odnosnik" aria-expanded={otwarte} onClick={() => przelacz('pozostale')}
          >
            Pozostałe zapisy: {znalezione.length}
          </Button>
          <p>{pozostale(zakres)}</p>
        </>
      )}
      {znalezione.length > 0 && otwarte && (
        <Grupa klucz="znalezione" nazwa="Zapis jest" czesc={czesc} punkty={znalezione} />
      )}
    </section>
  );
}

function CzescOgolna({ czesc, uwaga }: { czesc: Biezace; uwaga: ReactNode }) {
  const { braki: informacje, znalezione: sygnaly } = podzial(czesc.punkty);
  return (
    <section className="czesc" aria-labelledby="czesc-ogolna">
      <div role="status">{uwaga && <p className="uwaga">{uwaga}</p>}</div>
      <h2 id="czesc-ogolna">{TEKSTY_WYNIKU.przeglad}</h2>
      <div role="status">
        {czesc.punkty.length === 0 && (
          <>
            <p className="sukces">{TEKSTY_WYNIKU.nicNieWskazal}</p>
            <p>{TEKSTY_WYNIKU.nieZnaczy}</p>
          </>
        )}
        {informacje.length > 0 && <p>{nieZnalezlismy(informacje.length)}</p>}
      </div>
      {informacje.length > 0 && (
        <Grupa klucz="informacje" nazwa="Nie znaleźliśmy informacji" czesc={czesc} punkty={informacje} />
      )}
      {sygnaly.length > 0 && (
        <>
          <div role="status">
            <h3>{zwrocUwage(sygnaly.length)}</h3>
          </div>
          <Grupa klucz="sygnaly" nazwa="Zwróć uwagę" czesc={czesc} punkty={sygnaly} />
        </>
      )}
    </section>
  );
}

const TRESC_BLEDU: Record<string, string> = {
  sprawdzenie: TEKSTY_WYNIKU.zapisBlad,
  decyzja: BLEDY_DECYZJI.zapis,
};
const WEDLUG_KODU: Record<string, string> = {
  lista_spoza_licencji: TEKSTY_WYNIKU.listaPozaLicencja,
  limit_demo: TEKSTY_WYNIKU.limitDemo,
};

function Gotowy({ wynik }: { wynik: Wynik }) {
  const { zapis } = useSprawdzenie();
  const { czesci } = wynik;
  const zDecyzja = czesci.reduce((suma, c) => suma + Object.keys(c.decyzje).length, 0);
  const wszystkie = czesci.reduce((suma, c) => suma + c.punkty.length, 0);
  const uwaga = ostrzezenie(czesci[0]!.sprawdzenie.odczyt.pominiete, true);
  const poza = wynik.pozaLicencja && pozaLicencja(wynik.pozaLicencja);
  // Odmowę listy wyjaśnia już komunikat nad przeglądem, a po wygaśnięciu ekran dostępu.
  const wyjasniony = zapis.blad === 'licencja_wygasla' || (zapis.blad === 'lista_spoza_licencji' && poza);
  return (
    <div className="ekran">
      <Powrot href="#/wybor" cel={TEKSTY_WYBORU.sposob} />
      <Naglowek>{TEKSTY_WYNIKU.tytul}</Naglowek>
      <p role="status" className="sukces">
        {zDecyzja > 0 && (zDecyzja === wszystkie ? TEKSTY_DECYZJI.wszystkie : `Podjęte decyzje: ${zDecyzja} z ${wszystkie}.`)}
      </p>
      <DokumentZmieniony zmieniony={czyZmieniony(wynik)} />
      {uwaga && (
        <section className="uwaga">
          <h2>
            <span aria-hidden="true">⚠︎ </span>
            {uwaga.tytul}
          </h2>
          <p>{uwaga.tresc}</p>
        </section>
      )}
      <Alert>
        {zapis.blad && !wyjasniony && (WEDLUG_KODU[zapis.blad] ?? TRESC_BLEDU[zapis.czego ?? 'sprawdzenie'])}
      </Alert>
      {zapis.blad && zapis.mozna && (
        <Przycisk trwa={zapis.trwa} onClick={zapis.ponow}>
          Spróbuj ponownie
        </Przycisk>
      )}
      {czesci.map((c) =>
        c.sprawdzenie.sygnaly
          ? <CzescOgolna key={c.sprawdzenie.lista.id} czesc={c} uwaga={poza} />
          : <CzescListy key={c.sprawdzenie.lista.id} czesc={c} />,
      )}
      {/* Wszystkie części są z jednego odczytu dokumentu. */}
      <Niedokonczone odczyt={czesci[0]!.sprawdzenie.odczyt} />
      <p className="stopka">
        {czesci.map(({ sprawdzenie: { lista } }) =>
          `Lista „${lista.nazwa}”, wersja ${lista.wersja}, stan prawny na ${data(lista.stan_prawny)}. `)}
        {TEKSTY_WYNIKU.zastrzezenie}
      </p>
      <Akcje>
        <Button as="a" appearance="primary" href="#/raport">Utwórz raport</Button>
      </Akcje>
    </div>
  );
}

/** Wynik sprawdzenia na komputerze, bez oceny treści zapisów (W-08, W-18). */
export const Wyniki = () => <ZWynikiem>{(wynik) => <Gotowy wynik={wynik} />}</ZWynikiem>;
