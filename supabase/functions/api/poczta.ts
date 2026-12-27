import nodemailer from 'nodemailer';

/** Wiadomość z API: zaproszenia (W-05), kody nowych komputerów (W-03) i „Masz już konto” (W-02). */
export interface Wiadomosc {
  do: string;
  temat: string;
  tekst: string;
  html: string;
}

export interface Poczta {
  /** Kończy się wyjątkiem, gdy serwer poczty nie przyjął wiadomości. */
  wyslij(wiadomosc: Wiadomosc): Promise<void>;
}

export interface UstawieniaPoczty {
  host: string;
  port: number;
  uzytkownik?: string;
  haslo?: string;
  nadawca: string;
}

/**
 * Puste SMTP_HOST oznacza skrzynkę lokalnego Supabase pod jej aliasem w sieci Dockera. Nazwy kontenera
 * (`supabase_inbucket_redacta`) Edge Runtime nie rozwiązuje z powodu podkreśleń, tak jak nazwy bazy w baza.ts.
 */
export function ustawieniaPoczty(zmienna: (nazwa: string) => string | undefined): UstawieniaPoczty {
  const nadawca = zmienna('SMTP_NADAWCA') || 'Redacta <redacta@example.com>';
  const host = zmienna('SMTP_HOST');
  if (!host) return { host: 'inbucket', port: 1025, nadawca };
  const uzytkownik = zmienna('SMTP_USER');
  const haslo = zmienna('SMTP_PASS');
  return {
    host,
    port: Number(zmienna('SMTP_PORT') || 587),
    nadawca,
    ...(uzytkownik ? { uzytkownik, haslo: haslo ?? '' } : {}),
  };
}

export function utworzPoczte(u: UstawieniaPoczty): Poczta {
  const transport = nodemailer.createTransport({
    host: u.host,
    port: u.port,
    secure: u.port === 465,
    // Hasło nigdy nie idzie otwartym połączeniem.
    requireTLS: u.uzytkownik !== undefined,
    ...(u.uzytkownik === undefined ? {} : { auth: { user: u.uzytkownik, pass: u.haslo ?? '' } }),
    connectionTimeout: 5_000,
    greetingTimeout: 5_000,
    socketTimeout: 10_000,
  });
  return {
    async wyslij({ do: adres, temat, tekst, html }) {
      // Adres jako obiekt: przecinek w tekście utworzyłby kilku odbiorców.
      await transport.sendMail({ from: u.nadawca, to: { name: '', address: adres }, subject: temat, text: tekst, html });
    },
  };
}

const ENCJE: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const html = (tekst: string) => tekst.replace(/[&<>"']/g, (z) => ENCJE[z]!);

/** Składa wiadomość w układzie szablonów z supabase/templates. Wszystkie teksty są zabezpieczane przed HTML. */
export function zlozWiadomosc(w: {
  do: string;
  temat: string;
  akapity: string[];
  odnosniki?: { adres: string; tekst: string }[];
}): Wiadomosc {
  const { odnosniki = [] } = w;
  return {
    do: w.do,
    temat: w.temat,
    tekst: [w.temat, ...w.akapity, ...odnosniki.map((o) => `${o.tekst}: ${o.adres}`)].join('\n\n'),
    html: `<!doctype html>
<html lang="pl">
  <body style="font-family: 'Segoe UI', sans-serif; font-size: 16px; line-height: 1.5; color: #14201f">
    <h1 style="font-size: 22px">${html(w.temat)}</h1>
${w.akapity.map((a) => `    <p>${html(a)}</p>`).join('\n')}
${odnosniki.map((o) => `    <p><a href="${html(o.adres)}" style="color: #0b4f4a">${html(o.tekst)}</a></p>\n`).join('')}  </body>
</html>
`,
  };
}
