import { Field, Input, Link } from '@fluentui/react-components';
import { useEffect, useId, useRef, useState } from 'react';
import { Akcje, Alert, Naglowek, Przycisk, trescBledu, useCzynnosc } from '../../komponenty.tsx';
import { useSesja } from '../../sesja/kontekst.ts';
import { TEKSTY } from '../../teksty.ts';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Strony serwisu otwierają się w przeglądarce, a panel w Wordzie zostaje. */
export const DoSerwisu = ({ adres, children }: { adres: string; children: string }) => (
  <Link href={adres} target="_blank" rel="noopener noreferrer" inline>
    {children}
  </Link>
);

export function Logowanie() {
  const { sesja } = useSesja();
  const [email, ustawEmail] = useState('');
  const [haslo, ustawHaslo] = useState('');
  const [bledne, ustawBledne] = useState<('email' | 'haslo')[]>([]);
  const { trwa, blad, ustawBlad, wykonaj } = useCzynnosc();
  const formularz = useRef<HTMLFormElement>(null);
  const idBledu = useId();

  useEffect(() => {
    if (blad !== undefined) formularz.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [blad, bledne]);

  const wyslij = () => {
    const adres = email.trim();
    const zle = [
      ...(adres.length <= 254 && EMAIL.test(adres) ? [] : (['email'] as const)),
      ...(haslo.length >= 1 && haslo.length <= 128 ? [] : (['haslo'] as const)),
    ];
    if (zle.length) {
      ustawBledne([...zle]);
      ustawBlad('niepoprawne_dane');
      return;
    }
    ustawBledne([]);
    void wykonaj(async () => {
      try {
        await sesja.zaloguj(adres, haslo);
      } catch (b) {
        const kod = (b as { kod?: unknown }).kod;
        if (kod === 'zle_dane' || kod === 'niepoprawne_dane') ustawBledne(['email', 'haslo']);
        throw b;
      }
    });
  };

  const pole = (nazwa: 'email' | 'haslo') =>
    bledne.includes(nazwa) ? { 'aria-invalid': true, 'aria-describedby': idBledu } : {};

  return (
    <form
      ref={formularz}
      className="ekran"
      method="post"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        wyslij();
      }}
    >
      <Naglowek>Zaloguj się do Redacty</Naglowek>
      <p className="podpis">Użyj konta założonego w serwisie Redacta.</p>
      <Field label="E-mail służbowy">
        <Input type="email" autoComplete="username" value={email} onChange={(_, d) => ustawEmail(d.value)} {...pole('email')} />
      </Field>
      <Field label="Hasło">
        <Input
          type="password"
          autoComplete="current-password"
          value={haslo}
          onChange={(_, d) => ustawHaslo(d.value)}
          {...pole('haslo')}
        />
      </Field>
      <Alert id={idBledu}>
        {blad === undefined ? null : blad === 'adres_niepotwierdzony' ? (
          // Logowanie w serwisie wysyła nowy kod (E-002).
          <>
            {TEKSTY.niepotwierdzony} <DoSerwisu adres="/logowanie">Potwierdź e-mail</DoSerwisu>
          </>
        ) : (
          trescBledu(blad)
        )}
      </Alert>
      <p className="podpis">Na tym komputerze zapamiętamy Cię przez 30 dni.</p>
      <div className="odnosniki">
        <DoSerwisu adres="/haslo">Nie pamiętam hasła</DoSerwisu>
        <DoSerwisu adres="/rejestracja">Załóż konto w serwisie</DoSerwisu>
      </div>
      <Akcje>
        <Przycisk type="submit" appearance="primary" trwa={trwa} wTrakcie="Logujemy…">
          Zaloguj się
        </Przycisk>
      </Akcje>
    </form>
  );
}
