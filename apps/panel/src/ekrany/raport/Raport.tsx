import { SCIEZKI_KONTA, type DaneKonta } from '@redacta/kontrakt';
import { Button } from '@fluentui/react-components';
import { useMemo, useState } from 'react';
import { Akcje, Alert, Naglowek, Powrot, Przycisk, useCzynnosc } from '../../komponenty.tsx';
import { utworzDocx } from '../../raport/docx.ts';
import { pobierzPlik } from '../../raport/pobierz.ts';
import { czasSprawdzenia, liczbyRazem, nazwaCzesci, nazwaPliku, utworzRaport } from '../../raport/raport.ts';
import { przypomnienie, TEKSTY_RAPORTU, TRESC_RAPORTU } from '../../raport/teksty.ts';
import { useSesja } from '../../sesja/kontekst.ts';
import { useSprawdzenie, type Wynik } from '../../sprawdzenie/kontekst.tsx';
import { niedokonczoneMiejsca } from '../../sprawdzenie/niedokonczone.ts';
import { data } from '../../teksty.ts';
import { kodBledu } from '../../word/interfejs.ts';
import { useWord } from '../../word/kontekst.ts';
import { czyZmieniony, DokumentZmieniony } from '../wyniki/Wyniki.tsx';

type Sposob = 'pdf' | 'word';
const SUKCES: Record<Sposob, string> = { pdf: TEKSTY_RAPORTU.pobrany, word: TEKSTY_RAPORTU.otwarty };
const BLAD: Record<Sposob, string> = { pdf: TEKSTY_RAPORTU.bladPobrania, word: TEKSTY_RAPORTU.bladOtwarcia };

function Gotowy({ wynik }: { wynik: Wynik }) {
  const word = useWord();
  const { sesja, etap } = useSesja();
  const { trwa, blad, wykonaj } = useCzynnosc();
  const [sposob, ustawSposob] = useState<Sposob>();
  const { czesci } = wynik;
  const { kiedy, sprawdzenie: { odczyt } } = czesci[0]!;
  const niedokonczone = useMemo(() => niedokonczoneMiejsca(odczyt).length, [odczyt]);
  const zDecyzjami = czesci.filter((c) => c.id !== undefined);

  async function raport() {
    const [dokument, osoba] = await Promise.all([
      word.nazwaDokumentu().catch(() => ''),
      // Bez połączenia raport też powstaje, tylko z adresem e-mail zamiast nazwiska.
      sesja.zadanie<DaneKonta>('GET', SCIEZKI_KONTA.konto).then((k) => k.imie_nazwisko, () => null),
    ]);
    return utworzRaport(czesci, { dokument, osoba: osoba ?? ('email' in etap ? etap.email : '') });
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
      <DokumentZmieniony zmieniony={czyZmieniony(wynik)} />
      <dl className="plan">
        <div>
          <dt>Sprawdzono według</dt>
          {czesci.map((c) => (
            <dd key={c.sprawdzenie.lista.id}>
              {nazwaCzesci(c)}, wersja {c.sprawdzenie.lista.wersja}, stan prawny na {data(c.sprawdzenie.lista.stan_prawny)}
            </dd>
          ))}
        </div>
        <div>
          <dt>Data</dt>
          <dd>{czasSprawdzenia(kiedy)}</dd>
        </div>
        {liczbyRazem(czesci).map(([nazwa, ile]) => (
          <div key={nazwa}>
            <dt>{nazwa}</dt>
            <dd>{ile}</dd>
          </div>
        ))}
      </dl>
      {czesci.some((c) => c.sprawdzenie.sygnaly) && <p className="uwaga">{TEKSTY_RAPORTU.przeglad}</p>}
      {zDecyzjami.length === 0 && <p className="uwaga">{TRESC_RAPORTU.wygasla}</p>}
      {zDecyzjami.some((c) => c.punkty.some((p) => !c.decyzje[p.id])) && <p className="uwaga">{TEKSTY_RAPORTU.bezDecyzji}</p>}
      {niedokonczone > 0 && <p className="uwaga">{przypomnienie(niedokonczone)}</p>}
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
  const { wynik } = useSprawdzenie();
  return (
    <div className="ekran">
      {wynik ? <Powrot href="#/wyniki" cel="Wszystkie wyniki" /> : <Powrot href="#/" cel="Start" />}
      <Naglowek>{TEKSTY_RAPORTU.tytul}</Naglowek>
      {wynik ? <Gotowy wynik={wynik} /> : (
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
