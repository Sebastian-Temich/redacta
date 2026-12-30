import type { DokumentTestu, PublikacjaDane, TrescListy, WersjaListy } from '@redacta/kontrakt';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useBlocker, useNavigate, useParams } from 'react-router';
import { zadanie } from '../api.ts';
import {
  BladOdswiezenia, bladPola, Formularz, Komunikat, Ladowanie, Okno, Pole, PoleTekstowe, sukces, Tabela, useDane, useZapis,
  type Wynik, type Zapis,
} from '../komponenty.tsx';
import { BLAD_TESTOW, BRAK_WERSJI, chwila, data, liczba, NAZWY_WAG, STANY_PUNKTU } from '../komunikaty.ts';
import { useRola } from '../sesja.tsx';
import { EdytorSzkicu, usePrzepisy } from './EdytorSzkicu.tsx';
import { opisStanu } from './Listy.tsx';
import { POLA_PUNKTU, zmienione } from './roznice.ts';

/** Punkty z wynikiem innym niż oczekiwany albo innym niż w poprzedniej wersji. */
function PorownanieWynikow({ dokumenty, tresc }: { dokumenty: DokumentTestu[]; tresc: TrescListy }) {
  const wiersze = dokumenty.flatMap((d) =>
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

function Testy({ w, adres, niezapisany, postep, ustawPostep, odswiez }: {
  w: WersjaListy;
  adres: string;
  niezapisany: boolean;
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

  const stan =
    ocena.dokumenty === 0
      ? 'Dodaj umowy testowe, aby uruchomić testy.'
      : ocena.sprawdzone < ocena.dokumenty
        ? `Sprawdzone dokumenty: ${ocena.sprawdzone} z ${ocena.dokumenty}.`
        : ocena.zaliczone
          ? 'Testy przeszły. Możesz przekazać wersję do zatwierdzenia.'
          : `${liczba(ocena.rozne, 'wynik różni', 'wyniki różnią', 'wyników różni')} się od oczekiwanych. Popraw szkic albo oczekiwany wynik.`;
  return (
    <>
      <h3>Testy na dokumentach wzorcowych</h3>
      <p role="status">{postep === undefined ? stan : `Testujemy: ${postep} z ${dokumenty.length} dokumentów`}</p>
      {awaria && <p className="pole__blad" role="alert">{BLAD_TESTOW}</p>}
      {ocena.dokumenty === 0 && <p><Link to="/dokumenty-testowe">Dokumenty testowe</Link></p>}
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
            disabled={niezapisany}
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
        ? 'Uruchom testy, aby odblokować zatwierdzenie.'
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

function Wycofanie({ w, adres, odswiez, gotowe }: {
  w: WersjaListy;
  adres: string;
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
      <button type="button" className="przycisk przycisk--drugi" onClick={() => ustawOtwarte(true)}>Wycofaj</button>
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

function Szczegoly({ w, adres, blad, odswiez, wczytaj }: {
  w: WersjaListy;
  adres: string;
  /** Ostatnie odświeżenie się nie udało, więc `w` może być sprzed zapisu. */
  blad: boolean;
  odswiez: () => Promise<void>;
  wczytaj: () => Promise<WersjaListy | undefined>;
}) {
  const ekspert = useRola('ekspert');
  const zatwierdza = useRola('zatwierdzajacy');
  const przepisy = usePrzepisy();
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
      {szkic && ekspert ? (
        <EdytorSzkicu
          // Nowa rewizja to nowa treść z bazy.
          key={edytowana.rewizja}
          w={edytowana}
          adres={adres}
          zapis={zapisSzkicu}
          // Po zapisie bez odczytu edytor ma starą rewizję. Niezapisana treść po konflikcie zostaje dostępna.
          zablokowany={zapisPublikacji.trwa || testuje || (blad && !niezapisany)}
          przepisy={przepisy}
          wybrany={wybrany}
          wybierz={wybierz}
          wczytaj={wczytaj}
          zmieniony={ustawNiezapisany}
        />
      ) : (
        <>
          <p>Stan prawny na dzień {data(w.tresc.stan_prawny)}.{w.powod && ` Ostatni powód zmiany: ${w.powod}`}</p>
          <Podglad w={w} przepis={przepisy.opis} />
        </>
      )}
      {szkic && (
        <section className="ramka" aria-labelledby="publikacja">
          <h2 id="publikacja">Publikacja wersji {w.numer}</h2>
          <Testy w={w} adres={adres} niezapisany={niezapisany} postep={postep} ustawPostep={ustawPostep} odswiez={odswiez} />
          <Publikacja
            w={w}
            adres={adres}
            zapis={zapisPublikacji}
            zablokowany={zapisSzkicu.trwa || testuje || blad}
            niezapisany={niezapisany}
            odswiez={odswiez}
            gotowe={zapis.ustawWynik}
          />
        </section>
      )}
      {w.stan === 'opublikowana' && zatwierdza && (
        <Wycofanie w={w} adres={adres} odswiez={odswiez} gotowe={zapis.ustawWynik} />
      )}
    </>
  );
}

/** Wybór listy z makiety: prowadzi do najnowszej wersji wybranej listy. */
function WyborListy({ lista }: { lista: string }) {
  const { dane } = useDane<{ id: string; nazwa: string; wersje: { numer: string }[] }[]>('/api/redakcja/listy');
  const idz = useNavigate();
  const id = useId();
  const zWersja = dane?.filter((l) => l.wersje.length > 0) ?? [];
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
  const { dane, blad, odswiez, wczytaj } = useDane<WersjaListy>(adres);
  const ponow = () => void odswiez();
  return (
    <>
      <p><Link to="/listy">Wszystkie listy</Link></p>
      <WyborListy lista={id} />
      {dane ? (
        <>
          <BladOdswiezenia blad={blad} ponow={ponow} />
          <Szczegoly key={adres} w={dane} adres={adres} blad={blad !== undefined} odswiez={odswiez} wczytaj={wczytaj} />
        </>
      ) : (
        <Ladowanie blad={blad} ponow={ponow} />
      )}
    </>
  );
}
