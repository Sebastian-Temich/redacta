import { czyWzorPunktu, sciezkaWzoru } from '@redacta/kontrakt';
import { Button } from '@fluentui/react-components';
import { useEffect, useState } from 'react';
import { Alert, Naglowek, Przycisk, useCzynnosc } from '../../komponenty.tsx';
import type { Odczyt } from '../../odczyt/dokument.ts';
import { BladZadania } from '../../sesja/klient.ts';
import { useSesja } from '../../sesja/kontekst.ts';
import { ZWynikiem, type Biezace } from '../../sprawdzenie/kontekst.tsx';
import { cytat, tekstDoPrzejscia, type Miejsce, type PunktWyniku } from '../../sprawdzenie/wynik.ts';
import { useWord } from '../../word/kontekst.ts';
import { DokumentZmieniony, Ikona } from '../wyniki/Wyniki.tsx';
import { MIEJSCA, STANY, TEKSTY_WYNIKU, WAGA } from '../wyniki/teksty.ts';

/** Tyle miejsc widać od razu; fraza z gwiazdką może wystąpić w umowie setki razy. */
const WIDOCZNE_MIEJSCA = 5;

function Miejsca({ odczyt, miejsca }: { odczyt: Odczyt; miejsca: Miejsce[] }) {
  const word = useWord();
  const { trwa, blad, wykonaj } = useCzynnosc();
  const [ile, ustawIle] = useState(WIDOCZNE_MIEJSCA);
  return (
    <>
      <Alert>{blad !== undefined && TEKSTY_WYNIKU.przejscie}</Alert>
      <ul className="miejsca">
        {miejsca.slice(0, ile).map((m, i) => {
          const { przed, zapis, po } = cytat(m);
          const szukany = tekstDoPrzejscia(odczyt, m);
          return (
            <li key={i}>
              <span className="podpis">{MIEJSCA[m.fragment.czesc]}</span>
              <blockquote>
                {przed}
                <mark>{zapis}</mark>
                {po}
              </blockquote>
              {szukany !== undefined && (
                <Przycisk
                  size="small"
                  trwa={trwa}
                  aria-label={`Pokaż w dokumencie: miejsce ${i + 1}`}
                  onClick={() => void wykonaj(() => word.przejdzDo(szukany))}
                >
                  Pokaż w dokumencie
                </Przycisk>
              )}
            </li>
          );
        })}
      </ul>
      {miejsca.length > ile && (
        <Button size="small" onClick={() => ustawIle(miejsca.length)}>
          Pokaż wszystkie miejsca ({miejsca.length})
        </Button>
      )}
    </>
  );
}

type StanWzoru = { wzor: string | null } | { blad: string } | undefined;

/** Wzór zapisu z serwera, tylko przy ważnej licencji. Na serwer idzie identyfikator punktu, listy i wersji. */
function Wzor({ punkt, lista, wersja }: { punkt: string; lista: string; wersja: string }) {
  const { sesja, etap } = useSesja();
  const wygasla = etap.etap === 'dostep' && etap.uprawnienia.stan === 'wygasla';
  const [stan, ustawStan] = useState<StanWzoru>();
  const [proba, ustawProbe] = useState(0);
  useEffect(() => {
    if (wygasla) return;
    let aktualne = true;
    void (async () => {
      let nowy: StanWzoru;
      try {
        const odpowiedz = await sesja.zadanie('GET', sciezkaWzoru(punkt, lista, wersja));
        nowy = czyWzorPunktu(odpowiedz) ? odpowiedz : { blad: 'nieznana_odpowiedz' };
      } catch (blad) {
        if (!(blad instanceof BladZadania)) throw blad;
        nowy = { blad: blad.kod };
      }
      if (aktualne) ustawStan(nowy);
    })();
    return () => {
      aktualne = false;
    };
  }, [sesja, punkt, lista, wersja, wygasla, proba]);

  // Punkt bez wzoru: zostaje samo zalecenie.
  if (!wygasla && stan && 'wzor' in stan && stan.wzor === null) return null;
  const blad = wygasla ? 'licencja_wygasla' : stan && 'blad' in stan ? stan.blad : undefined;
  const wyjasnienie = {
    licencja_wygasla: TEKSTY_WYNIKU.wzorWygasla,
    punkt_wylaczony: TEKSTY_WYNIKU.wzorWylaczony,
    lista_spoza_licencji: TEKSTY_WYNIKU.listaPozaLicencja,
  }[blad ?? ''];
  return (
    <section aria-labelledby="wzor" className="wzor">
      <h2 id="wzor">Proponowany zapis</h2>
      <p role="status">{wyjasnienie ?? (!stan && TEKSTY_WYNIKU.wzorPobieranie)}</p>
      <Alert>{blad && !wyjasnienie && TEKSTY_WYNIKU.wzorBlad}</Alert>
      {blad && !wyjasnienie && (
        <Button
          onClick={() => {
            ustawStan(undefined);
            ustawProbe((n) => n + 1);
          }}
        >
          Spróbuj ponownie
        </Button>
      )}
      {!wygasla && stan && 'wzor' in stan && (
        <>
          <p className="tresc">{stan.wzor}</p>
          <p className="podpis">{TEKSTY_WYNIKU.wzorUwaga}</p>
        </>
      )}
    </section>
  );
}

function Punkt({ punkt, sprawdzenie, zmienione }: Omit<Biezace, 'punkty'> & { punkt: PunktWyniku }) {
  const { lista, odczyt } = sprawdzenie;
  return (
    <div className="ekran">
      <a className="powrot" href="#/wyniki">Wszystkie wyniki</a>
      <Naglowek>{punkt.nazwa}</Naglowek>
      <p className="meta">
        <Ikona stan={punkt.stan} />
        <span>
          {STANY[punkt.stan]}
          {zmienione?.has(punkt.id) && `, ${TEKSTY_WYNIKU.zmieniony}`}. {WAGA[punkt.waga]}
        </span>
      </p>
      <DokumentZmieniony {...(zmienione ? { zmienione } : {})} />
      <section aria-labelledby="w-dokumencie">
        <h2 id="w-dokumencie">W dokumencie</h2>
        {punkt.miejsca.length > 0 ? <Miejsca odczyt={odczyt} miejsca={punkt.miejsca} /> : <p>{TEKSTY_WYNIKU.nieZnaleziono}</p>}
      </section>
      <section aria-labelledby="podstawa">
        <h2 id="podstawa">Podstawa</h2>
        <p>{punkt.podstawa}</p>
      </section>
      {punkt.zalecenie && (
        <section aria-labelledby="co-zrobic">
          <h2 id="co-zrobic">Co zrobić</h2>
          <p>{punkt.zalecenie}</p>
        </section>
      )}
      {punkt.stan === 'brak' && <Wzor punkt={punkt.id} lista={lista.id} wersja={lista.wersja} />}
    </div>
  );
}

function NieznanyPunkt() {
  useEffect(() => {
    window.location.hash = '/wyniki';
  }, []);
  return null;
}

/** Jeden punkt wyniku: miejsce w dokumencie, podstawa, zalecenie i wzór (W-08). Punkt wskazuje adres po #. */
export const Szczegol = () => (
  <ZWynikiem>
    {({ punkty, ...reszta }) => {
      const id = new URLSearchParams(window.location.hash.split('?')[1]).get('punkt');
      const punkt = punkty.find((p) => p.id === id);
      return punkt ? <Punkt key={punkt.id} punkt={punkt} {...reszta} /> : <NieznanyPunkt />;
    }}
  </ZWynikiem>
);
