import { Hono } from 'hono';
import type { BladHasla, DaneKonta, DaneZaproszenia, KontoPanelu } from '../../../../packages/kontrakt/src/index.ts';
import type { WynikAuth } from '../auth.ts';
import { losoweHaslo, zaproszoneDoIskt, type KontoAuth, type ZmianaKonta } from '../auth-admin.ts';
import { BladApi } from '../bledy.ts';
import { wymagajDostepu, type StanOsoby } from '../dostep.ts';
import { potwierdzKodKonta } from '../kody.ts';
import { zapiszLog } from '../log.ts';
import { zlozWiadomosc } from '../poczta.ts';
import { skrot, zajmijPowiadomienie, zLimitemProb } from '../proby.ts';
import { wymagajSesji, wymagajUrzadzenia } from '../sesja.ts';
import type { Kontekst, Srodowisko, Zaleznosci } from '../srodowisko.ts';
import { adresEmail, odpowiedzSesji, polaZadania, tekst } from './sesja.ts';

/** Zapisywana przy akceptacji. Zmienić razem z treścią strony /regulamin. */
const WERSJA_REGULAMINU = 'robocza-2';

/** Limity z packages/kontrakt (sprawdzHaslo); test pilnuje, że są takie same. */
function noweHaslo(wartosc: unknown): string {
  const haslo = tekst(wartosc, 1000);
  const blad: BladHasla | undefined =
    [...haslo].length < 12
      ? 'haslo_za_krotkie'
      : new TextEncoder().encode(haslo).length > 72
        ? 'haslo_za_dlugie'
        : undefined;
  if (blad) throw new BladApi(422, blad);
  return haslo;
}

/**
 * Wynik wysyłki wiadomości. Auth odmawia drugiej w tej samej sekundzie tylko dla adresu z kontem,
 * więc taka odmowa nie może zmienić odpowiedzi (W-02 R5).
 */
function wyslane(wynik: WynikAuth<unknown>): boolean {
  if (wynik.ok) return true;
  if (wynik.kod === 'over_email_send_rate_limit') return false;
  if (wynik.kod === 'validation_failed' || wynik.kod === 'email_address_invalid') {
    throw new BladApi(422, 'niepoprawne_dane');
  }
  throw new BladApi(503, 'auth_niedostepne');
}

/** Konto w serwisie Redacty (W-02). */
export function trasyKonta(z: Zaleznosci) {
  const { auth, authAdmin, baza } = z;
  const trasy = new Hono<Srodowisko>();
  const sesjaWymagana = wymagajSesji(z);

  trasy.use('*', async (c, next) => {
    await next();
    if (c.res.status >= 500) zapiszLog(c, 'konto.blad');
  });

  const zLogiemLimitu = (c: Kontekst) => (blad: unknown) => {
    if (blad instanceof BladApi && blad.status === 429) zapiszLog(c, 'konto.limit_prob');
    throw blad;
  };

  /** Hasło konta potwierdzonego i zaproszonego do ISKT zmienia tylko właściciel adresu, linkiem. */
  const doPrzejecia = (konto: KontoAuth | undefined) =>
    konto !== undefined && !konto.email_confirmed_at && !zaproszoneDoIskt(konto);

  /** Zwraca `false`, gdy konta nie wolno dalej zmieniać (patrz `doPrzejecia`) albo gdy już go nie ma. */
  async function zmienNiepotwierdzone(id: string, zmiana: ZmianaKonta): Promise<boolean> {
    const wynik = await authAdmin.zmien(id, zmiana);
    if (!wynik.ok && wynik.status !== 404) throw new BladApi(503, 'auth_niedostepne');
    return wynik.ok && doPrzejecia(wynik.dane);
  }

  /** Dla konta zaproszonego do ISKT nic nie wysyła: nowy kod unieważniłby link z zaproszenia. */
  async function wyslijKod(email: string): Promise<KontoAuth | undefined> {
    const konto = await authAdmin.znajdz(email);
    if (!konto || !zaproszoneDoIskt(konto)) wyslane(await auth.wyslijKod(email));
    return konto;
  }

  /** Ktoś rejestruje adres, który ma już konto (W-02). Wynik widać tylko w logu, nigdy w odpowiedzi. */
  async function wyslijMaszJuzKonto(c: Kontekst, email: string): Promise<void> {
    try {
      if (!(await zajmijPowiadomienie(baza, email))) return;
      // „poczta.start” bez „poczta.wyslana” i „poczta.blad” to wysyłka przerwana razem z procesem (policy = "oneshot").
      zapiszLog(c, 'poczta.start', 'masz_juz_konto');
      await z.poczta.wyslij(
        zlozWiadomosc({
          do: email,
          temat: 'Masz już konto',
          akapity: [
            'Ktoś próbował założyć konto w Redakcie z tym adresem, ale konto już istnieje. Nic się w nim nie zmieniło.',
            'Jeśli to Ty, zaloguj się albo ustaw nowe hasło. Jeśli nie, zignoruj tę wiadomość.',
          ],
          odnosniki: [
            { adres: `${z.adresAplikacji}/logowanie`, tekst: 'Zaloguj się' },
            { adres: `${z.adresAplikacji}/haslo`, tekst: 'Nie pamiętam hasła' },
          ],
        }),
      );
      zapiszLog(c, 'poczta.wyslana', 'masz_juz_konto');
    } catch {
      zapiszLog(c, 'poczta.blad', 'masz_juz_konto');
    }
  }

  /**
   * Przygotowuje niepotwierdzone konto z hasłem z tego żądania i zwraca jego identyfikator. Kod wysyła dopiero
   * wołający: zmiana hasła unieważnia kod, więc po wysyłce hasła nie wolno już ruszać. Bez przejęcia
   * niepotwierdzonego konta ktoś mógłby wcześniej założyć je na cudzy adres i znać hasło po potwierdzeniu.
   */
  async function przygotuj(email: string, haslo: string, klucz: string): Promise<string | undefined> {
    const app_metadata = { rejestracja: await skrot(klucz) };
    // Wyjątek: przy dwóch równoczesnych zapytaniach drugie dostaje z Auth 500, a konto już jest.
    const nowe = await authAdmin.utworz({ email, password: haslo, app_metadata }).catch(() => undefined);
    if (nowe?.ok) return nowe.dane.id;
    if (nowe && nowe.kod !== 'email_exists') {
      const zlyAdres = nowe.kod === 'validation_failed' || nowe.kod === 'email_address_invalid';
      throw zlyAdres ? new BladApi(422, 'niepoprawne_dane') : new BladApi(503, 'auth_niedostepne');
    }

    const konto = await authAdmin.znajdz(email);
    if (!konto) throw new BladApi(503, 'auth_niedostepne');
    if (!doPrzejecia(konto)) return undefined;
    // Znacznik przed sprawdzeniem hasła: kto zmieni hasło później, zmieni też znacznik (patrz /potwierdz).
    if (!(await zmienNiepotwierdzone(konto.id, { app_metadata }))) return undefined;

    const proba = await auth.zaloguj(email, haslo);
    if (proba.ok) {
      // Konto potwierdzono przed chwilą, i to z tym samym hasłem.
      await auth.wyloguj(proba.dane.access_token);
      return undefined;
    }
    if (proba.status === 429) throw new BladApi(503, 'auth_niedostepne');
    if (proba.kod === 'email_not_confirmed') return konto.id;

    // Inne hasło. Najpierw unieważnienie starego kodu, żeby nikt nie potwierdził konta w trakcie zmiany.
    if (!(await zmienNiepotwierdzone(konto.id, { email }))) return undefined;
    const zmienione = await zmienNiepotwierdzone(konto.id, { password: haslo, app_metadata });
    // Odczyt po zapisie: odpowiedź na zmianę może mieć stan konta sprzed równoczesnego zaproszenia.
    if (zmienione && doPrzejecia(await authAdmin.znajdz(email))) return konto.id;
    // Potwierdzenie albo zaproszenie zdążyło w trakcie: hasło z tego żądania nie może zostać.
    await authAdmin.zmien(konto.id, { password: losoweHaslo() });
    return undefined;
  }

  trasy.post('/rejestracja', async (c) => {
    const pola = await polaZadania(c);
    const imie = tekst(pola.imie_nazwisko, 1000).trim();
    if (imie.length < 2 || imie.length > 120) throw new BladApi(422, 'niepoprawne_dane');
    const email = adresEmail(pola.email);
    const klucz = tekst(pola.klucz, 100);
    const haslo = noweHaslo(pola.haslo);
    if (pola.regulamin !== true) throw new BladApi(422, 'regulamin');

    // Nowe konto i wysyłka kodu trwają dłużej niż odczyt istniejącego, więc każda odpowiedź czeka tyle samo.
    const najwczesniej = new Promise((ok) => setTimeout(ok, z.czasRejestracji));
    const id = await przygotuj(email, haslo, klucz);
    if (id) {
      await baza.jakoSystem((q) => q('select redacta.konto_zarejestruj($1, $2, $3)', [id, imie, WERSJA_REGULAMINU]));
    }
    const konto = await wyslijKod(email);
    zapiszLog(c, 'konto.rejestracja');
    // Przed czekaniem: przy policy = "oneshot" proces kończy się razem z odpowiedzią, a z nim praca w tle.
    if (konto?.email_confirmed_at) z.wTle(wyslijMaszJuzKonto(c, email));
    await najwczesniej;
    return c.json({ stan: 'kod_wyslany' });
  });

  trasy.post('/potwierdz', async (c) => {
    const pola = await polaZadania(c);
    const email = adresEmail(pola.email);
    const kod = tekst(pola.kod, 20);
    const klucz = tekst(pola.klucz, 100);
    let tokeny = await potwierdzKodKonta(z, email, kod).catch((blad: unknown) => {
      if (blad instanceof BladApi && blad.status === 400) zapiszLog(c, 'konto.kod_bledny');
      return zLogiemLimitu(c)(blad);
    });

    const konto = await auth.uzytkownik(tokeny.access_token);
    if (!konto.ok) throw new BladApi(503, 'auth_niedostepne');
    if (konto.dane.app_metadata?.rejestracja !== (await skrot(klucz))) {
      // Hasło podał ktoś inny niż osoba z kodem. Zostaje losowe, a właściciel adresu ustawi własne linkiem.
      const haslo = losoweHaslo();
      const zmiana = await authAdmin.zmien(konto.dane.id, { password: haslo });
      const nowe = zmiana.ok ? await auth.zaloguj(email, haslo) : zmiana;
      if (!nowe.ok) throw new BladApi(503, 'auth_niedostepne');
      tokeny = nowe.dane;
    }
    const odpowiedz = await odpowiedzSesji(z, c, tokeny);
    zapiszLog(c, 'konto.potwierdzenie');
    return c.json(odpowiedz);
  });

  /** Nowy kod. Z hasłem: po logowaniu na niepotwierdzone konto, gdy przeglądarka nie ma już klucza z rejestracji. */
  trasy.post('/kod', async (c) => {
    const pola = await polaZadania(c);
    const email = adresEmail(pola.email);
    if (pola.haslo === undefined) {
      await wyslijKod(email);
      return c.json({ stan: 'kod_wyslany' });
    }
    const haslo = tekst(pola.haslo, 128);
    const klucz = tekst(pola.klucz, 100);
    const wynik = await zLimitemProb(baza, email, 'haslo', async () => {
      const w = await auth.zaloguj(email, haslo);
      if (!w.ok && w.status === 429) throw new BladApi(503, 'auth_niedostepne');
      return { ok: !w.ok && w.kod === 'email_not_confirmed' };
    }).catch(zLogiemLimitu(c));
    if (!wynik.ok) throw new BladApi(400, 'zle_dane');
    await przygotuj(email, haslo, klucz);
    await wyslijKod(email);
    return c.json({ stan: 'kod_wyslany' });
  });

  trasy.post('/haslo', async (c) => {
    wyslane(await auth.wyslijLink(adresEmail((await polaZadania(c)).email)));
    return c.json({ stan: 'link_wyslany' });
  });

  /** Hasło sprawdzamy przed linkiem, bo link działa tylko raz. Sesje kończy wyzwalacz w bazie (W-02 R4). */
  trasy.post('/haslo/nowe', async (c) => {
    const pola = await polaZadania(c);
    const token = tekst(pola.token, 200);
    const haslo = noweHaslo(pola.haslo);
    const link = await auth.potwierdzLink(pola.zaproszenie === true ? 'invite' : 'recovery', token);
    if (!link.ok) {
      if (link.status === 429) throw new BladApi(503, 'auth_niedostepne');
      throw new BladApi(400, 'link_wygasl');
    }
    const konto = await auth.uzytkownik(link.dane.access_token);
    const zmiana = konto.ok ? await authAdmin.zmien(konto.dane.id, { password: haslo }) : konto;
    if (!zmiana.ok) throw new BladApi(503, 'auth_niedostepne');
    zapiszLog(c, 'konto.haslo');
    return c.body(null, 204);
  });

  trasy.post('/zaproszenie', async (c) => {
    const token = await skrot(tekst((await polaZadania(c)).token, 200));
    const [w] = await baza.jakoSystem((q) =>
      q<{ dane: DaneZaproszenia | null }>('select redacta.zaproszenie_sprawdz($1) as dane', [token]),
    );
    if (!w?.dane) throw new BladApi(404, 'zaproszenie_wygaslo');
    return c.json(w.dane);
  });

  // Wystarcza sesja: kod nowego komputera (W-03 R1) chroni listy i wzory, a nie dane własnego konta.
  trasy.get('/', sesjaWymagana, async (c) => {
    const { kto, uzytkownik } = c.get('sesja');
    const [w] = await baza.jakoOsoba(kto, (q) =>
      q<Omit<DaneKonta, 'email'>>(
        `select redacta.moj_dostep() as dostep, redacta.moja_prosba() as prosba,
           not exists (select 1 from redacta.osoby where user_id = auth.uid()) as wybor_dostepu,
           (select imie_nazwisko from redacta.konta where user_id = auth.uid()) as imie_nazwisko`,
      ),
    );
    if (!w) throw new Error('brak wyniku moj_dostep');
    return c.json({ ...w, email: uzytkownik.email } satisfies DaneKonta);
  });

  // Liczby jednostki i zmiany list nie są danymi samego konta, więc tu nowy komputer wymaga kodu.
  trasy.get('/panel', sesjaWymagana, wymagajUrzadzenia, async (c) => {
    const [w] = await baza.jakoOsoba(c.get('sesja').kto, (q) =>
      q<{ konto: Omit<KontoPanelu, 'dostep'> & { dostep: { stan: StanOsoby } } }>('select redacta.konto_panelu() as konto'),
    );
    if (!w) throw new Error('konto_panelu bez wyniku');
    wymagajDostepu(c, w.konto.dostep.stan);
    return c.json(w.konto);
  });

  trasy.delete('/', sesjaWymagana, async (c) => {
    await baza.jakoOsoba(c.get('sesja').kto, (q) => q('select redacta.konto_usun()'));
    zapiszLog(c, 'konto.usuniecie');
    return c.body(null, 204);
  });

  return trasy;
}
