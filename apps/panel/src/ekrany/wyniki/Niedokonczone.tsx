import { Button } from '@fluentui/react-components';
import { useMemo, useState } from 'react';
import { Alert, Przycisk, useCzynnosc } from '../../komponenty.tsx';
import type { Odczyt } from '../../odczyt/dokument.ts';
import { useSprawdzenie } from '../../sprawdzenie/kontekst.tsx';
import { celPrzejscia, niedokonczoneMiejsca } from '../../sprawdzenie/niedokonczone.ts';
import { cytat } from '../../sprawdzenie/wynik.ts';
import { kodBledu, type CelPrzejscia } from '../../word/interfejs.ts';
import { useWord } from '../../word/kontekst.ts';
import { MIEJSCA, TEKSTY_NIEDOKONCZONYCH, TEKSTY_WYNIKU } from './teksty.ts';

const WIDOCZNE = 5;
/** Miejsce jest krótkie, więc do rozpoznania go wystarcza mniej tekstu niż przy zapisie. */
const OTOCZENIE = 40;
const KLUCZ = 'niedokonczone';

/** Miejsca, których nikt nie uzupełnił, z przejściem do każdego w Wordzie (W-27). Bez nich sekcji nie ma. */
export function Niedokonczone({ odczyt }: { odczyt: Odczyt }) {
  const word = useWord();
  const { rozwiniete, przelacz } = useSprawdzenie();
  const { trwa, blad, wykonaj } = useCzynnosc();
  const [kod, ustawKod] = useState<string>();
  const miejsca = useMemo(() => niedokonczoneMiejsca(odczyt), [odczyt]);
  const wszystkie = rozwiniete.has(KLUCZ);
  const widoczne = useMemo(
    () => miejsca.slice(0, wszystkie ? undefined : WIDOCZNE).map((m) => ({ ...m, cel: celPrzejscia(odczyt, m) })),
    [odczyt, miejsca, wszystkie],
  );
  if (miejsca.length === 0) return null;

  const przejdz = (cel: CelPrzejscia) =>
    void wykonaj(async () => {
      try {
        await word.przejdzDoMiejsca(cel);
      } catch (b) {
        ustawKod(kodBledu(b));
        throw b;
      }
    });
  const tresc = kod === 'nie_znaleziono_tekstu' ? TEKSTY_NIEDOKONCZONYCH.zmieniony : TEKSTY_WYNIKU.przejscie;
  return (
    <section className="czesc" aria-labelledby="niedokonczone-tytul">
      <h2 id="niedokonczone-tytul">{TEKSTY_NIEDOKONCZONYCH.tytul(miejsca.length)}</h2>
      <p>{TEKSTY_NIEDOKONCZONYCH.uzupelnij}</p>
      <Alert>{blad !== undefined && tresc}</Alert>
      <ul className="miejsca" id={KLUCZ}>
        {widoczne.map((m, i) => {
          const { przed, zapis, po } = cytat(m, OTOCZENIE);
          const { cel } = m;
          return (
            <li key={i}>
              <span className="podpis">{MIEJSCA[m.fragment.czesc]}</span>
              <blockquote>
                {przed}
                <mark>{zapis}</mark>
                {po}
              </blockquote>
              {cel && (
                <Przycisk
                  size="small" trwa={trwa} aria-label={`Pokaż w dokumencie: niedokończone miejsce ${i + 1}`} onClick={() => przejdz(cel)}
                >
                  Pokaż w dokumencie
                </Przycisk>
              )}
            </li>
          );
        })}
      </ul>
      {miejsca.length > WIDOCZNE && (
        <Button size="small" className="rozwin" aria-expanded={wszystkie} aria-controls={KLUCZ} onClick={() => przelacz(KLUCZ)}>
          {TEKSTY_WYNIKU.pokazWszystkie}
          <span className="ukryty">: niedokończone miejsca</span>
        </Button>
      )}
    </section>
  );
}
