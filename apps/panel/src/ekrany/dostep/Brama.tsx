import type { PostepDemo, Uprawnienia } from '@redacta/kontrakt';
import { useEffect, useState, type ReactNode } from 'react';
import { KontekstSesji, useSesja } from '../../sesja/kontekst.ts';
import { utworzPamiec } from '../../sesja/pamiec.ts';
import { utworzSesje } from '../../sesja/sesja.ts';
import { ZeSprawdzeniem } from '../../sprawdzenie/kontekst.tsx';
import type { DokumentWorda, Srodowisko } from '../../word/interfejs.ts';
import { Kod } from '../logowanie/Kod.tsx';
import { Logowanie } from '../logowanie/Logowanie.tsx';
import { Awaria, AwariaWorda, Blokada, Czeka, Paski, Sprawdzanie, StaryWord, Wygasla } from './Ekrany.tsx';

/** Najniższy zestaw funkcji Worda, z którym działa Redacta (W-03/K6). */
export const WYMAGANE_WORDAPI = '1.6';

interface Ekran {
  /** Bieżący ekran działa też po wygaśnięciu licencji. */
  poWygasnieciu: boolean;
  children: ReactNode;
}

/** Ekrany przed wejściem do panelu. `children` widzi tylko osoba z dostępem. */
export function Brama({ word, ...ekran }: { word: DokumentWorda } & Ekran) {
  const [srodowisko, ustawSrodowisko] = useState<Srodowisko>();
  const [awaria, ustawAwarie] = useState(false);
  useEffect(() => {
    let aktualne = true;
    word.srodowisko().then(
      (s) => {
        if (aktualne) ustawSrodowisko(s);
      },
      () => {
        if (aktualne) ustawAwarie(true);
      },
    );
    return () => {
      aktualne = false;
    };
  }, [word]);

  if (!srodowisko) {
    // Nieudane ponowienie zostawia ten sam ekran.
    return awaria ? <AwariaWorda ponow={async () => ustawSrodowisko(await word.srodowisko())} /> : <Sprawdzanie />;
  }
  if (srodowisko.wWordzie && !word.obsluguje(WYMAGANE_WORDAPI)) return <StaryWord />;
  return <ZSesja partycja={srodowisko.partycja} {...ekran} />;
}

function ZSesja({ partycja, ...ekran }: { partycja: string } & Ekran) {
  const [sesja] = useState(() => utworzSesje(utworzPamiec(partycja, () => window.localStorage)));
  useEffect(() => sesja.uruchom(), [sesja]);
  return (
    <KontekstSesji value={sesja}>
      <Etapy {...ekran} />
    </KontekstSesji>
  );
}

function Etapy(ekran: Ekran) {
  const { etap } = useSesja();
  switch (etap.etap) {
    case 'sprawdzanie':
      return <Sprawdzanie />;
    case 'logowanie':
      return <Logowanie />;
    case 'kod':
      return <Kod email={etap.email} {...(etap.blad === undefined ? {} : { blad: etap.blad })} />;
    case 'odmowa':
      return <Blokada />;
    case 'awaria':
      return <Awaria />;
    case 'dostep': {
      const { uprawnienia, demo, email, zPamieci } = etap;
      if (uprawnienia.stan === 'czeka') return <Czeka email={email} zPamieci={zPamieci} />;
      // Klucz: inna osoba na tym samym komputerze zaczyna bez wyboru i sprawdzenia poprzedniej.
      return <ZDostepem key={email} uprawnienia={uprawnienia} demo={demo} zPamieci={zPamieci} {...ekran} />;
    }
  }
}

function ZDostepem({ uprawnienia, demo, zPamieci, poWygasnieciu, children }: {
  uprawnienia: Uprawnienia; demo: PostepDemo | undefined; zPamieci: boolean;
} & Ekran) {
  const [sameBraki, ustawSameBraki] = useState(false);
  return (
    <ZeSprawdzeniem>
      <Paski uprawnienia={uprawnienia} demo={demo} zPamieci={zPamieci} />
      {uprawnienia.stan === 'wygasla' && !sameBraki && !poWygasnieciu ? (
        <Wygasla uprawnienia={uprawnienia} pokazBraki={() => ustawSameBraki(true)} />
      ) : (
        children
      )}
    </ZeSprawdzeniem>
  );
}
