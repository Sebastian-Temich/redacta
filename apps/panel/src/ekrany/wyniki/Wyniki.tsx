import type { StanPunktu } from '@redacta/kontrakt';
import { Button, ToggleButton } from '@fluentui/react-components';
import { BLEDY_DECYZJI, opisDecyzji, TEKSTY_DECYZJI } from '../../decyzje/teksty.ts';
import { Akcje, Alert, Naglowek, Powrot, Przycisk } from '../../komponenty.tsx';
import { useSprawdzenie, ZWynikiem, type Biezace, type Filtr } from '../../sprawdzenie/kontekst.tsx';
import type { PunktWyniku } from '../../sprawdzenie/wynik.ts';
import { data } from '../../teksty.ts';
import { ostrzezenie } from '../start/teksty.ts';
import { podsumowanie, SEKCJE, STANY, TEKSTY_WYNIKU } from './teksty.ts';

const KSZTALTY = { brak: 'M7 7l6 6M13 7l-6 6', jest: 'M6 7h8M6 10h8M6 13h5', gotowe: 'M6 10.3l2.7 2.7L14 7.5' };
/** Stan pokazują ikona, słowo i kolor. `gotowe`: punkt ma decyzję. */
export const Ikona = ({ stan }: { stan: StanPunktu | 'gotowe' }) => (
  <svg className={`ikona ${stan}`} viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
    <circle cx="10" cy="10" r="9" />
    <path d={KSZTALTY[stan]} />
  </svg>
);

export const DokumentZmieniony = ({ zmienione }: Pick<Biezace, 'zmienione'>) => (
  <div role="status">
    {zmienione && (
      <p className="uwaga">
        {TEKSTY_WYNIKU.dokumentZmieniony} <a className="powrot" href="#/">Wróć do sprawdzania</a>
      </p>
    )}
  </div>
);

const FILTRY: [Filtr, string][] = [['wszystkie', 'Wszystkie'], ['brak', 'Brakuje'], ['jest', 'Do sprawdzenia']];

function Lista({ punkty, zmienione, decyzje }: Pick<Biezace, 'decyzje'> & {
  punkty: PunktWyniku[]; zmienione: Biezace['zmienione'];
}) {
  const klasa = (p: PunktWyniku) => (decyzje[p.id] ? 'gotowe' : p.stan);
  return (['krytyczny', 'istotny', 'zalecany'] as const).map((waga) => {
    const moje = punkty.filter((p) => p.waga === waga);
    return moje.length > 0 && (
      <section key={waga} aria-labelledby={`sekcja-${waga}`}>
        <h2 id={`sekcja-${waga}`}>{SEKCJE[waga]}</h2>
        <ul className="punkty">
          {moje.map((p) => (
            <li key={p.id}>
              <a href={`#/szczegol?punkt=${p.id}`}>
                <Ikona stan={klasa(p)} />
                <span>
                  <span className="nazwa">{p.nazwa}</span>{' '}
                  <span className={`stan ${klasa(p)}`}>
                    {decyzje[p.id] ? opisDecyzji(decyzje[p.id]!) : STANY[p.stan]}
                    {zmienione?.has(p.id) && `, ${TEKSTY_WYNIKU.zmieniony}`}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    );
  });
}

const TRESC_BLEDU: Record<string, string> = {
  sprawdzenie: TEKSTY_WYNIKU.zapisBlad,
  decyzja: BLEDY_DECYZJI.zapis,
};
const WEDLUG_KODU: Record<string, string> = {
  lista_spoza_licencji: TEKSTY_WYNIKU.listaPozaLicencja,
  limit_demo: TEKSTY_WYNIKU.limitDemo,
};

function Wynik({ sprawdzenie, punkty, zmienione, decyzje }: Biezace) {
  const ile = Object.keys(decyzje).length;
  const { filtr, ustawFiltr, zapis } = useSprawdzenie();
  const { lista, zakres, odczyt } = sprawdzenie;
  const { tytul, tresc } = podsumowanie(punkty, zakres);
  const uwaga = ostrzezenie(odczyt.pominiete, true);
  const wybrane = (f: Filtr) => punkty.filter((p) => f === 'wszystkie' || p.stan === f);
  const widoczne = wybrane(filtr);
  return (
    <div className="ekran">
      <Powrot href="#/" cel="Wybór listy" />
      <div role="status">
        <Naglowek>{tytul}</Naglowek>
        <p>{tresc}</p>
        {ile > 0 && (
          <p className="sukces">
            {ile === punkty.length ? TEKSTY_DECYZJI.wszystkie : `Podjęte decyzje: ${ile} z ${punkty.length}.`}
          </p>
        )}
      </div>
      <DokumentZmieniony {...(zmienione ? { zmienione } : {})} />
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
        {zapis.blad && zapis.blad !== 'licencja_wygasla' &&
          (WEDLUG_KODU[zapis.blad] ?? TRESC_BLEDU[zapis.czego ?? 'sprawdzenie'])}
      </Alert>
      {zapis.blad && zapis.mozna && (
        <Przycisk trwa={zapis.trwa} onClick={zapis.ponow}>
          Spróbuj ponownie
        </Przycisk>
      )}
      <div role="group" aria-label="Pokaż wyniki" className="filtry">
        {FILTRY.map(([f, nazwa]) => (
          <ToggleButton key={f} size="small" checked={filtr === f} onClick={() => ustawFiltr(f)}>
            {nazwa} {wybrane(f).length}
          </ToggleButton>
        ))}
      </div>
      {widoczne.length > 0 ? <Lista punkty={widoczne} zmienione={zmienione} decyzje={decyzje} /> : <p>{TEKSTY_WYNIKU.brakPunktow}</p>}
      <p className="stopka">
        Lista „{lista.nazwa}”, wersja {lista.wersja}, stan prawny na {data(lista.stan_prawny)}. {TEKSTY_WYNIKU.zastrzezenie}
      </p>
      <Akcje>
        <Button as="a" appearance="primary" href="#/raport">Utwórz raport</Button>
      </Akcje>
    </div>
  );
}

/** Wynik sprawdzenia na komputerze, bez oceny treści zapisów (W-08). */
export const Wyniki = () => <ZWynikiem>{(biezace) => <Wynik {...biezace} />}</ZWynikiem>;
