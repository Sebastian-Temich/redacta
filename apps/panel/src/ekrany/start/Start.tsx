import type { Uprawnienia } from '@redacta/kontrakt';
import { Text } from '@fluentui/react-components';
import { Naglowek } from '../../komponenty.tsx';
import { useSesja } from '../../sesja/kontekst.ts';
import { data } from '../../teksty.ts';

const NAZWY_LIST: Record<string, string> = { umowa_powierzenia: 'Umowa powierzenia' };
const PLANY = { pokazowy: 'Dostęp pokazowy', organizacja: 'Licencja organizacji' } as const;

function Plan({ organizacja, jednostka, plan, wazna_do }: Uprawnienia) {
  const wiersze: [string, string | null][] = [
    ['Organizacja', organizacja],
    ['Jednostka', jednostka],
    ['Plan', plan && PLANY[plan]],
    ['Ważny do', wazna_do && data(wazna_do)],
  ];
  return (
    <dl className="plan">
      {wiersze.map(([nazwa, wartosc]) => wartosc && (
        <div key={nazwa}>
          <dt>{nazwa}</dt>
          <dd>{wartosc}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Wybór listy kontrolnej. Zaznaczanie i odczyt dokumentu dodaje W-07. */
export function Start() {
  const { etap } = useSesja();
  if (etap.etap !== 'dostep') return null;
  const { uprawnienia } = etap;
  return (
    <div className="ekran">
      <Naglowek>Co sprawdzić w tym dokumencie?</Naglowek>
      <Text as="p">Wybierz listę kontrolną.</Text>
      <ul aria-label="Listy kontrolne" className="listy">
        {uprawnienia.listy.map((l) => (
          <li key={l}>{NAZWY_LIST[l] ?? l}</li>
        ))}
      </ul>
      <Plan {...uprawnienia} />
    </div>
  );
}
