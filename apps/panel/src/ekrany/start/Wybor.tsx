import type { ListaPaneluWersji2, SprawdzenieZHistoriiWersji2, Uprawnienia } from '@redacta/kontrakt';
import { Button, Field, Radio, RadioGroup, Select } from '@fluentui/react-components';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Akcje, Alert, Naglowek, Powrot, Przycisk } from '../../komponenty.tsx';
import { ocen, type Odczyt } from '../../odczyt/dokument.ts';
import {
  czyOgolna, czySzczegolowa, dzisWWarszawie, odczytaj, punktyNaDzien, rozpocznij, type ListaOgolna, type ListaSzczegolowa,
  type Sprawdzenie, type WynikStartu, type Zakres,
} from '../../odczyt/sprawdzenie.ts';
import { useSesja } from '../../sesja/kontekst.ts';
import { BladZadania } from '../../sesja/klient.ts';
import { useSprawdzenie } from '../../sprawdzenie/kontekst.tsx';
import { rozpoznaj } from '../../sprawdzenie/wynik.ts';
import { TEKSTY } from '../../teksty.ts';
import { useWord } from '../../word/kontekst.ts';
import { Poprzednie } from './Poprzednie.tsx';
import { bezWersji, liczbaPunktow, opisRozpoznania, ostrzezenie, TEKSTY_STARTU, TEKSTY_WYBORU } from './teksty.ts';

type Sposob = 'ogolnie' | 'szczegolowo';

/** Przegląd i listy z API. Każde sprawdzenie dostępu, np. po powrocie do panelu, pobiera je od nowa (W-06/K4, K5). */
function useListy(uprawnienia: Uprawnienia) {
  const { sesja } = useSesja();
  /** `dla`: sprawdzenie dostępu, na które przyszła odpowiedź. Inne niż bieżące oznacza, że listy się wczytują. */
  const [stan, ustawStan] = useState<{ listy?: ListaPaneluWersji2[]; blad?: boolean; dla?: Uprawnienia }>({});
  const ostatnie = useRef(0);
  const pobierz = useCallback(async () => {
    const moje = (ostatnie.current += 1);
    let nowy: typeof stan;
    try {
      nowy = { listy: await sesja.listy(), dla: uprawnienia };
    } catch (blad) {
      if (!(blad instanceof BladZadania)) throw blad;
      nowy = { blad: true, dla: uprawnienia };
    }
    if (moje === ostatnie.current) ustawStan(nowy);
  }, [sesja, uprawnienia]);
  useEffect(() => {
    void pobierz();
  }, [pobierz]);
  const ponow = () => {
    ustawStan(({ listy, blad }) => ({ ...(listy && { listy }), ...(blad && { blad }) }));
    void pobierz();
  };
  return { listy: stan.listy, blad: stan.blad === true, wczytuje: stan.dla !== uprawnienia, ponow };
}

const Opis = ({ nazwa, opis }: { nazwa: string; opis: string }) => (
  <span className="lista">
    <span className="nazwa">{nazwa}</span> <span className="podpis">{opis}</span>
  </span>
);

interface DoSprawdzenia {
  sposob: Sposob;
  szczegolowa: ListaSzczegolowa | undefined;
  ogolna: ListaOgolna | undefined;
  /** Nazwa wybranej listy, której nie ma już w licencji. */
  poza: string | undefined;
  blad: boolean;
  demo: boolean;
}
type Przeszkoda = 'wybierz' | 'listaPozaLicencja' | 'brakList';
/** Dlaczego nie można zacząć. Sam przegląd zastępuje listę spoza licencji (W-18, stany ekranu). */
function przeszkoda({ sposob, szczegolowa, ogolna, poza, blad }: DoSprawdzenia): Przeszkoda | undefined {
  if (blad) return 'brakList';
  if (sposob === 'szczegolowo' && !szczegolowa && !poza) return 'wybierz';
  if (szczegolowa || ogolna) return undefined;
  return poza ? 'listaPozaLicencja' : 'brakList';
}

/** Wybór „Ogólnie” albo „Szczegółowo”, ostrzeżenie o częściach poza sprawdzeniem i odczyt dokumentu (W-18, W-07). */
export function Wybor() {
  const { etap } = useSesja();
  return etap.etap === 'dostep' ? <Formularz uprawnienia={etap.uprawnienia} /> : null;
}

function Formularz({ uprawnienia }: { uprawnienia: Uprawnienia }) {
  const word = useWord();
  const { listy, blad, wczytuje, ponow } = useListy(uprawnienia);
  /** Wybór użytkownika; dopóki go nie ma, działa podpowiedź z dokumentu. */
  const [sposobOsoby, ustawSposob] = useState<Sposob>();
  const [rodzajOsoby, ustawRodzaj] = useState<{ id: string; nazwa: string }>();
  const [dokument, ustawDokument] = useState<Odczyt>();
  /** Sprawdzenie dostępu, przy którym skończył się odczyt wstępny, także nieudany. */
  const [przeczytany, ustawPrzeczytany] = useState<Uprawnienia>();
  const { zglosStart, zacznij, wyczysc, znajdzPoprzednie } = useSprawdzenie();
  const demo = uprawnienia.plan === 'demo';
  const [poprzednie, ustawPoprzednie] = useState<SprawdzenieZHistoriiWersji2[]>();
  const [praca, ustawPrace] = useState<'czytamy' | 'szukamy'>();
  const [komunikat, ustawKomunikat] = useState<
    Exclude<WynikStartu['stan'], 'gotowy'> | 'wybierz' | 'polaczenie' | 'listaPozaLicencja'
  >();
  const [zaDlugi, ustawZaDlugi] = useState(false);
  const poleRodzaju = useRef<HTMLSelectElement>(null);
  const przyciskPonow = useRef<HTMLButtonElement>(null);
  const wToku = useRef(false);
  const naEkranie = useRef(false);
  useEffect(() => {
    naEkranie.current = true;
    return () => {
      naEkranie.current = false;
    };
  }, []);
  /** Word oddaje plik jednemu odczytowi naraz, więc sprawdzenie czeka na odczyt wstępny. */
  const kolejka = useRef<Promise<unknown>>(Promise.resolve());

  const wKolejce = useCallback(<T,>(praca: () => Promise<T>): Promise<T> => {
    const moja = kolejka.current.then(praca);
    kolejka.current = moja.catch(() => {});
    return moja;
  }, []);

  // Odczyt wstępny: rodzaj dokumentu i ostrzeżenie przed „Sprawdź”. Błąd pokaże dopiero sprawdzenie.
  useEffect(() => {
    let aktualny = true;
    void wKolejce(async () => {
      if (!aktualny) return;
      const odczyt = await odczytaj(word);
      if (!aktualny) return;
      ustawPrzeczytany(uprawnienia);
      if (!odczyt) return;
      ustawDokument(odczyt);
      // Po wygaśnięciu historia jest zablokowana (W-04 R5). Na odpowiedź serwera nie czeka odczyt dokumentu.
      if (ocen(odczyt) === 'pusty' || uprawnienia.stan === 'wygasla') return;
      void znajdzPoprzednie(odczyt).then((p) => {
        if (aktualny) ustawPoprzednie(p);
      });
    });
    return () => {
      aktualny = false;
    };
  }, [word, uprawnienia, wKolejce, znajdzPoprzednie]);

  const szczegolowe = useMemo(() => (listy ?? []).filter(czySzczegolowa), [listy]);
  const ogolna = listy?.find(czyOgolna);
  // Rozpoznany rodzaj zostaje na tym komputerze: na serwer idzie tylko lista, której osoba użyje (W-18/R10).
  const rozpoznanie = useMemo(
    () => (listy && dokument && ocen(dokument) !== 'pusty' ? rozpoznaj(dokument, szczegolowe) : undefined),
    [listy, dokument, szczegolowe],
  );
  const pewny = rozpoznanie?.pewnosc === 'pewna' ? rozpoznanie.listy[0] : undefined;
  const sposob = sposobOsoby ?? (pewny ? 'szczegolowo' : 'ogolnie');
  const rodzaj = rodzajOsoby?.id ?? pewny;
  const wybranaLista = szczegolowe.find((l) => l.id === rodzaj);
  const szczegolowa = sposob === 'szczegolowo' ? wybranaLista : undefined;
  const poza =
    sposob === 'szczegolowo' && rodzajOsoby && listy && !listy.some((l) => l.id === rodzajOsoby.id)
      ? rodzajOsoby.nazwa
      : undefined;
  const uwaga = dokument && ostrzezenie(dokument.pominiete);
  const bladPrzegladu = !blad && listy !== undefined && !ogolna;

  const wybor = useMemo<DoSprawdzenia>(
    () => ({ sposob, szczegolowa, ogolna, poza, blad, demo }),
    [sposob, szczegolowa, ogolna, poza, blad, demo],
  );
  /** Wybór znany od razu albo ostateczny: po listach i odczycie wstępnym. Błąd list kończy czekanie wcześniej. */
  const znany = dokument !== undefined || sposobOsoby === 'ogolnie' || rodzajOsoby !== undefined;
  const ustalony =
    (znany && listy !== undefined && !poza && przeszkoda(wybor) === undefined) ||
    (!wczytuje && (blad || przeczytany === uprawnienia));
  const poUstaleniu = useRef<(w: DoSprawdzenia) => void>(undefined);
  useEffect(() => {
    if (ustalony) poUstaleniu.current?.(wybor);
  }, [ustalony, wybor]);

  /** W demo wynik zastąpi dopiero następny: po wykorzystaniu limitu nie dałoby się go odtworzyć (W-22/R6). */
  function odrzucWynik() {
    if (!demo) wyczysc();
    ustawKomunikat(undefined);
  }

  function przerwij(powod?: typeof komunikat) {
    wToku.current = false;
    ustawPrace(undefined);
    ustawKomunikat(powod);
  }

  /** Dopiero po udanym odczycie, więc nieudany nie zużywa demo (W-22/K4). Zwraca kod odmowy. */
  const zglos = (lista: string) =>
    zglosStart(lista).then(
      () => undefined,
      (b: unknown) => (b instanceof BladZadania ? b.kod : 'nieznany'),
    );

  async function sprawdz(zakres: Zakres) {
    if (wToku.current) return;
    odrzucWynik();
    wToku.current = true;
    ustawPrace('czytamy');
    // Kliknięcie przed końcem wczytywania czeka i bierze dane z chwili, gdy wybór jest znany (#68).
    const wybrane = ustalony ? wybor : await new Promise<DoSprawdzenia>((ok) => (poUstaleniu.current = ok));
    if (!naEkranie.current) return;
    const powod = przeszkoda(wybrane);
    if (powod === 'brakList') {
      // Na ekranie jest już komunikat z „Spróbuj ponownie”.
      przerwij();
      przyciskPonow.current?.focus();
      return;
    }
    if (powod) {
      przerwij(powod);
      poleRodzaju.current?.focus();
      return;
    }
    const wynik = await wKolejce(() => rozpocznij(word, wybrane, zakres));
    // Osoba przeszła na inny ekran albo się wylogowała, więc nie zabieramy jej do wyniku.
    if (!naEkranie.current) return;
    if (wynik.stan === 'gotowy') {
      let { poza } = wybrane;
      let sprawdzenia = wynik.sprawdzenia;
      if (wybrane.demo) {
        let odmowa = await zglos(sprawdzenia[0]!.lista.id);
        const przeglad = sprawdzenia.flatMap((s): Sprawdzenie[] => (s.sygnaly ? [{ ...s, zastapione: [] }] : []));
        if (odmowa === 'lista_spoza_licencji' && wybrane.szczegolowa && przeglad.length > 0) {
          poza = wybrane.szczegolowa.nazwa;
          sprawdzenia = przeglad;
          odmowa = await zglos(przeglad[0]!.lista.id);
        }
        if (!naEkranie.current) return;
        if (odmowa === 'limit_demo') {
          window.location.hash = '/koniec-demo';
          return;
        }
        if (odmowa !== undefined) {
          przerwij(odmowa === 'lista_spoza_licencji' ? 'listaPozaLicencja' : 'polaczenie');
          return;
        }
      }
      ustawPrace('szukamy');
      // Długi dokument zajmuje panel nawet na 2 sekundy, dlatego najpierw komunikat.
      await new Promise((ok) => setTimeout(ok, 50));
      if (!naEkranie.current) return;
      zacznij(sprawdzenia, poza);
      window.location.hash = '/wyniki';
      return;
    }
    przerwij(wynik.stan);
    if (zakres === 'zaznaczenie') return;
    ustawZaDlugi(wynik.stan === 'za_dlugi');
    if (wynik.odczyt) ustawDokument(wynik.odczyt);
  }

  const nazwy = (lista: ListaSzczegolowa[]) => lista.map((l) => l.nazwa);
  return (
    <div className="ekran">
      <Powrot href="#/" cel="Start" />
      <Naglowek id="sposob">{TEKSTY_WYBORU.tytul}</Naglowek>
      <p role="status" className={rozpoznanie ? 'ramka' : ''}>
        {rozpoznanie &&
          opisRozpoznania(
            rozpoznanie.pewnosc, nazwy(szczegolowe.filter((l) => rozpoznanie.listy.includes(l.id))), nazwy(szczegolowe),
            szczegolowa !== undefined && szczegolowa.id === pewny,
          )}
      </p>
      <Alert>{blad ? TEKSTY_WYBORU.bladList : bladPrzegladu && TEKSTY_WYBORU.bladPrzegladu}</Alert>
      {(blad || bladPrzegladu) && <Button ref={przyciskPonow} onClick={ponow}>{TEKSTY.ponow}</Button>}
      {listy && (
        <>
          <RadioGroup
            aria-labelledby="sposob"
            className="listy"
            value={sposob}
            onChange={(_, { value }) => {
              ustawSposob(value as Sposob);
              // Wynik poprzedniego wyboru nie może wyglądać jak wynik nowego.
              odrzucWynik();
            }}
          >
            <Radio
              value="ogolnie"
              className={sposob === 'ogolnie' ? 'wybrana' : ''}
              label={<Opis nazwa={TEKSTY_WYBORU.ogolnie} opis={TEKSTY_WYBORU.opisOgolnie} />}
            />
            <Radio
              value="szczegolowo"
              className={sposob === 'szczegolowo' ? 'wybrana' : ''}
              // Lista, która właśnie zniknęła z licencji, nie może zablokować zaznaczonego wyboru.
              disabled={szczegolowe.length === 0 && sposob !== 'szczegolowo'}
              label={<Opis nazwa={TEKSTY_WYBORU.szczegolowo} opis={TEKSTY_WYBORU.opisSzczegolowo} />}
            />
          </RadioGroup>
          {sposob === 'szczegolowo' && (
            <Field label={TEKSTY_WYBORU.rodzaj}>
              <Select
                ref={poleRodzaju}
                value={wybranaLista?.id ?? ''}
                aria-invalid={komunikat === 'wybierz'}
                aria-describedby="blad-wyboru opis-listy"
                onChange={(_, { value }) => {
                  const lista = szczegolowe.find((l) => l.id === value);
                  ustawRodzaj(lista && { id: lista.id, nazwa: lista.nazwa });
                  // Zostaje „Szczegółowo”, także gdy podpowiedź z dokumentu się zmieni.
                  ustawSposob('szczegolowo');
                  odrzucWynik();
                }}
              >
                {!wybranaLista && <option value="">{poza ?? TEKSTY_WYBORU.wybierzRodzaj}</option>}
                {szczegolowe.map((l) => <option key={l.id} value={l.id}>{l.nazwa}</option>)}
              </Select>
            </Field>
          )}
          {szczegolowa && (
            <p id="opis-listy" className="podpis">
              {liczbaPunktow(punktyNaDzien(szczegolowa, dzisWWarszawie()).length)}, wersja {szczegolowa.wersja}
            </p>
          )}
        </>
      )}
      {listy?.filter((l) => l.rodzaj === 'szczegolowa' && !czySzczegolowa(l)).map((l) => <p key={l.id}>{bezWersji(l.nazwa)}</p>)}
      <div role="status">
        {uwaga && (
          <section className="uwaga">
            <h2>
              <span aria-hidden="true">⚠︎ </span>
              {uwaga.tytul}
            </h2>
            <p>{uwaga.tresc}</p>
          </section>
        )}
      </div>
      {!uwaga && (
        <section aria-labelledby="czego-nie">
          <h2 id="czego-nie">{TEKSTY_WYBORU.czegoNieTytul}</h2>
          <p>{TEKSTY_WYBORU.czegoNie}</p>
        </section>
      )}
      <p className="podpis">{TEKSTY_STARTU.lokalnie}</p>
      {poprzednie && listy && <Poprzednie zapisy={poprzednie} listy={listy} />}
      <Akcje>
        <Alert id="blad-wyboru">{komunikat && TEKSTY_WYBORU[komunikat]}</Alert>
        <p role="status">
          {praca && TEKSTY_WYBORU[praca]}
        </p>
        <Przycisk appearance="primary" trwa={praca !== undefined} onClick={() => void sprawdz('dokument')}>
          {TEKSTY_WYBORU.sprawdz}
        </Przycisk>
        {zaDlugi && (
          <Przycisk trwa={praca !== undefined} onClick={() => void sprawdz('zaznaczenie')}>
            {TEKSTY_WYBORU.sprawdzZaznaczenie}
          </Przycisk>
        )}
      </Akcje>
    </div>
  );
}
