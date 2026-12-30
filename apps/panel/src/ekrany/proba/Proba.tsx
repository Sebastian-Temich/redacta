import { Button, Field, Input, Text, Textarea } from '@fluentui/react-components';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Naglowek } from '../../komponenty.tsx';
import type { Srodowisko } from '../../word/interfejs.ts';
import { wordOffice } from '../../word/office.ts';
import { utworzPamiec } from './pamiec.ts';
import {
  potwierdz,
  proby,
  wykonaj,
  zapiszPorazke,
  type Oczekiwanie,
  type Otoczenie,
  type Proba as OpisProby,
  type Wynik,
} from './proby.ts';
import { nazwaSrodowiska, opisSystemu, tabelaWynikow } from './tabela.ts';

const uruchomienie = crypto.randomUUID();

function pobierzPlik(plik: Blob, nazwa: string) {
  const adres = URL.createObjectURL(plik);
  const odnosnik = document.createElement('a');
  odnosnik.href = adres;
  odnosnik.download = nazwa;
  document.body.append(odnosnik);
  odnosnik.click();
  odnosnik.remove();
  setTimeout(() => URL.revokeObjectURL(adres), 60_000);
}

function opisWyniku(wynik: Wynik): string {
  switch (wynik.stan) {
    case 'niesprawdzone':
      return 'niesprawdzone';
    case 'potwierdz':
      return `do potwierdzenia: ${wynik.szczegoly}`;
    case 'dziala':
      return `działa: ${wynik.szczegoly}`;
    case 'blad':
      return `błąd ${wynik.kod}: ${wynik.szczegoly}`;
  }
}

export function Proba() {
  const [srodowisko, ustawSrodowisko] = useState<Srodowisko>();
  useEffect(() => {
    void wordOffice.srodowisko().then(ustawSrodowisko);
  }, []);
  return (
    <>
      <Naglowek>Próba możliwości Worda</Naglowek>
      <Text as="p">Narzędzie techniczne. Używaj wyłącznie przykładowej umowy z danymi fikcyjnymi.</Text>
      {srodowisko ? <ListaProb srodowisko={srodowisko} /> : <Text as="p">Łączenie z Wordem…</Text>}
    </>
  );
}

function ListaProb({ srodowisko }: { srodowisko: Srodowisko }) {
  const pamiec = useMemo(() => utworzPamiec(srodowisko.partycja, () => window.localStorage), [srodowisko]);
  const zapisaneWyniki = (): Record<string, Wynik> => {
    try {
      return pamiec.czytaj<Record<string, Wynik>>('wyniki') ?? {};
    } catch {
      return {};
    }
  };
  const [wyniki, ustawWyniki] = useState(zapisaneWyniki);
  const [system, ustawSystem] = useState(() => opisSystemu(navigator.userAgent, srodowisko.platforma));
  const [czekaj, ustawCzekaj] = useState<Record<string, Partial<Oczekiwanie>>>({});
  const [trwa, ustawTrwa] = useState<string>();
  const [skopiowano, ustawSkopiowano] = useState('');
  // Ref, bo drugie szybkie kliknięcie przychodzi, zanim React zablokuje przycisk.
  const zajete = useRef(false);
  const poleTabeli = useRef<HTMLTextAreaElement>(null);
  const tabela = tabelaWynikow({ srodowisko, system, wyniki });

  const zapiszWynik = (id: string, { czekaj: komunikat, porazka, ...wynik }: Wynik & Partial<Oczekiwanie>) => {
    ustawCzekaj((c) => ({ ...c, [id]: { czekaj: komunikat, porazka } }));
    // Panel w kopii dokumentu zapisuje wyniki w tej samej pamięci, dlatego najpierw je dołączamy.
    const nowe = { ...wyniki, ...zapisaneWyniki(), [id]: wynik };
    ustawWyniki(nowe);
    ustawSkopiowano('');
    try {
      // Wyniki mają przetrwać zamknięcie Worda w próbie sesji; brak pamięci pokaże sama próba.
      pamiec.zapisz('wyniki', nowe);
    } catch {
      /* wyniki zostają na ekranie */
    }
  };

  const uruchom = async (proba: OpisProby) => {
    if (zajete.current) return;
    zajete.current = true;
    ustawTrwa(proba.id);
    const otoczenie: Otoczenie = {
      word: wordOffice,
      pamiec,
      pobierzPlik,
      utworzPdf: async () => (await import('./pdf.ts')).utworzPdf(),
      sprawdzSerwer: async () => {
        const odpowiedz = await fetch('/panel/logo.svg', { cache: 'no-store' });
        return { kod: odpowiedz.status, adres: window.location.origin };
      },
      zegar: () => performance.now(),
      teraz: () => new Date(),
      uruchomienie,
    };
    zapiszWynik(proba.id, await wykonaj(proba, otoczenie));
    ustawTrwa(undefined);
    zajete.current = false;
  };

  const kopiuj = async () => {
    try {
      await navigator.clipboard.writeText(tabela);
      ustawSkopiowano('Tabela skopiowana.');
    } catch {
      poleTabeli.current?.focus();
      poleTabeli.current?.select();
      ustawSkopiowano('Tabela zaznaczona. Naciśnij Cmd+C albo Ctrl+C.');
    }
  };

  return (
    <>
      <Text as="p">
        {nazwaSrodowiska(srodowisko)}
        {srodowisko.wersja && `, wersja ${srodowisko.wersja}, WordApi ${srodowisko.wordApi || 'brak'}`}
      </Text>
      <Field label="System i jego wersja, np. macOS 15.2">
        <Input value={system} onChange={(_, d) => ustawSystem(d.value)} />
      </Field>
      <ol className="proby">
        {proby.map((p) => {
          const wynik = wyniki[p.id] ?? { stan: 'niesprawdzone' };
          const { czekaj: komunikat, porazka } = czekaj[p.id] ?? {};
          return (
            <li key={p.id} aria-labelledby={`proba-${p.id}`}>
              <h2 id={`proba-${p.id}`}>{p.nazwa}</h2>
              <p>{p.opis}</p>
              <Button
                aria-describedby={`proba-${p.id}`}
                disabledFocusable={trwa !== undefined}
                onClick={() => void uruchom(p)}
              >
                {trwa === p.id ? 'Trwa…' : 'Uruchom'}
              </Button>
              <p role="status">{komunikat ?? opisWyniku(wynik)}</p>
              {porazka && (
                <div role="group" aria-label={porazka.pytanie}>
                  <p>{porazka.pytanie}</p>
                  <Button onClick={() => zapiszWynik(p.id, zapiszPorazke(porazka))}>Tak</Button>{' '}
                  <Button onClick={() => zapiszWynik(p.id, { stan: 'niesprawdzone', czekaj: komunikat })}>Nie</Button>
                </div>
              )}
              {wynik.stan === 'potwierdz' && (
                <div role="group" aria-label={p.pytanie}>
                  <p>{p.pytanie}</p>
                  <Button onClick={() => zapiszWynik(p.id, potwierdz(wynik, true))}>Tak</Button>{' '}
                  <Button onClick={() => zapiszWynik(p.id, potwierdz(wynik, false, p.gdyNie))}>Nie</Button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <Field label="Tabela wyników">
        <Textarea ref={poleTabeli} readOnly rows={12} value={tabela} />
      </Field>
      <Button appearance="primary" onClick={() => void kopiuj()}>
        Kopiuj tabelę
      </Button>
      <p role="status">{skopiowano}</p>
    </>
  );
}
