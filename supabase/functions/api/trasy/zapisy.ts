import { Hono } from 'hono';
import {
  czyNowyMojZapis, czyNowyZapis, czyPotwierdzenieZapisu, czyWypisanieZapisu, type MiejsceUzycia, type MojZapis,
  type ZapisNaStart,
} from '../../../../packages/kontrakt/src/index.ts';
import type { Zapytanie } from '../baza.ts';
import { BladApi } from '../bledy.ts';
import { idZeSciezki, pola, tekst } from '../dane.ts';
import { zapiszLog } from '../log.ts';
import type { Wiadomosc } from '../poczta.ts';
import { skrot, zLimitemProb } from '../proby.ts';
import { wymagajSesji } from '../sesja.ts';
import type { Kontekst, Srodowisko, Zaleznosci } from '../srodowisko.ts';
import { wiadomoscJuzNaLiscie, wiadomoscNaLiscie, wiadomoscZPotwierdzeniem } from '../wiadomosci/zapisy.ts';

/** Zapisywana przy każdej zgodzie. Zmienić razem z tekstem zgody w apps/www/src/zapis/teksty.ts (`zgoda`). */
const WERSJA_ZGODY = 'robocza-1';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const zlyToken = () => new BladApi(400, 'zly_token');
const szesnastkowo = (bajty: Uint8Array) => Array.from(bajty, (b) => b.toString(16).padStart(2, '0')).join('');
const zSzesnastkowych = (tekst: string) => Uint8Array.from(tekst.match(/../g) ?? [], (b) => parseInt(b, 16));

/** Token wypisania to HMAC identyfikatora zapisu (ADR-009). Przedrostek oddziela go od śladu demo z tym samym kluczem. */
async function podpisy(klucz: string | undefined) {
  if (!klucz) throw new Error('brak klucza HMAC');
  const hmac = await crypto.subtle.importKey('raw', zSzesnastkowych(klucz), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  const dane = (id: string) => new TextEncoder().encode(`wypisanie:${id}`);
  return {
    token: async (id: string) => szesnastkowo(new Uint8Array(await crypto.subtle.sign('HMAC', hmac, dane(id)))),
    /** Porównuje w stałym czasie. */
    pasuje: (id: string, token: string) => crypto.subtle.verify('HMAC', hmac, zSzesnastkowych(token), dane(id)),
  };
}

/** Zapisy na start (W-24). Trasy gościa odpowiadają tak samo dla każdego adresu (R2). */
export function trasyZapisow(z: Zaleznosci) {
  const { baza } = z;
  const trasy = new Hono<Srodowisko>();
  const sesjaWymagana = wymagajSesji(z);

  trasy.use('*', async (c, next) => {
    await next();
    if (c.res.status >= 500) zapiszLog(c, 'zapis.blad');
    else if (c.error instanceof BladApi && c.error.status === 429) zapiszLog(c, 'zapis.limit');
    else if (c.error instanceof BladApi && c.error.status === 400) zapiszLog(c, 'zapis.token');
  });

  /** Błąd wysyłki bez treści: serwer poczty może w niej podać adres odbiorcy. */
  const wyslij = (w: Wiadomosc) =>
    z.poczta.wyslij(w).catch(() => {
      throw new Error('poczta odrzuciła wiadomość');
    });

  trasy.post('/', async (c) => {
    const p = await pola(c);
    if (!czyNowyZapis(p) || !p.strona.startsWith('/') || p.strona.includes('\0')) throw new BladApi(422, 'niepoprawne_dane');
    const email = (tekst(p, 'email') ?? '').trim().toLowerCase();
    if (email.length > 254 || !EMAIL.test(email)) throw new BladApi(422, 'email');
    const parametry = [email, tekst(p, 'organizacja'), tekst(p, 'miejsce'), p.prezentacja, p.strona, WERSJA_ZGODY];
    const podpis = await podpisy(z.kluczHmac);
    const potwierdzenie = szesnastkowo(crypto.getRandomValues(new Uint8Array(32)));
    const potwierdzenieSkrot = await skrot(potwierdzenie);

    // Każdy przyjęty zapis zużywa próbę, bo wysyła wiadomość. Błędne dane i awaria jej nie zużywają.
    await zLimitemProb(baza, `zapis:${email}`, 'kod', async () => {
      const [w] = await baza.jakoSystem((q) =>
        q<{ wynik: { id: string; potwierdzony: boolean } }>(
          'select redacta.zapis_przyjmij($1, $2, $3, $4, $5, $6, $7) as wynik',
          [...parametry, potwierdzenieSkrot],
        ),
      );
      const { id, potwierdzony } = w!.wynik;
      const adresat = { email, adresAplikacji: z.adresAplikacji, id, wypisanie: await podpis.token(id) };
      // Przed odpowiedzią: przy policy = "oneshot" praca w tle ginie razem z procesem.
      await wyslij(potwierdzony ? wiadomoscJuzNaLiscie(adresat) : wiadomoscZPotwierdzeniem({ ...adresat, potwierdzenie }));
      return { ok: false };
    });
    zapiszLog(c, 'zapis.przyjety');
    return c.json({ stan: 'link_wyslany' });
  });

  trasy.post('/potwierdz', async (c) => {
    const p = await pola(c).catch(() => undefined);
    if (!czyPotwierdzenieZapisu(p)) throw zlyToken();
    const token = await skrot(p.token);
    const { ok } = await zLimitemProb(baza, `zapis-potwierdzenie:${token}`, 'kod', async () => {
      const [w] = await baza.jakoSystem((q) => q<{ id: string | null }>('select redacta.zapis_potwierdz($1) as id', [token]));
      return { ok: w!.id !== null };
    });
    if (!ok) throw zlyToken();
    zapiszLog(c, 'zapis.potwierdzony');
    return c.json({ stan: 'potwierdzony' });
  });

  // Drugie wypisanie tym samym linkiem też się udaje: danych już nie ma, czyli jest tak, jak osoba chciała.
  trasy.post('/wypisz', async (c) => {
    const p = await pola(c).catch(() => undefined);
    if (!czyWypisanieZapisu(p)) throw zlyToken();
    const podpis = await podpisy(z.kluczHmac);
    const { ok } = await zLimitemProb(baza, `zapis-wypisanie:${p.id}`, 'kod', async () => ({ ok: await podpis.pasuje(p.id, p.token) }));
    if (!ok) throw zlyToken();
    await baza.jakoSystem((q) => q('select redacta.zapis_wypisz($1)', [p.id]));
    zapiszLog(c, 'zapis.wypisany');
    return c.json({ stan: 'wypisany' });
  });

  // Osoba zalogowana: adres pochodzi wyłącznie z sesji ----------------------------------------------------

  trasy.get('/moje', sesjaWymagana, async (c) => {
    const [w] = await baza.jakoOsoba(c.get('sesja').kto, (q) => q<MojZapis>('select redacta.zapis_moj() as zapisany'));
    return c.json({ zapisany: w!.zapisany } satisfies MojZapis);
  });

  trasy.post('/moje', sesjaWymagana, async (c) => {
    const p = await pola(c);
    if (!czyNowyMojZapis(p)) throw new BladApi(422, 'niepoprawne_dane');
    const { kto, uzytkownik } = c.get('sesja');
    const podpis = await podpisy(z.kluczHmac);
    // Oznacza w bazie wiadomość tej próby, więc wycofanie nie ruszy zapisu, na który czeka inna.
    const proba = await skrot(szesnastkowo(crypto.getRandomValues(new Uint8Array(32))));
    const [w] = await baza.jakoOsoba(kto, (q) =>
      q<{ wynik: { id: string; nowy: boolean } }>('select redacta.zapis_moj_przygotuj($1, $2, $3) as wynik', [
        p.strona, WERSJA_ZGODY, proba,
      ]),
    );
    const { id, nowy } = w!.wynik;
    let zapisany = true;
    if (nowy) {
      // Poza transakcją: wolna poczta nie trzyma połączenia ani blokad w bazie.
      try {
        await wyslij(
          wiadomoscNaLiscie({ email: uzytkownik.email, adresAplikacji: z.adresAplikacji, id, wypisanie: await podpis.token(id) }),
        );
      } catch (blad) {
        // Bez wiadomości osoba nie miałaby linku „Wypisz się”, więc nowy zapis znika, a wcześniejszy zostaje.
        await baza.jakoSystem((q) => q('select redacta.zapis_moj_wycofaj($1, $2)', [id, proba]));
        throw blad;
      }
      // Wypisanie w trakcie wysyłki wygrywa, więc odpowiedź podaje stan z bazy.
      const [po] = await baza.jakoSystem((q) =>
        q<MojZapis>('select redacta.zapis_moj_potwierdz($1, $2, $3, $4) as zapisany', [id, uzytkownik.email, p.strona, WERSJA_ZGODY]),
      );
      zapisany = po!.zapisany;
    }
    if (zapisany) zapiszLog(c, 'zapis.potwierdzony');
    return c.json({ zapisany } satisfies MojZapis);
  });

  trasy.delete('/moje', sesjaWymagana, async (c) => {
    await baza.jakoOsoba(c.get('sesja').kto, (q) => q('select redacta.zapis_moj_usun()'));
    zapiszLog(c, 'zapis.wypisany');
    return c.json({ zapisany: false } satisfies MojZapis);
  });

  return trasy;
}

const MIEJSCA: Record<MiejsceUzycia, string> = {
  urzad: 'Urząd lub samorząd', firma: 'Firma', iod: 'Inspektor ochrony danych', samodzielnie: 'Samodzielnie',
};
const CZAS = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Warsaw' });

/** Arkusz wykonałby tekst od `=`, `+`, `-`, `@`, tabulatora albo nowego wiersza jako formułę, więc dostaje apostrof. */
const komorka = (tekst: string) => `"${(/^\s*[=+\-@\t\r\n]/.test(tekst) ? `'${tekst}` : tekst).replaceAll('"', '""')}"`;

/** Średnik i znacznik UTF-8 na początku: tak polski Excel otwiera plik z kolumnami i polskimi znakami. */
export function plikCsv(lista: ZapisNaStart[]): string {
  const wiersze = [
    ['E-mail', 'Organizacja', 'Gdzie użyje Redacty', 'Prezentacja', 'Strona', 'Wersja zgody', 'Zgoda', 'Potwierdzono'],
    ...lista.map((w) => [
      w.email, w.organizacja ?? '', MIEJSCA[w.miejsce], w.prezentacja ? 'tak' : 'nie', w.strona, w.zgoda_wersja,
      CZAS.format(new Date(w.zgoda_kiedy)), CZAS.format(new Date(w.potwierdzono)),
    ]),
  ];
  return `\uFEFF${wiersze.map((w) => `${w.map(komorka).join(';')}\r\n`).join('')}`;
}

/** Lista zapisów w panelu ISKT. Rolę i drugi składnik sprawdza trasyAdmina, jak w oczekujace.ts, a drugi raz SQL. */
export function trasyListyZapisow(z: Zaleznosci) {
  const wBazie = <W>(c: Kontekst, praca: (q: Zapytanie) => Promise<W>) => z.baza.jakoOsoba(c.get('sesja').kto, praca);

  return new Hono<Srodowisko>()
    .get('/zapisy', async (c) => {
      const [w] = await wBazie(c, (q) => q<{ lista: ZapisNaStart[] }>('select redacta.zapisy_lista() as lista'));
      return c.json(w!.lista);
    })
    .get('/zapisy.csv', async (c) => {
      const [w] = await wBazie(c, (q) => q<{ lista: ZapisNaStart[] }>('select redacta.zapisy_pobierz() as lista'));
      zapiszLog(c, 'admin.zmiana', 'zapisy_pobranie');
      return c.body(plikCsv(w!.lista), 200, {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': 'attachment; filename="zapisy-na-start.csv"',
      });
    })
    .delete('/zapisy/:id', async (c) => {
      const id = idZeSciezki(c);
      await wBazie(c, (q) => q('select redacta.zapis_usun($1)', [id]));
      zapiszLog(c, 'admin.zmiana', 'zapis_usuniecie');
      return c.body(null, 204);
    });
}
