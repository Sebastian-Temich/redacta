import type { ListaPanelu, SprawdzenieZHistorii, Uprawnienia } from '@redacta/kontrakt';
import { Button, Radio, RadioGroup } from '@fluentui/react-components';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Akcje, Alert, Naglowek, Przycisk } from '../../komponenty.tsx';
import { ocen, wygladaNaPowierzenie, type Pominiete } from '../../odczyt/dokument.ts';
import {
  dzisWWarszawie, maWersje, odczytaj, punktyNaDzien, rozpocznij, type WynikStartu, type Zakres,
} from '../../odczyt/sprawdzenie.ts';
import { useSesja } from '../../sesja/kontekst.ts';
import { BladZadania } from '../../sesja/klient.ts';
import { useSprawdzenie } from '../../sprawdzenie/kontekst.tsx';
import { data, TEKSTY } from '../../teksty.ts';
import { useWord } from '../../word/kontekst.ts';
import { zmianaListy } from '../konto/teksty.ts';
import { useKonto } from '../konto/useKonto.ts';
import { Poprzednie } from './Poprzednie.tsx';
import { bezWersji, liczbaPunktow, ostrzezenie, TEKSTY_PLANU, TEKSTY_STARTU } from './teksty.ts';

const POWIERZENIE = 'umowa_powierzenia';
/** Podpisy z makiety; nazwy i wersje dostępnych list podaje API. */
const PODPISY: Record<string, string> = { [POWIERZENIE]: 'Art. 28 RODO' };
const WKROTCE = [
  { nazwa: 'Klauzula informacyjna', podpis: 'Art. 13 i 14 RODO' },
  { nazwa: 'Polityka korzystania z AI', podpis: 'AI Act i RODO' },
];

function Plan({ organizacja, jednostka, plan, wazna_do }: Uprawnienia) {
  const wiersze: [string, string | null][] = [
    [TEKSTY_PLANU.organizacja, organizacja],
    [TEKSTY_PLANU.jednostka, jednostka],
    [TEKSTY_PLANU.plan, plan && TEKSTY_PLANU.plany[plan]],
    [TEKSTY_PLANU.waznyDo, wazna_do && data(wazna_do)],
  ];
  return (
    <dl className="plan">
      {wiersze.map(([nazwa, wartosc]) => wartosc && (
        <div key={nazwa}>
          <dt>{nazwa}</dt>
          <dd>{wartosc}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Listy z API. Każde sprawdzenie dostępu, np. po powrocie do panelu, pobiera je od nowa (W-06/K4, K5). */
function useListy(uprawnienia: Uprawnienia) {
  const { sesja } = useSesja();
  /** `dla`: sprawdzenie dostępu, na które przyszła odpowiedź. Inne niż bieżące oznacza, że listy się wczytują. */
  const [stan, ustawStan] = useState<{ listy?: ListaPanelu[]; blad?: boolean; dla?: Uprawnienia }>({});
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
  return { listy: stan.listy, blad: stan.blad, wczytuje: stan.dla !== uprawnienia, ponow };
}

const Opis = ({ nazwa, children }: { nazwa: string; children: ReactNode }) => (
  <span className="lista">
    <span className="nazwa">{nazwa}</span> <span className="podpis">{children}</span>
  </span>
);

/** Wybór listy, ostrzeżenie o częściach poza sprawdzeniem i odczyt dokumentu (W-07). */
export function Start() {
  const { etap } = useSesja();
  return etap.etap === 'dostep' ? <Wybor uprawnienia={etap.uprawnienia} /> : null;
}

function Wybor({ uprawnienia }: { uprawnienia: Uprawnienia }) {
  const word = useWord();
  const { listy, blad, wczytuje, ponow } = useListy(uprawnienia);
  const { dane: konto } = useKonto(uprawnienia);
  /** Wybór użytkownika; dopóki go nie ma, działa podpowiedź z dokumentu. */
  const [wybrana, ustawWybrana] = useState<string>();
  const [dokument, ustawDokument] = useState<{ pominiete: Pominiete; powierzenie: boolean; pusty: boolean }>();
  /** Sprawdzenie dostępu, przy którym skończył się odczyt wstępny, także nieudany. */
  const [przeczytany, ustawPrzeczytany] = useState<Uprawnienia>();
  const { zglosStart, zacznij, wyczysc, znajdzPoprzednie } = useSprawdzenie();
  const demo = uprawnienia.plan === 'demo';
  const [poprzednie, ustawPoprzednie] = useState<SprawdzenieZHistorii>();
  const [praca, ustawPrace] = useState<'czytamy' | 'szukamy'>();
  const [komunikat, ustawKomunikat] = useState<
    Exclude<WynikStartu['stan'], 'gotowy'> | 'wybierz' | 'polaczenie' | 'listaPozaLicencja'
  >();
  const [zaDlugi, ustawZaDlugi] = useState(false);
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

  // Odczyt wstępny: podpowiedź listy i ostrzeżenie przed „Sprawdź dokument”. Błąd pokaże dopiero sprawdzenie.
  useEffect(() => {
    let aktualny = true;
    void wKolejce(async () => {
      if (!aktualny) return;
      const odczyt = await odczytaj(word);
      if (!aktualny) return;
      ustawPrzeczytany(uprawnienia);
      if (!odczyt) return;
      const pusty = ocen(odczyt) === 'pusty';
      ustawDokument({ pominiete: odczyt.pominiete, powierzenie: wygladaNaPowierzenie(odczyt), pusty });
      // Po wygaśnięciu historia jest zablokowana (W-04 R5). Na odpowiedź serwera nie czeka odczyt dokumentu.
      if (pusty || uprawnienia.stan === 'wygasla') return;
      void znajdzPoprzednie(odczyt).then((p) => {
        if (aktualny) ustawPoprzednie(p);
      });
    });
    return () => {
      aktualny = false;
    };
  }, [word, uprawnienia, wKolejce, znajdzPoprzednie]);

  const dostepne = (listy ?? []).filter(maWersje);
  const podpowiedz = dokument?.powierzenie ? POWIERZENIE : undefined;
  const lista = dostepne.find((l) => l.id === (wybrana ?? podpowiedz));
  const niePasuje = dokument && !dokument.powierzenie && !dokument.pusty && dostepne.some((l) => l.id === POWIERZENIE);
  const uwaga = dokument && ostrzezenie(dokument.pominiete);

  /** Wybór znany od razu albo ostateczny: po listach i odczycie wstępnym. Błąd list kończy czekanie wcześniej. */
  const ustalony = lista !== undefined || (!wczytuje && (blad === true || przeczytany === uprawnienia));
  const wybor = { lista, blad, demo };
  const poUstaleniu = useRef<(w: typeof wybor) => void>(undefined);
  useEffect(() => {
    if (ustalony) poUstaleniu.current?.({ lista, blad, demo });
  }, [ustalony, lista, blad, demo]);

  /** W demo wynik zastąpi dopiero następny: po wykorzystaniu limitu nie dałoby się go odtworzyć (W-22/R6). */
  function odrzucWynik() {
    if (!demo) wyczysc();
    ustawKomunikat(undefined);
  }

  async function sprawdz(zakres: Zakres) {
    if (wToku.current) return;
    odrzucWynik();
    wToku.current = true;
    ustawPrace('czytamy');
    // Kliknięcie przed końcem wczytywania czeka i bierze dane z chwili, gdy wybór jest znany (#68).
    const { lista, blad, demo } = ustalony ? wybor : await new Promise<typeof wybor>((ok) => (poUstaleniu.current = ok));
    if (!naEkranie.current) return;
    if (!lista) {
      wToku.current = false;
      ustawPrace(undefined);
      // Przy błędzie list na ekranie jest już komunikat z „Spróbuj ponownie”.
      if (!blad) ustawKomunikat('wybierz');
      return;
    }
    const wynik = await wKolejce(() => rozpocznij(word, lista, zakres));
    // Osoba przeszła na inny ekran albo się wylogowała, więc nie zabieramy jej do wyniku.
    if (!naEkranie.current) return;
    if (wynik.stan === 'gotowy') {
      // Dopiero po udanym odczycie, więc nieudany nie zużywa demo (W-22/K4).
      if (demo) {
        const odmowa = await zglosStart(lista.id).then(
          () => undefined,
          (b: unknown) => (b instanceof BladZadania ? b.kod : 'nieznany'),
        );
        if (!naEkranie.current) return;
        if (odmowa === 'limit_demo') {
          window.location.hash = '/koniec-demo';
          return;
        }
        if (odmowa !== undefined) {
          wToku.current = false;
          ustawPrace(undefined);
          ustawKomunikat(odmowa === 'lista_spoza_licencji' ? 'listaPozaLicencja' : 'polaczenie');
          return;
        }
      }
      ustawPrace('szukamy');
      // Długi dokument zajmuje panel nawet na 2 sekundy, dlatego najpierw komunikat.
      await new Promise((ok) => setTimeout(ok, 50));
      if (!naEkranie.current) return;
      zacznij(wynik.sprawdzenie);
      window.location.hash = '/wyniki';
      return;
    }
    wToku.current = false;
    ustawPrace(undefined);
    ustawKomunikat(wynik.stan);
    if (zakres === 'zaznaczenie') return;
    ustawZaDlugi(wynik.stan === 'za_dlugi');
    if (wynik.odczyt) {
      ustawDokument({
        pominiete: wynik.odczyt.pominiete,
        powierzenie: wygladaNaPowierzenie(wynik.odczyt),
        pusty: wynik.stan === 'pusty',
      });
    }
  }

  return (
    <div className="ekran">
      <Naglowek>{TEKSTY_STARTU.tytul}</Naglowek>
      <p>{TEKSTY_STARTU.wybor}</p>
      <p className="podpis">{TEKSTY_STARTU.lokalnie}</p>
      <Alert>{blad && TEKSTY_STARTU.bladList}</Alert>
      {blad && <Button onClick={ponow}>{TEKSTY.ponow}</Button>}
      {listy && (
        <RadioGroup
          aria-label={TEKSTY_STARTU.listy}
          className="listy"
          value={lista?.id ?? ''}
          onChange={(_, { value }) => {
            ustawWybrana(value);
            // Wynik poprzedniej listy nie może wyglądać jak wynik nowej.
            odrzucWynik();
          }}
        >
          {dostepne.map((l) => (
            <Radio
              key={l.id}
              value={l.id}
              className={l === lista ? 'wybrana' : ''}
              label={
                <Opis nazwa={l.nazwa}>
                  {[PODPISY[l.id], liczbaPunktow(punktyNaDzien(l, dzisWWarszawie()).length), `wersja ${l.wersja}`]
                    .filter(Boolean)
                    .join(', ')}
                </Opis>
              }
            />
          ))}
          {WKROTCE.filter((w) => !listy.some((l) => l.nazwa === w.nazwa)).map((w) => (
            <Radio key={w.nazwa} value={w.nazwa} disabled label={<Opis nazwa={w.nazwa}>{w.podpis}, {TEKSTY_STARTU.wkrotce}</Opis>} />
          ))}
        </RadioGroup>
      )}
      {listy?.filter((l) => !maWersje(l)).map((l) => <p key={l.id}>{bezWersji(l.nazwa)}</p>)}
      {/* W-08/R6. Bez tych danych start działa dalej, a błąd pokazuje „Moje konto”. */}
      <div role="status">
        {konto?.konto.zmiany.map((z) => <p key={z.lista} className="uwaga">{zmianaListy(z)}</p>)}
      </div>
      <p role="status">{niePasuje && TEKSTY_STARTU.niePasuje}</p>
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
        <section className="ramka" aria-labelledby="czego-nie">
          <h2 id="czego-nie">{TEKSTY_STARTU.czegoNieTytul}</h2>
          <p>{TEKSTY_STARTU.czegoNie}</p>
        </section>
      )}
      {poprzednie && listy && <Poprzednie sprawdzenie={poprzednie} listy={listy} />}
      <Plan {...uprawnienia} />
      <Akcje>
        <Alert>{komunikat && TEKSTY_STARTU[komunikat]}</Alert>
        <p role="status">
          {praca && TEKSTY_STARTU[praca]}
        </p>
        <Przycisk appearance="primary" trwa={praca !== undefined} onClick={() => void sprawdz('dokument')}>
          {TEKSTY_STARTU.sprawdzDokument}
        </Przycisk>
        {zaDlugi && (
          <Przycisk trwa={praca !== undefined} onClick={() => void sprawdz('zaznaczenie')}>
            {TEKSTY_STARTU.sprawdzZaznaczenie}
          </Przycisk>
        )}
      </Akcje>
    </div>
  );
}
