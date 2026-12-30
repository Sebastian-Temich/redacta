import { POWODY, type PowodPominiecia } from '@redacta/kontrakt';
import { Button, Select } from '@fluentui/react-components';
import { useEffect, useRef, useState } from 'react';
import { Akcje, Alert, fokusWPasku, Naglowek, Przycisk } from '../komponenty.tsx';
import { adresPunktu } from '../ekrany/wyniki/teksty.ts';
import { useSprawdzenie, type Biezace } from '../sprawdzenie/kontekst.tsx';
import { kotwicaPoZdaniu, wKolejnosci, type PunktWyniku } from '../sprawdzenie/wynik.ts';
import { useWord } from '../word/kontekst.ts';
import { BLEDY_DECYZJI, POWODY_POMINIECIA, sukces, TEKSTY_DECYZJI, trescKomentarza, type BladDecyzji } from './teksty.ts';
import type { PodjetaDecyzja } from './useDecyzje.ts';

/** Kopiuje treść do schowka. Gdy Word na to nie pozwala, zaznacza ją do skopiowania skrótem. */
function Kopiuj({ nazwa, tresc }: { nazwa: string; tresc: string }) {
  const [stan, ustawStan] = useState<'skopiowano' | 'zaznaczono'>();
  const pole = useRef<HTMLParagraphElement>(null);
  const kopiuj = async () => {
    try {
      await navigator.clipboard.writeText(tresc);
      ustawStan('skopiowano');
    } catch {
      ustawStan('zaznaczono');
    }
  };
  useEffect(() => {
    if (stan === 'zaznaczono' && pole.current) window.getSelection()?.selectAllChildren(pole.current);
  }, [stan]);
  return (
    <>
      <Button onClick={() => void kopiuj()}>{nazwa}</Button>
      {stan === 'zaznaczono' && <p ref={pole} className="do-skopiowania">{tresc}</p>}
      <p role="status">
        {stan === 'skopiowano' && 'Skopiowano.'}
        {stan === 'zaznaczono' && 'Treść jest zaznaczona. Naciśnij Cmd+C albo Ctrl+C.'}
      </p>
    </>
  );
}

function Powod({ punkt, trwa, blad, pomin, anuluj }: {
  punkt: PunktWyniku;
  trwa: boolean;
  blad: string | undefined;
  pomin(powod: PowodPominiecia | undefined): void;
  anuluj(): void;
}) {
  const [powod, ustawPowod] = useState<PowodPominiecia>();
  const pole = useRef<HTMLSelectElement>(null);
  useEffect(() => pole.current?.focus(), []);
  return (
    <>
      <Naglowek id="powod">{TEKSTY_DECYZJI.pytanieOPowod}</Naglowek>
      <p>{TEKSTY_DECYZJI.oPowodzie(punkt.nazwa)}</p>
      <Select
        ref={pole}
        value={powod ?? ''}
        disabled={trwa}
        aria-labelledby="powod"
        aria-invalid={blad !== undefined}
        aria-describedby="blad-decyzji"
        onChange={(_, { value }) => ustawPowod(POWODY.find((p) => p === value))}
      >
        <option value="">Wybierz powód</option>
        {POWODY.map((p) => (
          <option key={p} value={p}>{POWODY_POMINIECIA[p]}</option>
        ))}
      </Select>
      <Alert id="blad-decyzji">{blad}</Alert>
      <Akcje>
        <div className="para">
          <Przycisk trwa={trwa} onClick={anuluj}>Anuluj</Przycisk>
          <Przycisk
            appearance="primary"
            trwa={trwa}
            onClick={() => {
              if (!powod) pole.current?.focus();
              pomin(powod);
            }}
          >
            Pomiń wynik
          </Przycisk>
        </div>
      </Akcje>
    </>
  );
}

function PoDecyzji({ czesc, punkt, decyzja, blad, cofnij, trwa, zFokusem }: {
  czesc: Biezace;
  punkt: PunktWyniku;
  decyzja: PodjetaDecyzja;
  blad: BladDecyzji | undefined;
  cofnij(): void;
  trwa: boolean;
  zFokusem: boolean;
}) {
  const { wynik, zapis } = useSprawdzenie();
  const komunikat = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (zFokusem) fokusWPasku(komunikat.current);
  }, [zFokusem]);
  // Następny bez decyzji za tym punktem w obu częściach wyniku, a po ostatnim od początku.
  const kolejne = (wynik?.czesci ?? []).flatMap((c) => wKolejnosci(c.punkty).map((p) => ({ c, p })));
  const tu = kolejne.findIndex(({ c, p }) => c.id === czesc.id && p.id === punkt.id);
  const nastepny = [...kolejne.slice(tu + 1), ...kolejne.slice(0, tu)].find(({ c, p }) => !c.decyzje[p.id]);
  const czeka = decyzja.zapis === 'czeka';
  return (
    <Akcje>
      <p ref={komunikat} tabIndex={-1} className="sukces">
        {czeka && decyzja.decyzja === 'wstawiono' ? 'Zapis jest w dokumencie.' : sukces(decyzja.decyzja, decyzja.slad?.tresc)}
        {czeka && ` ${TEKSTY_DECYZJI.czeka}`}
      </p>
      <Alert>{blad ? BLEDY_DECYZJI[blad] : decyzja.zapis === 'odrzucony' && BLEDY_DECYZJI.zapis}</Alert>
      {czeka && <Przycisk trwa={zapis.trwa} onClick={zapis.ponow}>Spróbuj ponownie</Przycisk>}
      <div className="para">
        <Przycisk trwa={trwa} onClick={cofnij}>Cofnij</Przycisk>
        <Button as="a" appearance="primary" href={nastepny ? adresPunktu(nastepny.c, nastepny.p) : '#/wyniki'}>
          {nastepny ? 'Następny wynik' : 'Wróć do listy'}
        </Button>
      </div>
      {!nastepny && <p>{TEKSTY_DECYZJI.wszystkie}</p>}
    </Akcje>
  );
}

/**
 * Przyciski decyzji albo jej wynik z „Cofnij” w tym samym miejscu (W-11). `wzor`: proponowany zapis, gdy jest.
 * `powod`: panel pyta o powód pominięcia, a ekran chowa wtedy treść punktu.
 */
export function PanelDecyzji({ czesc, punkt, wzor, powod, ustawPowod }: {
  czesc: Biezace;
  punkt: PunktWyniku;
  wzor: string | undefined;
  powod: boolean;
  ustawPowod(powod: boolean): void;
}) {
  const word = useWord();
  const { czynnosci } = useSprawdzenie();
  const { praca } = czynnosci;
  const lista = czesc.sprawdzenie.lista.id;
  const [blad, ustawBlad] = useState<BladDecyzji>();
  const [chroniony, ustawChroniony] = useState(false);
  const [zmieniono, ustawZmieniono] = useState(false);
  const tytul = useRef<HTMLHeadingElement>(null);
  const przyciskPomin = useRef<HTMLButtonElement>(null);
  const decyzja = czesc.decyzje[punkt.id];

  useEffect(() => {
    let aktualne = true;
    // Gdy Word nie odpowie, przyciski działają, a ochronę ujawni błąd wstawiania.
    word.tylkoDoOdczytu().then((w) => aktualne && ustawChroniony(w), () => {});
    return () => {
      aktualne = false;
    };
  }, [word]);

  if (czesc.id === undefined) return null;
  const pytanie = powod && !decyzja;
  const trwa = praca !== undefined;
  const wstawianie = praca?.lista === lista && praca.punkt === punkt.id && praca.wstawianie;
  const komentarz = trescKomentarza(punkt);
  const wMiejscuKursora = kotwicaPoZdaniu(czesc.sprawdzenie.odczyt, punkt.miejsca) === undefined;

  const wykonaj = async (czynnosc: () => Promise<BladDecyzji | undefined>) => {
    ustawBlad(undefined);
    ustawZmieniono(true);
    const nowy = await czynnosc();
    ustawBlad(nowy);
    if (nowy === 'chroniony') ustawChroniony(true);
    return nowy;
  };
  const pomin = async (p?: PowodPominiecia) => {
    if (punkt.waga === 'krytyczny' && !p) return ustawBlad('powod');
    if ((await wykonaj(() => czynnosci.pomin(lista, punkt.id, p))) === undefined) ustawPowod(false);
  };
  const cofnij = async () => {
    if ((await wykonaj(() => czynnosci.cofnij(lista, punkt.id))) !== 'cofniecie') tytul.current?.focus();
  };

  const nieaktywne = chroniony ? { disabledFocusable: true, 'aria-describedby': 'chroniony' } : {};
  return (
    // Pytanie o powód ma własny nagłówek ekranu, a nazwę z niego bierze pole, nie sekcja.
    <section aria-labelledby={pytanie ? undefined : 'decyzja'} className="decyzja">
      {!pytanie && <h2 id="decyzja" ref={tytul} tabIndex={-1}>Decyzja</h2>}
      {decyzja ? (
        <PoDecyzji
          czesc={czesc} punkt={punkt} decyzja={decyzja} blad={blad} trwa={trwa} zFokusem={zmieniono}
          cofnij={() => void cofnij()}
        />
      ) : powod ? (
        <Powod
          punkt={punkt}
          trwa={trwa}
          blad={blad && BLEDY_DECYZJI[blad]}
          pomin={(p) => void pomin(p)}
          anuluj={() => {
            ustawPowod(false);
            ustawBlad(undefined);
            // Przycisk „Pomiń” wraca dopiero po odświeżeniu ekranu.
            setTimeout(() => fokusWPasku(przyciskPomin.current));
          }}
        />
      ) : (
        <>
          <p id="chroniony" role="status" className={chroniony ? 'uwaga' : ''}>{chroniony && TEKSTY_DECYZJI.chroniony}</p>
          {wMiejscuKursora && !chroniony && (
            <p>{wzor === undefined ? TEKSTY_DECYZJI.miejsceKomentarza : TEKSTY_DECYZJI.miejsce}</p>
          )}
          <Akcje>
            <Alert>{blad && blad !== 'chroniony' && BLEDY_DECYZJI[blad]}</Alert>
            {wzor !== undefined && (
              <>
                <Przycisk
                  appearance="primary"
                  trwa={trwa}
                  {...(wstawianie ? { wTrakcie: TEKSTY_DECYZJI.wTrakcie } : {})}
                  onClick={() => void wykonaj(() => czynnosci.wstaw(lista, punkt, wzor))}
                  {...nieaktywne}
                >
                  Wstaw zapis
                </Przycisk>
                <p className="podpis">{TEKSTY_DECYZJI.podpisWstawienia}</p>
              </>
            )}
            <div className="para">
              <Przycisk trwa={trwa} onClick={() => void wykonaj(() => czynnosci.skomentuj(lista, punkt, komentarz))} {...nieaktywne}>
                Dodaj komentarz
              </Przycisk>
              <Przycisk
                ref={przyciskPomin}
                trwa={trwa}
                onClick={() => {
                  ustawBlad(undefined);
                  if (punkt.waga === 'krytyczny') ustawPowod(true);
                  else void pomin();
                }}
              >
                Pomiń
              </Przycisk>
              {/* Tylko przy znalezionym zapisie: braku nie da się uznać za wystarczający (W-11/K8). */}
              {punkt.stan === 'jest' && (
                <Przycisk trwa={trwa} onClick={() => void wykonaj(() => czynnosci.potwierdz(lista, punkt.id))}>
                  Treść wystarcza
                </Przycisk>
              )}
            </div>
            {blad === 'wstawienie' && wzor !== undefined && <Kopiuj nazwa="Kopiuj zapis" tresc={wzor} />}
            {blad === 'komentarz' && <Kopiuj nazwa="Kopiuj treść" tresc={komentarz} />}
          </Akcje>
        </>
      )}
    </section>
  );
}
