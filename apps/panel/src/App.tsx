import { FluentProvider } from '@fluentui/react-components';
import { Suspense, useSyncExternalStore } from 'react';
import { ekrany as wszystkieEkrany, type Ekran } from './ekrany.tsx';
import { motyw } from './motyw.ts';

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

export function Powloka({ ekrany, sciezka }: { ekrany: [Ekran, ...Ekran[]]; sciezka: string }) {
  const biezacy = ekrany.find((e) => e.sciezka === sciezka) ?? ekrany[0];
  return (
    <FluentProvider theme={motyw} className="panel">
      <header>
        <img src="/panel/logo.svg" alt="Redacta" />
        <nav aria-label="Główna">
          {ekrany.map((e) => (
            <a key={e.sciezka} href={`#${e.sciezka}`} aria-current={e === biezacy ? 'page' : undefined}>
              {e.etykieta}
            </a>
          ))}
        </nav>
      </header>
      <main>
        <Suspense fallback="Wczytywanie…">
          <biezacy.Widok />
        </Suspense>
      </main>
    </FluentProvider>
  );
}

// Adres po # zamiast biblioteki tras: Office.js usuwa history.pushState, z którego one korzystają.
export function App() {
  const sciezka = useSyncExternalStore(sluchajAdresu, adresPoHash);
  return <Powloka ekrany={wszystkieEkrany} sciezka={sciezka} />;
}
