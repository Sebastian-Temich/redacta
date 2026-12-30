import { Field, Input } from '@fluentui/react-components';
import { useEffect, useId, useRef, useState } from 'react';
import { Akcje, Alert, Naglowek, Przycisk, trescBledu, useCzynnosc } from '../../komponenty.tsx';
import { useSesja } from '../../sesja/kontekst.ts';

/** Kod na nowym komputerze, w układzie ekranu kodu z serwisu (W-03 Z1). */
export function Kod({ email, blad: bladWysylki }: { email: string; blad?: string }) {
  const { sesja } = useSesja();
  const [kod, ustawKod] = useState('');
  const [wyslano, ustawWyslano] = useState(bladWysylki === undefined);
  const [status, ustawStatus] = useState('');
  const { trwa, blad, ustawBlad, wykonaj } = useCzynnosc();
  const pole = useRef<HTMLInputElement>(null);
  const idBledu = useId();
  const bledny = blad === 'bledny_kod';

  useEffect(() => {
    if (bladWysylki !== undefined) ustawBlad(bladWysylki);
  }, [bladWysylki, ustawBlad]);
  useEffect(() => {
    if (bledny) pole.current?.focus();
  }, [bledny]);

  const potwierdz = () => {
    ustawStatus('');
    const cyfry = kod.replace(/\s/g, '');
    if (!/^\d{6}$/.test(cyfry)) {
      ustawBlad('bledny_kod');
      pole.current?.focus();
      return;
    }
    void wykonaj(() => sesja.potwierdzKod(cyfry));
  };
  const ponow = () => {
    ustawStatus('');
    void wykonaj(async () => {
      const kodBledu = await sesja.ponowKod();
      if (kodBledu !== undefined) return ustawBlad(kodBledu);
      ustawWyslano(true);
      ustawStatus('Wysłaliśmy nowy kod. Poprzedni już nie działa.');
    });
  };

  return (
    <form
      className="ekran"
      method="post"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        potwierdz();
      }}
    >
      <Naglowek>Potwierdź e-mail</Naglowek>
      {wyslano && (
        <p>
          Wysłaliśmy 6-cyfrowy kod na adres <strong>{email}</strong>. Kod jest ważny 15 minut.
        </p>
      )}
      <Field label="Kod z wiadomości">
        <Input
          ref={pole}
          inputMode="numeric"
          autoComplete="one-time-code"
          value={kod}
          onChange={(_, d) => ustawKod(d.value)}
          {...(bledny ? { 'aria-invalid': true, 'aria-describedby': idBledu } : {})}
        />
      </Field>
      <Alert id={idBledu}>{blad === undefined ? null : trescBledu(blad)}</Alert>
      <p role="status">{status}</p>
      <section className="ramka" aria-labelledby={`${idBledu}-spam`}>
        <h2 id={`${idBledu}-spam`}>Nie widzisz wiadomości?</h2>
        <p>Sprawdź folder ze spamem. Jeśli po kilku minutach nadal jej nie ma, wyślij nowy kod.</p>
      </section>
      <Akcje>
        <Przycisk type="submit" appearance="primary" trwa={trwa} wTrakcie="Sprawdzamy kod…">
          Potwierdź
        </Przycisk>
        <div className="rzad">
          <Przycisk trwa={trwa} onClick={ponow}>
            Wyślij nowy kod
          </Przycisk>
          <Przycisk appearance="subtle" className="tekstowy" trwa={trwa} onClick={() => void wykonaj(sesja.wyloguj)}>
            Wyloguj
          </Przycisk>
        </div>
      </Akcje>
    </form>
  );
}
