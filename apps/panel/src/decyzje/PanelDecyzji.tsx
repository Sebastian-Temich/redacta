import { POWODY, type PowodPominiecia } from '@redacta/kontrakt';
import { Button, Field, Select } from '@fluentui/react-components';
import { useEffect, useRef, useState } from 'react';
import { Alert, Przycisk } from '../komponenty.tsx';
import { useSprawdzenie } from '../sprawdzenie/kontekst.tsx';
import { kotwicaPoZdaniu, wedlugWagi, type PunktWyniku } from '../sprawdzenie/wynik.ts';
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

function Powod({ trwa, blad, pomin, anuluj }: {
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
      <Field label={TEKSTY_DECYZJI.pytanieOPowod}>
        <Select
          ref={pole}
          value={powod ?? ''}
          disabled={trwa}
          aria-invalid={blad !== undefined}
          aria-describedby="blad-decyzji"
          onChange={(_, { value }) => ustawPowod(POWODY.find((p) => p === value))}
        >
          <option value="">Wybierz powód</option>
          {POWODY.map((p) => (
            <option key={p} value={p}>{POWODY_POMINIECIA[p]}</option>
          ))}
        </Select>
      </Field>
      <Alert id="blad-decyzji">{blad}</Alert>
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
    </>
  );
}

function PoDecyzji({ punkt, decyzja, blad, cofnij, trwa, zFokusem }: {
  punkt: PunktWyniku;
  decyzja: PodjetaDecyzja;
  blad: BladDecyzji | undefined;
  cofnij(): void;
  trwa: boolean;
  zFokusem: boolean;
}) {
  const { biezace, zapis } = useSprawdzenie();
  const komunikat = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (zFokusem) komunikat.current?.focus();
  }, [zFokusem]);
  // Następny bez decyzji za tym punktem, a po ostatnim od początku.
  const kolejne = wedlugWagi(biezace?.punkty ?? []);
  const tu = kolejne.findIndex((p) => p.id === punkt.id);
  const nastepny = [...kolejne.slice(tu + 1), ...kolejne.slice(0, tu)].find((p) => !biezace?.decyzje[p.id]);
  const czeka = decyzja.zapis === 'czeka';
  return (
    <>
      <p ref={komunikat} tabIndex={-1} className="sukces">
        {czeka && decyzja.decyzja === 'wstawiono' ? 'Zapis jest w dokumencie.' : sukces(decyzja.decyzja, decyzja.slad?.tresc)}
        {czeka && ` ${TEKSTY_DECYZJI.czeka}`}
      </p>
      <Alert>{blad ? BLEDY_DECYZJI[blad] : decyzja.zapis === 'odrzucony' && BLEDY_DECYZJI.zapis}</Alert>
      {czeka && <Przycisk trwa={zapis.trwa} onClick={zapis.ponow}>Spróbuj ponownie</Przycisk>}
      <div className="para">
        <Przycisk trwa={trwa} onClick={cofnij}>Cofnij</Przycisk>
        <Button as="a" appearance="primary" href={nastepny ? `#/szczegol?punkt=${nastepny.id}` : '#/wyniki'}>
          {nastepny ? 'Następny wynik' : 'Wróć do listy'}
        </Button>
      </div>
      {!nastepny && <p>{TEKSTY_DECYZJI.wszystkie}</p>}
    </>
  );
}

/** Przyciski decyzji albo jej wynik z „Cofnij” w tym samym miejscu (W-11). `wzor`: proponowany zapis, gdy jest. */
export function PanelDecyzji({ punkt, wzor }: { punkt: PunktWyniku; wzor: string | undefined }) {
  const word = useWord();
  const { biezace, czynnosci } = useSprawdzenie();
  const { praca } = czynnosci;
  const [blad, ustawBlad] = useState<BladDecyzji>();
  const [powod, ustawPowod] = useState(false);
  const [chroniony, ustawChroniony] = useState(false);
  const [zmieniono, ustawZmieniono] = useState(false);
  const tytul = useRef<HTMLHeadingElement>(null);
  const przyciskPomin = useRef<HTMLButtonElement>(null);
  const decyzja = biezace?.decyzje[punkt.id];

  useEffect(() => {
    let aktualne = true;
    // Gdy Word nie odpowie, przyciski działają, a ochronę ujawni błąd wstawiania.
    word.tylkoDoOdczytu().then((w) => aktualne && ustawChroniony(w), () => {});
    return () => {
      aktualne = false;
    };
  }, [word]);

  if (!biezace || biezace.id === undefined) return null;
  const trwa = praca !== undefined;
  const wstawianie = praca?.punkt === punkt.id && praca.wstawianie;
  const komentarz = trescKomentarza(punkt);
  const wMiejscuKursora = kotwicaPoZdaniu(biezace.sprawdzenie.odczyt, punkt.miejsca) === undefined;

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
    if ((await wykonaj(() => czynnosci.pomin(punkt.id, p))) === undefined) ustawPowod(false);
  };
  const cofnij = async () => {
    if ((await wykonaj(() => czynnosci.cofnij(punkt.id))) !== 'cofniecie') tytul.current?.focus();
  };

  const nieaktywne = chroniony ? { disabledFocusable: true, 'aria-describedby': 'chroniony' } : {};
  return (
    <section
      aria-labelledby="decyzja"
      className="decyzja"
      // Po pierwszym kliknięciu widok się zmienia, więc drugie z dwukliku trafiłoby w „Cofnij” albo zabrało fokus.
      onMouseDownCapture={(e) => {
        if (e.detail > 1) e.preventDefault();
      }}
      onClickCapture={(e) => {
        if (e.detail < 2) return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <h2 id="decyzja" ref={tytul} tabIndex={-1}>Decyzja</h2>
      {decyzja ? (
        <PoDecyzji
          punkt={punkt} decyzja={decyzja} blad={blad} trwa={trwa} zFokusem={zmieniono} cofnij={() => void cofnij()}
        />
      ) : powod ? (
        <Powod
          trwa={trwa}
          blad={blad && BLEDY_DECYZJI[blad]}
          pomin={(p) => void pomin(p)}
          anuluj={() => {
            ustawPowod(false);
            ustawBlad(undefined);
            // Przycisk „Pomiń” wraca dopiero po odświeżeniu ekranu.
            setTimeout(() => przyciskPomin.current?.focus());
          }}
        />
      ) : (
        <>
          <p id="chroniony" role="status" className={chroniony ? 'uwaga' : ''}>{chroniony && TEKSTY_DECYZJI.chroniony}</p>
          {wMiejscuKursora && !chroniony && (
            <p>{wzor === undefined ? TEKSTY_DECYZJI.miejsceKomentarza : TEKSTY_DECYZJI.miejsce}</p>
          )}
          {wzor !== undefined && (
            <>
              <Przycisk
                appearance="primary"
                trwa={trwa}
                {...(wstawianie ? { wTrakcie: TEKSTY_DECYZJI.wTrakcie } : {})}
                onClick={() => void wykonaj(() => czynnosci.wstaw(punkt, wzor))}
                {...nieaktywne}
              >
                Wstaw zapis
              </Przycisk>
              <p className="podpis">{TEKSTY_DECYZJI.podpisWstawienia}</p>
            </>
          )}
          <div className="para">
            <Przycisk trwa={trwa} onClick={() => void wykonaj(() => czynnosci.skomentuj(punkt, komentarz))} {...nieaktywne}>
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
              <Przycisk trwa={trwa} onClick={() => void wykonaj(() => czynnosci.potwierdz(punkt.id))}>
                Treść wystarcza
              </Przycisk>
            )}
          </div>
          <Alert>{blad && blad !== 'chroniony' && BLEDY_DECYZJI[blad]}</Alert>
          {blad === 'wstawienie' && wzor !== undefined && <Kopiuj nazwa="Kopiuj zapis" tresc={wzor} />}
          {blad === 'komentarz' && <Kopiuj nazwa="Kopiuj treść" tresc={komentarz} />}
        </>
      )}
    </section>
  );
}
