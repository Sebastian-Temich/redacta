import { FluentProvider } from '@fluentui/react-components';
import { useSyncExternalStore } from 'react';
import { ekrany as wszystkieEkrany, type Ekran } from './ekrany.tsx';
import { motyw } from './motyw.ts';

function sluchajAdresu(zmiana: () => void) {
  window.addEventListener('hashchange', zmiana);
  return () => window.removeEventListener('hashchange', zmiana);
}

const adresPoHash = () => window.location.hash.slice(1) || '/';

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
        <biezacy.Widok />
      </main>
    </FluentProvider>
  );
}

// Adres po # zamiast biblioteki tras: Office.js usuwa history.pushState, z którego one korzystają.
export function App() {
  const sciezka = useSyncExternalStore(sluchajAdresu, adresPoHash);
  return <Powloka ekrany={wszystkieEkrany} sciezka={sciezka} />;
}
