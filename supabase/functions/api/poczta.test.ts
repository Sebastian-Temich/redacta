import { createServer, type AddressInfo, type Server } from 'node:net';
import { afterEach, expect, it } from 'vitest';
import { ustawieniaPoczty, utworzPoczte, zlozWiadomosc } from './poczta.ts';

let serwer: Server | undefined;
afterEach(() => void serwer?.close());

/** Najprostszy serwer SMTP: zapisuje polecenia i treść albo odrzuca odbiorcę. */
async function smtp(odbiorcaOk = true) {
  const linie: string[] = [];
  serwer = createServer((g) => {
    let tresc = false;
    let bufor = '';
    g.write('220 test\r\n');
    g.on('error', () => {});
    g.on('data', (d) => {
      bufor += d.toString();
      const gotowe = bufor.split('\r\n');
      bufor = gotowe.pop()!;
      for (const linia of gotowe) {
        linie.push(linia);
        if (tresc) {
          if (linia !== '.') continue;
          tresc = false;
          g.write('250 ok\r\n');
        } else if (linia === 'DATA') {
          tresc = true;
          g.write('354 dalej\r\n');
        } else if (linia === 'QUIT') g.end('221 koniec\r\n');
        else g.write(linia.startsWith('RCPT') && !odbiorcaOk ? '550 nie\r\n' : '250 ok\r\n');
      }
    });
  });
  await new Promise<void>((ok) => serwer!.listen(0, '127.0.0.1', ok));
  const { port } = serwer.address() as AddressInfo;
  return { linie, poczta: utworzPoczte({ host: '127.0.0.1', port, nadawca: 'Redacta <redacta@example.com>' }) };
}

const wiadomosc = (adres: string) =>
  zlozWiadomosc({
    do: adres, temat: 'Kod', akapity: ['A & <b>'],
    odnosniki: [{ adres: 'https://x.test/?a="b"', tekst: 'Otwórz' }, { adres: 'https://x.test/drugi', tekst: 'Drugi' }],
  });

it('wysyła wiadomość do jednego odbiorcy przez SMTP', async () => {
  const { linie, poczta } = await smtp();
  await poczta.wyslij(wiadomosc('jan@example.com'));
  expect(linie.filter((l) => l.startsWith('RCPT'))).toEqual(['RCPT TO:<jan@example.com>']);
  expect(linie).toContain('Subject: Kod');
});

it('odrzucony odbiorca i nieosiągalny serwer kończą się wyjątkiem', async () => {
  const { poczta } = await smtp(false);
  await expect(poczta.wyslij(wiadomosc('jan@example.com'))).rejects.toThrow();
  serwer!.close();
  await expect(poczta.wyslij(wiadomosc('jan@example.com'))).rejects.toThrow();
});

it('treść HTML jest zabezpieczona, a wersja tekstowa ma pełne odnośniki', () => {
  const w = wiadomosc('jan@example.com');
  expect(w.html).toContain('<p>A &amp; &lt;b&gt;</p>');
  expect(w.html).toContain('href="https://x.test/?a=&quot;b&quot;"');
  expect(w.html).toContain('href="https://x.test/drugi"');
  expect(w.tekst).toBe('Kod\n\nA & <b>\n\nOtwórz: https://x.test/?a="b"\n\nDrugi: https://x.test/drugi');
});

it('puste SMTP_HOST oznacza lokalną skrzynkę, a pełne ustawienia idą z SMTP_*', () => {
  expect(ustawieniaPoczty(() => '')).toMatchObject({ host: 'inbucket', port: 1025 });
  const env: Record<string, string> = {
    SMTP_HOST: 'smtp.example.com', SMTP_PORT: '465', SMTP_USER: 'u', SMTP_PASS: 'h', SMTP_NADAWCA: 'R <r@example.com>',
  };
  expect(ustawieniaPoczty((n) => env[n])).toEqual({
    host: 'smtp.example.com', port: 465, uzytkownik: 'u', haslo: 'h', nadawca: 'R <r@example.com>',
  });
});
