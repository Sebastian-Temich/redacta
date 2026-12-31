import type { DokumentTestu, ListaKontrolna, PublikacjaDane, TrescListy, WersjaListy } from '@redacta/kontrakt';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useBlocker, useNavigate, useParams } from 'react-router';
import { zadanie } from '../api.ts';
import {
  BladOdswiezenia, bladPola, Formularz, Komunikat, Ladowanie, Okno, Pole, PoleTekstowe, sukces, Tabela, useDane, useZapis,
  type Wynik, type Zapis,
} from '../komponenty.tsx';
import {
  BEZ_RODZAJU, BLAD_TESTOW, brakujeRodzaju, BRAK_WERSJI, chwila, data, innyRodzaj, liczba, NAZWY_PEWNOSCI, NAZWY_RODZAJOW,
  NAZWY_SYGNALOW, NAZWY_WAG, ROZPOZNANIE, STANY_PUNKTU, SYGNALY_LISTY,
} from '../komunikaty.ts';
import { useRola } from '../sesja.tsx';
import { EdytorSzkicu, OpisRoznic, usePrzepisy } from './EdytorSzkicu.tsx';
import { opisStanu } from './Listy.tsx';
import { usePrzeglad, type Przeglad } from './PolaRodzaju.tsx';
import { POLA_PUNKTU, polaRozpoznania, polaSygnalow, roznice, zmienione, type Nazwy } from './roznice.ts';

/** Dokument tylko do rozpoznania ma rodzaj, a nie ma wyników punktów (W-19/R6). */
const zPunktami = (d: DokumentTestu) => Object.keys(d.oczekiwane).length > 0 || !d.oczekiwany_rodzaj;
const rozneWyniki = (n: number) => `${liczba(n, 'wynik różni', 'wyniki różnią', 'wyników różni')} się`;

/** Rodzaj każdego dokumentu słowem, tylko dla listy, która ma frazy rozpoznania. */
function RozpoznaneRodzaje({ dokumenty, tresc }: { dokumenty: DokumentTestu[]; tresc: TrescListy }) {
  const ostatni = (d: DokumentTestu) => {
    if (!d.wyniki) return 'Jeszcze nieuruchomiony';
    const rozne = zPunktami(d) ? tresc.punkty.filter((p) => d.wyniki![p.id] !== d.oczekiwane[p.id]).length : 0;
    const uwagi = [
      !d.oczekiwany_rodzaj && 'Brakuje oczekiwanego rodzaju',
      d.oczekiwany_rodzaj && d.oczekiwany_rodzaj !== d.rozpoznany_rodzaj && 'Inny rodzaj niż oczekiwany',
      rozne > 0 && rozneWyniki(rozne),
    ];
    return uwagi.filter(Boolean).join(', ') || 'Zgodny';
  };
  return (
    <Tabela opis="Dokumenty testowe tej listy" naglowki={['Dokument', 'Rozpoznany rodzaj', 'Oczekiwany wynik', 'Ostatni test']}>
      {dokumenty.map((d) => (
        <tr key={d.id}>
          <th scope="row">{d.nazwa}</th>
          <td>{d.rozpoznany_rodzaj ? NAZWY_PEWNOSCI[d.rozpoznany_rodzaj] : 'Jeszcze nie wiadomo'}</td>
          <td>{d.oczekiwany_rodzaj ? NAZWY_PEWNOSCI[d.oczekiwany_rodzaj] : BEZ_RODZAJU}</td>
          <td>{ostatni(d)}</td>
        </tr>
      ))}
    </Tabela>
  );
}

/** Punkty z wynikiem innym niż oczekiwany albo innym niż w poprzedniej wersji. */
function PorownanieWynikow({ dokumenty, tresc }: { dokumenty: DokumentTestu[]; tresc: TrescListy }) {
  const wiersze = dokumenty.filter(zPunktami).flatMap((d) =>
    tresc.punkty.flatMap((p) => {
      const wynik = d.wyniki?.[p.id];
      const oczekiwany = d.oczekiwane[p.id];
      const poprzedni = d.poprzednie?.[p.id];
      const inny = wynik !== oczekiwany;
      return wynik && (inny || (poprzedni && poprzedni !== wynik)) ? [{ d, p, wynik, oczekiwany, poprzedni, inny }] : [];
    }),
  );
  if (wiersze.length === 0) return null;
  return (
    <Tabela opis="Różnice w wynikach testów" naglowki={['Dokument', 'Punkt', 'Oczekiwany wynik', 'Ta wersja', 'Poprzednia wersja', 'Ocena']}>
      {wiersze.map(({ d, p, wynik, oczekiwany, poprzedni, inny }) => (
        <tr key={`${d.id}-${p.id}`}>
          <th scope="row">{d.nazwa}</th>
          <td>{p.nazwa}, {NAZWY_WAG[p.waga].toLowerCase()}</td>
          <td>{oczekiwany ? STANY_PUNKTU[oczekiwany] : 'nie podano'}</td>
          <td>{STANY_PUNKTU[wynik]}</td>
          <td>{poprzedni ? STANY_PUNKTU[poprzedni] : 'brak punktu'}</td>
          <td>{inny ? 'Inny niż oczekiwany' : 'Zgodny, zmienił się od poprzedniej wersji'}</td>
        </tr>
      ))}
    </Tabela>
  );
}

function Testy({ w, adres, niezapisany, swieze, postep, ustawPostep, odswiez }: {
  w: WersjaListy;
  adres: string;
  niezapisany: boolean;
  /** `w` jest z bieżącego odczytu, a nie z pamięci, więc ma obecne dokumenty i wyniki. */
  swieze: boolean;
  /** Liczba skończonych dokumentów; brak, gdy testy nie trwają. */
  postep: number | undefined;
  ustawPostep: (n: number | undefined) => void;
  odswiez: () => Promise<void>;
}) {
  const ekspert = useRola('ekspert');
  const [awaria, ustawAwarie] = useState(false);
  const przerwane = useRef(false);
  useEffect(() => () => void (przerwane.current = true), []);
  const { ocena, dokumenty } = w;

  const uruchom = async () => {
    przerwane.current = false;
    ustawAwarie(false);
    ustawPostep(0);
    try {
      for (const [i, d] of dokumenty.entries()) {
        if (przerwane.current) break;
        await zadanie('POST', `${adres}/testy`, { umowa: d.id });
        ustawPostep(i + 1);
      }
    } catch {
      ustawAwarie(true);
    }
    // Także po przerwaniu i awarii: wyniki skończonych dokumentów zostają.
    await odswiez();
    ustawPostep(undefined);
  };

  const { rozne, bez_rodzaju = 0, inny_rodzaj = 0 } = ocena;
  const sprawdzone = ocena.sprawdzone >= ocena.dokumenty;
  const braki = [
    !sprawdzone && `Sprawdzone dokumenty: ${ocena.sprawdzone} z ${ocena.dokumenty}.`,
    sprawdzone && rozne > 0 && `${rozneWyniki(rozne)} od oczekiwanych. Popraw szkic albo oczekiwany wynik.`,
    bez_rodzaju > 0 && brakujeRodzaju(bez_rodzaju),
    sprawdzone && inny_rodzaj > 0 && innyRodzaj(inny_rodzaj),
  ].filter(Boolean).join(' ');
  const stan =
    ocena.dokumenty === 0
      ? 'Dodaj umowy testowe, aby uruchomić testy.'
      : ocena.zaliczone
        ? 'Testy przeszły. Możesz przekazać wersję do zatwierdzenia.'
        // Same dokumenty do rozpoznania nie sprawdzają żadnego punktu.
        : braki || 'Dodaj dokument testowy z oczekiwanymi wynikami punktów.';
  const doUzupelnienia = ocena.dokumenty === 0 || (!ocena.zaliczone && (bez_rodzaju > 0 || !braki));
  return (
    <>
      <h3>Testy na dokumentach wzorcowych</h3>
      <p role="status">{postep === undefined ? stan : `Testujemy: ${postep} z ${dokumenty.length} dokumentów`}</p>
      {awaria && <p className="pole__blad" role="alert">{BLAD_TESTOW}</p>}
      {doUzupelnienia && <p><Link to="/dokumenty-testowe">Dokumenty testowe</Link></p>}
      {postep === undefined && w.tresc.rozpoznanie && dokumenty.length > 0 && (
        <RozpoznaneRodzaje dokumenty={dokumenty} tresc={w.tresc} />
      )}
      {postep === undefined && <PorownanieWynikow dokumenty={dokumenty} tresc={w.tresc} />}
      {ekspert && postep !== undefined && (
        <button type="button" className="przycisk przycisk--drugi" onClick={() => (przerwane.current = true)}>Przerwij</button>
      )}
      {ekspert && postep === undefined && ocena.dokumenty > 0 && (
        <>
          {niezapisany && <p id="testy-powod">Zapisz szkic, aby uruchomić testy na nowej treści.</p>}
          <button
            type="button"
            className="przycisk przycisk--drugi"
            disabled={niezapisany || !swieze}
            aria-describedby={niezapisany ? 'testy-powod' : undefined}
            onClick={() => void uruchom()}
          >
            Uruchom testy
          </button>
        </>
      )}
    </>
  );
}

function Publikacja({ w, adres, zapis, zablokowany, niezapisany, odswiez, gotowe }: {
  w: WersjaListy;
  adres: string;
  zapis: Zapis;
  /** Trwa zapis szkicu albo testy. */
  zablokowany: boolean;
  niezapisany: boolean;
  odswiez: () => Promise<void>;
  gotowe: (wynik: Wynik) => void;
}) {
  const zatwierdza = useRola('zatwierdzajacy');
  const [od, ustawOd] = useState('');
  const [uzasadnienie, ustawUzasadnienie] = useState('');
  const id = useId();
  const powod = !zatwierdza
    ? 'Publikować może tylko osoba zatwierdzająca.'
    : niezapisany
      ? 'Zapisz szkic i uruchom testy, aby odblokować zatwierdzenie.'
      : !w.ocena.zaliczone
        ? w.ocena.bez_rodzaju
          ? brakujeRodzaju(w.ocena.bez_rodzaju)
          : 'Uruchom testy, aby odblokować zatwierdzenie.'
        : w.wlasny && !w.wlasne_szkice
          ? 'Ten szkic musi zatwierdzić inna osoba niż jego autor.'
          : undefined;
  return (
    <Formularz
      zapis={zapis}
      zablokowany={zablokowany}
      aria-label="Zatwierdzenie"
      wyslij={() =>
        void zapis.zapisz(async () => {
          const dane: PublikacjaDane = { rewizja: w.rewizja, od: od || null, uzasadnienie: uzasadnienie.trim() || null };
          await zadanie('POST', `${adres}/publikacja`, dane);
          await odswiez();
          gotowe(sukces(od ? `Wersja ${w.numer} zacznie obowiązywać ${data(od)}.` : `Opublikowano wersję ${w.numer}.`));
          return undefined;
        })
      }
    >
      <Komunikat zapis={zapis} kodyPol={['uzasadnienie', 'data_publikacji']} odswiez={() => void odswiez()} />
      {zatwierdza && !powod && (
        <>
          <Pole
            etykieta="Obowiązuje od"
            type="date"
            podpowiedz="Puste pole: od razu. Data: od północy tego dnia."
            value={od}
            onChange={(e) => ustawOd(e.target.value)}
            blad={bladPola(zapis, 'data_publikacji')}
          />
          {w.wlasny && (
            <PoleTekstowe
              etykieta="Uzasadnienie zatwierdzenia własnego szkicu"
              maxLength={500}
              podpowiedz="Uzasadnienie trafia do dziennika."
              value={uzasadnienie}
              onChange={(e) => ustawUzasadnienie(e.target.value)}
              blad={bladPola(zapis, 'uzasadnienie')}
            />
          )}
        </>
      )}
      {powod && <p id={id}>{powod}</p>}
      <button type="submit" className="przycisk" disabled={Boolean(powod) || zapis.trwa} aria-describedby={powod ? id : undefined}>
        {zapis.trwa ? 'Publikujemy…' : 'Zatwierdź i opublikuj'}
      </button>
    </Formularz>
  );
}

function Wycofanie({ w, adres, swieze, odswiez, gotowe }: {
  w: WersjaListy;
  adres: string;
  /** Okno mówi o skutku wycofania, więc otwiera się dopiero na świeżych danych. */
  swieze: boolean;
  odswiez: () => Promise<void>;
  gotowe: (wynik: Wynik) => void;
}) {
  const [otwarte, ustawOtwarte] = useState(false);
  const zapis = useZapis();
  const zamknij = () => !zapis.trwa && ustawOtwarte(false);
  const skutek =
    w.obowiazujaca !== w.numer
      ? 'Ta wersja nie jest teraz używana, więc klienci nie zauważą zmiany.'
      : w.po_wycofaniu
        ? `Klienci wrócą do wersji ${w.po_wycofaniu}.`
        : 'To jedyna obowiązująca wersja. Lista zniknie z Worda, dopóki nie opublikujesz następnej.';
  return (
    <>
      <button type="button" className="przycisk przycisk--drugi" disabled={!swieze} onClick={() => ustawOtwarte(true)}>
        Wycofaj
      </button>
      {otwarte && (
        <Okno tytul={`Wycofać wersję ${w.numer}?`} zamknij={zamknij}>
          <Formularz
            zapis={zapis}
            wyslij={() =>
              void zapis.zapisz(async () => {
                await zadanie('POST', `${adres}/wycofanie`);
                await odswiez();
                gotowe(sukces(`Wycofano wersję ${w.numer}.`));
                return undefined;
              })
            }
          >
            <Komunikat zapis={zapis} odswiez={() => void odswiez()} />
            <p>{skutek} Wycofanej wersji nie można przywrócić.</p>
            <div className="przyciski">
              <button type="submit" className="przycisk" disabled={zapis.trwa}>Wycofaj wersję</button>
              <button type="button" className="przycisk przycisk--drugi" onClick={zamknij} disabled={zapis.trwa}>Anuluj</button>
            </div>
          </Formularz>
        </Okno>
      )}
    </>
  );
}

/** Pola z W-19 w wersji tylko do odczytu. */
function PodgladRodzaju({ w, nazwy }: { w: WersjaListy; nazwy: Nazwy }) {
  const id = useId();
  const ogolna = w.lista.rodzaj === 'ogolna';
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{ogolna ? SYGNALY_LISTY.tytul : ROZPOZNANIE.tytul}</h2>
      {!ogolna && !w.tresc.rozpoznanie && <p>{ROZPOZNANIE.pusto}</p>}
      <dl className="dane">
        {(ogolna ? polaSygnalow(w.tresc) : polaRozpoznania(w.tresc, nazwy)).map((p) => (
          <div key={p.etykieta}><dt>{p.etykieta}</dt><dd>{p.napis}</dd></div>
        ))}
      </dl>
    </section>
  );
}

function ZmianyOdPoprzedniej({ w, nazwy }: { w: WersjaListy; nazwy: Nazwy }) {
  const rozne = w.poprzednia ? roznice(w.poprzednia.tresc, w.tresc, nazwy) : [];
  if (rozne.length === 0) return null;
  return (
    <details className="podglad">
      <summary>Zmiany od wersji {w.poprzednia!.numer}</summary>
      <OpisRoznic rozne={rozne} stara="Było" nowa="Jest" />
    </details>
  );
}

/** Treść wersji, której nie można już zmienić, albo szkicu u osoby bez roli eksperta. */
function Podglad({ w, przepis }: { w: WersjaListy; przepis: (id: string) => string }) {
  const inne = zmienione(w.tresc, w.poprzednia?.tresc);
  if (w.tresc.punkty.length === 0) return <p>Ta wersja nie ma jeszcze punktów.</p>;
  return (
    <ol className="podglad" aria-label="Punkty listy">
      {w.tresc.punkty.map((p) => (
        <li key={p.id}>
          <details>
            <summary>{p.nazwa}{inne.has(p.id) && ', zmieniony'}</summary>
            <dl>
              {p.rodzaj && <><dt>{POLA_PUNKTU.rodzaj}</dt><dd>{NAZWY_RODZAJOW[p.rodzaj]}</dd></>}
              {p.sygnal && <><dt>{POLA_PUNKTU.sygnal}</dt><dd>{NAZWY_SYGNALOW[p.sygnal]}</dd></>}
              <dt>{POLA_PUNKTU.pytanie}</dt><dd>{p.pytanie}</dd>
              <dt>{POLA_PUNKTU.podstawa}</dt><dd>{p.podstawa}</dd>
              <dt>{POLA_PUNKTU.przepisy}</dt><dd>{(p.przepisy ?? []).map(przepis).join('; ')}</dd>
              <dt>{POLA_PUNKTU.waga}</dt><dd>{NAZWY_WAG[p.waga]}</dd>
              <dt>{POLA_PUNKTU.frazy}</dt><dd>{p.frazy.join(', ')}</dd>
              <dt>{POLA_PUNKTU.warunek}</dt><dd>{p.warunek}</dd>
              {p.wzor && <><dt>{POLA_PUNKTU.wzor}</dt><dd>{p.wzor}</dd></>}
            </dl>
          </details>
        </li>
      ))}
    </ol>
  );
}

/** Przejście w panelu zatrzymuje okno, a zamknięcie i przeładowanie karty ostrzeżenie przeglądarki. */
function OchronaZmian({ niezapisany }: { niezapisany: boolean }) {
  const przejscie = useBlocker(niezapisany);
  useEffect(() => {
    if (!niezapisany) return;
    const ostrzez = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', ostrzez);
    return () => window.removeEventListener('beforeunload', ostrzez);
  }, [niezapisany]);
  if (przejscie.state !== 'blocked') return null;
  return (
    <Okno tytul="Wyjść bez zapisu?" zamknij={() => przejscie.reset()}>
      <p>Zmiany w szkicu nie są zapisane.</p>
      <div className="przyciski">
        <button type="button" className="przycisk" onClick={() => przejscie.reset()}>Zostań</button>
        <button type="button" className="przycisk przycisk--drugi" onClick={() => przejscie.proceed()}>Wyjdź bez zapisu</button>
      </div>
    </Okno>
  );
}

function Szczegoly({ w, adres, przepisy, przeglad, swieze, blad, odswiez, wczytaj }: {
  w: WersjaListy;
  adres: string;
  przepisy: ReturnType<typeof usePrzepisy>;
  przeglad: Przeglad;
  /** Bez tego `w` jest z pamięci: można czytać, a edycja, testy i publikacja czekają na odczyt. */
  swieze: boolean;
  /** Ostatnie odświeżenie się nie udało, więc `w` może być sprzed zapisu. */
  blad: boolean;
  odswiez: () => Promise<void>;
  wczytaj: () => Promise<WersjaListy | undefined>;
}) {
  const ekspert = useRola('ekspert');
  const zatwierdza = useRola('zatwierdzajacy');
  const nazwy: Nazwy = { przepis: przepisy.opis, punktOgolny: przeglad.nazwa };
  const zapisSzkicu = useZapis();
  const zapisPublikacji = useZapis();
  const [postep, ustawPostep] = useState<number>();
  const testuje = postep !== undefined;
  const zapis = useZapis();
  const [wybrany, wybierz] = useState<string>();
  const [niezapisany, ustawNiezapisany] = useState(false);
  // Edytor bierze nowy odczyt tylko bez niezapisanych zmian. Inaczej zostaje przy swojej rewizji, a zapis pokaże konflikt.
  const [edytowana, ustawEdytowana] = useState(w);
  if (edytowana !== w && !niezapisany) ustawEdytowana(w);
  const szkic = w.stan === 'szkic';
  const ile = zmienione(w.tresc, w.poprzednia?.tresc).size;
  return (
    <>
      <div className="naglowek">
        <h1>{w.lista.nazwa}, {szkic ? `szkic wersji ${w.numer}` : `wersja ${w.numer}`}</h1>
        <span className={`stan stan--${w.stan}`}>{opisStanu(w)}</span>
      </div>
      <p>
        {w.obowiazujaca
          ? szkic
            ? `Klienci pracują na wersji ${w.obowiazujaca} do czasu publikacji.`
            : `Klienci pracują na wersji ${w.obowiazujaca}.`
          : szkic && !w.poprzednia
            ? 'Klienci zobaczą tę listę dopiero po publikacji.'
            : BRAK_WERSJI}
        {w.poprzednia && ` Zmienione punkty: ${ile}.`}
        {!szkic && w.obowiazuje_od && ` Data publikacji: ${chwila(w.obowiazuje_od)}.`}
      </p>
      <Komunikat zapis={zapis} />
      <OchronaZmian niezapisany={niezapisany} />
      <ZmianyOdPoprzedniej w={w} nazwy={nazwy} />
      {szkic && ekspert && !swieze ? (
        // Nieudany odczyt pokazuje komunikat u góry strony.
        !blad && <Ladowanie blad={undefined} ponow={() => void odswiez()} />
      ) : szkic && ekspert ? (
        <EdytorSzkicu
          // Nowa rewizja to nowa treść z bazy.
          key={edytowana.rewizja}
          w={edytowana}
          adres={adres}
          zapis={zapisSzkicu}
          // Po zapisie bez odczytu edytor ma starą rewizję. Niezapisana treść po konflikcie zostaje dostępna.
          zablokowany={zapisPublikacji.trwa || testuje || (blad && !niezapisany)}
          przepisy={przepisy}
          przeglad={przeglad}
          wybrany={wybrany}
          wybierz={wybierz}
          wczytaj={wczytaj}
          zmieniony={ustawNiezapisany}
        />
      ) : (
        <>
          <p>Stan prawny na dzień {data(w.tresc.stan_prawny)}.{w.powod && ` Ostatni powód zmiany: ${w.powod}`}</p>
          <Podglad w={w} przepis={przepisy.opis} />
          <PodgladRodzaju w={w} nazwy={nazwy} />
        </>
      )}
      {szkic && (
        <section className="ramka" aria-labelledby="publikacja">
          <h2 id="publikacja">Publikacja wersji {w.numer}</h2>
          <Testy
            w={w}
            adres={adres}
            niezapisany={niezapisany}
            swieze={swieze}
            postep={postep}
            ustawPostep={ustawPostep}
            odswiez={odswiez}
          />
          <Publikacja
            w={w}
            adres={adres}
            zapis={zapisPublikacji}
            zablokowany={zapisSzkicu.trwa || testuje || blad || !swieze}
            niezapisany={niezapisany}
            odswiez={odswiez}
            gotowe={zapis.ustawWynik}
          />
        </section>
      )}
      {w.stan === 'opublikowana' && zatwierdza && (
        <Wycofanie w={w} adres={adres} swieze={swieze} odswiez={odswiez} gotowe={zapis.ustawWynik} />
      )}
    </>
  );
}

/** Wybór listy z makiety: prowadzi do najnowszej wersji wybranej listy. */
function WyborListy({ lista, listy }: { lista: string; listy: ListaKontrolna[] | undefined }) {
  const idz = useNavigate();
  const id = useId();
  const zWersja = listy?.filter((l) => l.wersje.length > 0) ?? [];
  if (zWersja.length < 2) return null;
  return (
    <div className="pole waski">
      <label htmlFor={id}>Lista</label>
      <select
        id={id}
        value={lista}
        onChange={(e) => void idz(`/listy/${e.target.value}/wersje/${zWersja.find((l) => l.id === e.target.value)!.wersje[0]!.numer}`)}
      >
        {zWersja.map((l) => <option key={l.id} value={l.id}>{l.nazwa}</option>)}
      </select>
    </div>
  );
}

export function Wersja() {
  const { id = '', wersja = '' } = useParams();
  const adres = `/api/redakcja/listy/${id}/wersje/${wersja}`;
  const { dane, blad, swieze, odswiez, wczytaj } = useDane<WersjaListy>(adres);
  // Tutaj, a nie w szczegółach: wychodzą razem z wersją, a lista list jest jedna dla wyboru listy i przeglądu.
  const listy = useDane<ListaKontrolna[]>('/api/redakcja/listy');
  const { odswiez: odswiezListy } = listy;
  // Wybór innej listy nie zamyka strony, a wersje mogły się zmienić przez publikację albo wycofanie. Przy pierwszym
  // wejściu to samo zapytanie jest już w toku, więc drugie nie wychodzi.
  useEffect(() => void odswiezListy(), [adres, odswiezListy]);
  const przepisy = usePrzepisy();
  const przeglad = usePrzeglad(listy, id);
  const ponow = () => void odswiez();
  return (
    <>
      <p><Link to="/listy">Wszystkie listy</Link></p>
      <WyborListy lista={id} listy={listy.dane} />
      {dane ? (
        <>
          <BladOdswiezenia blad={blad} ponow={ponow} />
          <Szczegoly
            key={adres}
            w={dane}
            adres={adres}
            przepisy={przepisy}
            przeglad={przeglad}
            swieze={swieze}
            blad={blad !== undefined}
            odswiez={odswiez}
            wczytaj={wczytaj}
          />
        </>
      ) : (
        <Ladowanie blad={blad} ponow={ponow} />
      )}
    </>
  );
}
