import { czyWzorPunktu, sciezkaWzoru } from '@redacta/kontrakt';
import { Button } from '@fluentui/react-components';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useDwuklikJakKlikniecie } from '../../decyzje/dwuklik.ts';
import { PanelDecyzji } from '../../decyzje/PanelDecyzji.tsx';
import { Alert, Naglowek, Powrot, Przycisk, useCzynnosc } from '../../komponenty.tsx';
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
function useWzor(punkt: string, { id: lista, wersja }: { id: string; wersja: string }) {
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
  const ponow = () => {
    ustawStan(undefined);
    ustawProbe((n) => n + 1);
  };
  return { stan, wygasla, ponow, tresc: (!wygasla && stan && 'wzor' in stan && stan.wzor) || undefined };
}

function Wzor({ stan, wygasla, ponow, tresc }: ReturnType<typeof useWzor>) {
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
      {blad && !wyjasnienie && <Button onClick={ponow}>Spróbuj ponownie</Button>}
      {tresc && (
        <>
          <p className="tresc">{tresc}</p>
          <p className="podpis">{TEKSTY_WYNIKU.wzorUwaga}</p>
        </>
      )}
    </section>
  );
}

function Punkt({ punkt, sprawdzenie, zmienione, decyzje }: Omit<Biezace, 'punkty'> & { punkt: PunktWyniku }) {
  const { lista, odczyt } = sprawdzenie;
  const word = useWord();
  const wzor = useWzor(punkt.id, lista);
  const decyzja = decyzje[punkt.id];
  /** Pytanie o powód pominięcia zajmuje cały ekran (W-20). */
  const [powod, ustawPowod] = useState(false);

  // Word od razu pokazuje znaleziony zapis (W-11, przebieg). Nieudane przejście wyjaśnia dopiero przycisk.
  useEffect(() => {
    const szukany = punkt.miejsca.map((m) => tekstDoPrzejscia(odczyt, m)).find((t) => t !== undefined);
    if (szukany !== undefined) word.przejdzDo(szukany).catch(() => {});
  }, [word, odczyt, punkt.miejsca]);

  const stan = decyzja ? 'gotowe' : punkt.stan;
  return (
    <div className="ekran">
      <Powrot href="#/wyniki" cel="Wszystkie wyniki" />
      {/* Podany powód od razu jest decyzją, więc punkt wraca w tej samej chwili co jej komunikat i fokus zostaje na nim. */}
      {!(powod && !decyzja) && (
        <>
          <Naglowek>{punkt.nazwa}</Naglowek>
          <p className="meta">
            <Ikona stan={stan} />
            <span className={`stan ${stan}`}>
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
          <Wzor {...wzor} />
        </>
      )}
      <PanelDecyzji punkt={punkt} wzor={wzor.tresc} powod={powod} ustawPowod={ustawPowod} />
    </div>
  );
}

function NieznanyPunkt() {
  useEffect(() => {
    // Przy wyjściu na inny ekran adres nie ma już punktu, a ten ekran może jeszcze być na stronie.
    if (window.location.hash.startsWith('#/szczegol')) window.location.hash = '/wyniki';
  }, []);
  return null;
}

function sluchajAdresu(zmiana: () => void) {
  window.addEventListener('hashchange', zmiana);
  return () => window.removeEventListener('hashchange', zmiana);
}
const punktZAdresu = () => new URLSearchParams(window.location.hash.split('?')[1]).get('punkt');

/** Jeden punkt wyniku: miejsce, podstawa, zalecenie, wzór i decyzja (W-08, W-11). Punkt wskazuje adres po #. */
export function Szczegol() {
  // „Następny wynik” zmienia tylko punkt w adresie, a ekran zostaje ten sam.
  const id = useSyncExternalStore(sluchajAdresu, punktZAdresu);
  // Tutaj, a nie w panelu decyzji: dwuklik w „Następny wynik” kończy się już na nowym punkcie.
  useDwuklikJakKlikniecie();
  return (
    <ZWynikiem>
      {({ punkty, ...reszta }) => {
        const punkt = punkty.find((p) => p.id === id);
        return punkt ? <Punkt key={punkt.id} punkt={punkt} {...reszta} /> : <NieznanyPunkt />;
      }}
    </ZWynikiem>
  );
}
