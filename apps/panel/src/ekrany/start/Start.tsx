import type { ListaPanelu, Uprawnienia } from '@redacta/kontrakt';
import { Button, Radio, RadioGroup, Text } from '@fluentui/react-components';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Naglowek, Przycisk } from '../../komponenty.tsx';
import { ocen, wygladaNaPowierzenie, type Pominiete } from '../../odczyt/dokument.ts';
import {
  dzisWWarszawie, maWersje, odczytaj, punktyNaDzien, rozpocznij, type Sprawdzenie, type WynikStartu, type Zakres,
} from '../../odczyt/sprawdzenie.ts';
import { useSesja } from '../../sesja/kontekst.ts';
import { BladZadania } from '../../sesja/klient.ts';
import { data } from '../../teksty.ts';
import { useWord } from '../../word/kontekst.ts';
import { bezWersji, liczbaPunktow, ostrzezenie, TEKSTY_STARTU } from './teksty.ts';

const POWIERZENIE = 'umowa_powierzenia';
const PLANY = { pokazowy: 'Dostęp pokazowy', organizacja: 'Licencja organizacji' } as const;
/** Podpisy z makiety; nazwy i wersje dostępnych list podaje API. */
const PODPISY: Record<string, string> = { [POWIERZENIE]: 'Art. 28 RODO' };
const WKROTCE = [
  { nazwa: 'Klauzula informacyjna', podpis: 'Art. 13 i 14 RODO' },
  { nazwa: 'Polityka korzystania z AI', podpis: 'AI Act i RODO' },
];

function Plan({ organizacja, jednostka, plan, wazna_do }: Uprawnienia) {
  const wiersze: [string, string | null][] = [
    ['Organizacja', organizacja],
    ['Jednostka', jednostka],
    ['Plan', plan && PLANY[plan]],
    ['Ważny do', wazna_do && data(wazna_do)],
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
  const [stan, ustawStan] = useState<{ listy?: ListaPanelu[]; blad?: boolean }>({});
  const ostatnie = useRef(0);
  const pobierz = useCallback(async () => {
    const moje = (ostatnie.current += 1);
    let nowy: typeof stan;
    try {
      nowy = { listy: await sesja.listy() };
    } catch (blad) {
      if (!(blad instanceof BladZadania)) throw blad;
      nowy = { blad: true };
    }
    if (moje === ostatnie.current) ustawStan(nowy);
  }, [sesja]);
  useEffect(() => {
    void pobierz();
  }, [pobierz, uprawnienia]);
  return { ...stan, pobierz };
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
  const { listy, blad, pobierz } = useListy(uprawnienia);
  /** Wybór użytkownika; dopóki go nie ma, działa podpowiedź z dokumentu. */
  const [wybrana, ustawWybrana] = useState<string>();
  const [dokument, ustawDokument] = useState<{ pominiete: Pominiete; powierzenie: boolean; pusty: boolean }>();
  const [czyta, ustawCzyta] = useState(false);
  const [komunikat, ustawKomunikat] = useState<Exclude<WynikStartu['stan'], 'gotowy'> | 'wybierz'>();
  const [sprawdzenie, ustawSprawdzenie] = useState<Sprawdzenie>();
  const [zaDlugi, ustawZaDlugi] = useState(false);
  const wToku = useRef(false);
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
      if (!aktualny || !odczyt) return;
      ustawDokument({
        pominiete: odczyt.pominiete,
        powierzenie: wygladaNaPowierzenie(odczyt),
        pusty: ocen(odczyt) === 'pusty',
      });
    });
    return () => {
      aktualny = false;
    };
  }, [word, uprawnienia, wKolejce]);

  const dostepne = (listy ?? []).filter(maWersje);
  const podpowiedz = dokument?.powierzenie ? POWIERZENIE : undefined;
  const lista = dostepne.find((l) => l.id === (wybrana ?? podpowiedz));
  const niePasuje = dokument && !dokument.powierzenie && !dokument.pusty && dostepne.some((l) => l.id === POWIERZENIE);
  const uwaga = dokument && ostrzezenie(dokument.pominiete);

  async function sprawdz(zakres: Zakres) {
    if (wToku.current) return;
    ustawSprawdzenie(undefined);
    ustawKomunikat(undefined);
    if (!lista) {
      ustawKomunikat('wybierz');
      return;
    }
    wToku.current = true;
    ustawCzyta(true);
    const wynik = await wKolejce(() => rozpocznij(word, lista, zakres));
    wToku.current = false;
    ustawCzyta(false);
    if (wynik.stan === 'gotowy') ustawSprawdzenie(wynik.sprawdzenie);
    else ustawKomunikat(wynik.stan);
    if (zakres === 'zaznaczenie') return;
    ustawZaDlugi(wynik.stan === 'za_dlugi');
    const odczyt = wynik.stan === 'gotowy' ? wynik.sprawdzenie.odczyt : wynik.odczyt;
    if (odczyt) {
      ustawDokument({
        pominiete: odczyt.pominiete,
        powierzenie: wygladaNaPowierzenie(odczyt),
        pusty: wynik.stan === 'pusty',
      });
    }
  }

  return (
    <div className="ekran">
      <Naglowek>Co sprawdzić w tym dokumencie?</Naglowek>
      <Text as="p">Wybierz listę kontrolną.</Text>
      <Alert>{blad && TEKSTY_STARTU.bladList}</Alert>
      {blad && <Button onClick={() => void pobierz()}>Spróbuj ponownie</Button>}
      {listy && (
        <RadioGroup
          aria-label="Listy kontrolne"
          className="listy"
          value={lista?.id ?? ''}
          onChange={(_, { value }) => {
            ustawWybrana(value);
            ustawKomunikat(undefined);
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
            <Radio key={w.nazwa} value={w.nazwa} disabled label={<Opis nazwa={w.nazwa}>{w.podpis}, Wkrótce</Opis>} />
          ))}
        </RadioGroup>
      )}
      {listy?.filter((l) => !maWersje(l)).map((l) => <Text as="p" key={l.id}>{bezWersji(l.nazwa)}</Text>)}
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
          <h2 id="czego-nie">Czego nie sprawdzimy</h2>
          <p>{TEKSTY_STARTU.czegoNie}</p>
        </section>
      )}
      <Alert>{komunikat && TEKSTY_STARTU[komunikat]}</Alert>
      <Przycisk appearance="primary" trwa={czyta} onClick={() => void sprawdz('dokument')}>
        Sprawdź dokument
      </Przycisk>
      {zaDlugi && (
        <Przycisk trwa={czyta} onClick={() => void sprawdz('zaznaczenie')}>
          Sprawdź zaznaczenie
        </Przycisk>
      )}
      <p role="status">
        {czyta && TEKSTY_STARTU.czytamy}
        {/* Miejsce na pierwszy wynik (W-08): ekran wyników dostanie `sprawdzenie`. */}
        {sprawdzenie &&
          `${sprawdzenie.zakres === 'dokument' ? 'Dokument odczytany' : 'Zaznaczenie odczytane'}. Lista „${sprawdzenie.lista.nazwa}”, wersja ${sprawdzenie.lista.wersja}. Wyniki pokażemy w następnej wersji Redacty.`}
      </p>
      <Plan {...uprawnienia} />
    </div>
  );
}
