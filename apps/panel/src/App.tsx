import { FluentProvider } from '@fluentui/react-components';
import { Suspense, useRef, useSyncExternalStore } from 'react';
import { Brama } from './ekrany/dostep/Brama.tsx';
import { ekrany as wszystkieEkrany, type Ekran } from './ekrany.tsx';
import { PoPierwszymEkranie } from './komponenty.tsx';
import { motyw } from './motyw.ts';
import { TEKSTY } from './teksty.ts';
import type { DokumentWorda } from './word/interfejs.ts';
import { KontekstWorda } from './word/kontekst.ts';
import { wordOffice } from './word/office.ts';

function sluchajAdresu(zmiana: () => void) {
  window.addEventListener('hashchange', zmiana);
  return () => window.removeEventListener('hashchange', zmiana);
}

/**
 * Ekran z adresu po #, a bez niego z ?ekran=. Przyciski na karcie Worda używają ?ekran=, bo Word dopisuje
 * do adresu własne parametry i przy samym # nie wiadomo, po której stronie się znajdą.
 */
export function sciezkaZAdresu({ hash, search }: Pick<Location, 'hash' | 'search'>): string {
  const poHash = hash.slice(1).split('?')[0];
  if (poHash) return poHash;
  const ekran = new URLSearchParams(search).get('ekran');
  return ekran ? `/${ekran}` : '/';
}

const adresPoHash = () => sciezkaZAdresu(window.location);

interface Widok {
  ekrany: [Ekran, ...Ekran[]];
  sciezka: string;
  word: DokumentWorda;
}

export function Powloka({ ekrany, sciezka, word }: Widok) {
  const [start, ...reszta] = ekrany;
  const biezacy = ekrany.find((e) => e.sciezka === sciezka) ?? start;
  const odnosnik = (e: Ekran) => ({ href: `#${e.sciezka}`, 'aria-current': e === biezacy ? ('page' as const) : undefined });
  const poPierwszym = useRef(false);
  const main = useRef<HTMLElement>(null);
  const tresc = (
    <Suspense fallback="Wczytywanie…">
      <biezacy.Widok />
    </Suspense>
  );
  return (
    <FluentProvider theme={motyw} className="panel">
      <PoPierwszymEkranie value={poPierwszym}>
        {/* Adres po # to trasa panelu, więc odnośnik sam przenosi fokus, a adres i historia zostają. */}
        <a
          className="do-tresci"
          href="#tresc"
          onClick={(e) => {
            e.preventDefault();
            main.current?.focus();
          }}
        >
          {TEKSTY.doTresci}
        </a>
        <header>
          <nav aria-label="Główna">
            <a className="logo" {...odnosnik(start)}>
              <img src="/panel/ikona.svg" alt="" width="30" height="30" />
              Redacta <span className="ukryty">{start.etykieta}</span>
            </a>
            {reszta.filter((e) => !e.bezMenu).map((e) => (
              <a key={e.sciezka} {...odnosnik(e)}>
                {e.etykieta}
              </a>
            ))}
          </nav>
        </header>
        <KontekstWorda value={word}>
          <main id="tresc" ref={main} tabIndex={-1}>
            {biezacy.bezLogowania ? tresc : <Brama word={word} poWygasnieciu={biezacy.poWygasnieciu ?? false}>{tresc}</Brama>}
          </main>
        </KontekstWorda>
      </PoPierwszymEkranie>
    </FluentProvider>
  );
}

// Adres po # zamiast biblioteki tras: Office.js usuwa history.pushState, z którego one korzystają.
export function App({ ekrany = wszystkieEkrany, word = wordOffice }: Partial<Omit<Widok, 'sciezka'>>) {
  const sciezka = useSyncExternalStore(sluchajAdresu, adresPoHash);
  return <Powloka ekrany={ekrany} sciezka={sciezka} word={word} />;
}
