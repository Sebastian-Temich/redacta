import { SCIEZKI_KONTA, type DaneKonta } from '@redacta/kontrakt';
import { Button } from '@fluentui/react-components';
import { useState } from 'react';
import { Akcje, Alert, Naglowek, Powrot, Przycisk, useCzynnosc } from '../../komponenty.tsx';
import { utworzDocx } from '../../raport/docx.ts';
import { pobierzPlik } from '../../raport/pobierz.ts';
import { czasSprawdzenia, liczby, nazwaPliku, utworzRaport } from '../../raport/raport.ts';
import { TEKSTY_RAPORTU, TRESC_RAPORTU } from '../../raport/teksty.ts';
import { useSesja } from '../../sesja/kontekst.ts';
import { useSprawdzenie, type Biezace } from '../../sprawdzenie/kontekst.tsx';
import { data } from '../../teksty.ts';
import { kodBledu } from '../../word/interfejs.ts';
import { useWord } from '../../word/kontekst.ts';
import { DokumentZmieniony } from '../wyniki/Wyniki.tsx';

type Sposob = 'pdf' | 'word';
const SUKCES: Record<Sposob, string> = { pdf: TEKSTY_RAPORTU.pobrany, word: TEKSTY_RAPORTU.otwarty };
const BLAD: Record<Sposob, string> = { pdf: TEKSTY_RAPORTU.bladPobrania, word: TEKSTY_RAPORTU.bladOtwarcia };

function Gotowy({ biezace }: { biezace: Biezace }) {
  const word = useWord();
  const { sesja, etap } = useSesja();
  const { trwa, blad, wykonaj } = useCzynnosc();
  const [sposob, ustawSposob] = useState<Sposob>();
  const { sprawdzenie, kiedy, id, punkty, decyzje, zmienione } = biezace;
  const { lista } = sprawdzenie;

  async function raport() {
    const [dokument, osoba] = await Promise.all([
      word.nazwaDokumentu().catch(() => ''),
      // Bez połączenia raport też powstaje, tylko z adresem e-mail zamiast nazwiska.
      sesja.zadanie<DaneKonta>('GET', SCIEZKI_KONTA.konto).then((k) => k.imie_nazwisko, () => null),
    ]);
    return utworzRaport(biezace, { dokument, osoba: osoba ?? ('email' in etap ? etap.email : '') });
  }

  const zacznij = (nowy: Sposob) => {
    ustawSposob(nowy);
    void wykonaj(async () => {
      try {
        if (nowy === 'word') return await word.otworzKopie(utworzDocx(await raport()));
        const { utworzPdf } = await import('../../raport/pdf.ts');
        pobierzPlik(await utworzPdf(await raport()), nazwaPliku(kiedy));
      } catch (b) {
        // Sam kod błędu, bez treści; nic nie idzie na serwer.
        console.error(JSON.stringify({ zdarzenie: 'raport.blad', kod: kodBledu(b) }));
        throw b;
      }
    });
  };

  const nieudane = blad !== undefined;
  return (
    <>
      <p>{TEKSTY_RAPORTU.opis}</p>
      <DokumentZmieniony zmieniony={zmienione !== undefined} />
      <dl className="plan">
        <div>
          <dt>Lista</dt>
          <dd>{lista.nazwa}, wersja {lista.wersja}</dd>
        </div>
        <div>
          <dt>Stan prawny</dt>
          <dd>{data(lista.stan_prawny)}</dd>
        </div>
        <div>
          <dt>Sprawdzono</dt>
          <dd>{czasSprawdzenia(kiedy)}</dd>
        </div>
        {liczby(biezace).map(([nazwa, ile]) => (
          <div key={nazwa}>
            <dt>{nazwa}</dt>
            <dd>{ile}</dd>
          </div>
        ))}
      </dl>
      {id === undefined && <p className="uwaga">{TRESC_RAPORTU.wygasla}</p>}
      {id !== undefined && punkty.some((p) => !decyzje[p.id]) && <p className="uwaga">{TEKSTY_RAPORTU.bezDecyzji}</p>}
      <p className="podpis">{TEKSTY_RAPORTU.chron}</p>
      <Akcje>
        <p role="status" className="sukces">
          {sposob && !nieudane && (trwa ? TEKSTY_RAPORTU.wTrakcie : SUKCES[sposob])}
        </p>
        <Alert>{sposob && nieudane && BLAD[sposob]}</Alert>
        <Przycisk appearance="primary" trwa={trwa} onClick={() => zacznij('pdf')}
          {...(sposob === 'pdf' ? { wTrakcie: TEKSTY_RAPORTU.wTrakcie } : {})}>
          Zapisz PDF
        </Przycisk>
        {sposob && (
          <>
            {sposob === 'pdf' && !trwa && !nieudane && <p className="podpis">{TEKSTY_RAPORTU.nieMaPliku}</p>}
            <Przycisk trwa={trwa} onClick={() => zacznij('word')}
              {...(sposob === 'word' ? { wTrakcie: TEKSTY_RAPORTU.wTrakcie } : {})}>
              Otwórz jako dokument Worda
            </Przycisk>
          </>
        )}
      </Akcje>
    </>
  );
}

/** Raport ze sprawdzenia (W-12). Bez wyniku w tej sesji nie ma cytatów, więc nie ma z czego go zrobić. */
export function Raport() {
  // Do raportu w dwóch częściach (W-12, zadanie T33): lista szczegółowa, a bez niej sam przegląd.
  const biezace = useSprawdzenie().wynik?.czesci[0];
  return (
    <div className="ekran">
      {biezace ? <Powrot href="#/wyniki" cel="Wszystkie wyniki" /> : <Powrot href="#/" cel="Start" />}
      <Naglowek>{TEKSTY_RAPORTU.tytul}</Naglowek>
      {biezace ? <Gotowy biezace={biezace} /> : (
        <>
          <p>{TEKSTY_RAPORTU.pusty}</p>
          <Akcje>
            <Button as="a" appearance="primary" href="#/wybor">Sprawdź dokument</Button>
          </Akcje>
        </>
      )}
    </div>
  );
}
