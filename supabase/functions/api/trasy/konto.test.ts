import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SCIEZKA_UPRAWNIEN, SCIEZKI_KONTA, SCIEZKI_SESJI, sprawdzHaslo, type OdpowiedzSesji,
} from '../../../../packages/kontrakt/src/index.ts';
import { utworzApi } from '../app.ts';
import { BladApi } from '../bledy.ts';
import { skrotAdresu } from '../proby.ts';
import { CZAS_STARTU, HASLO, JEDNOSTKA_A, KOD_REJESTRACJI, utworzStanowisko, type Stanowisko } from '../testy/stanowisko.ts';

let s: Stanowisko;
const log: string[] = [];

beforeAll(async () => {
  s = await utworzStanowisko();
}, CZAS_STARTU);
afterAll(() => s?.zamknij());
beforeEach(() => {
  vi.restoreAllMocks();
  log.length = 0;
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void log.push(a.map(String).join(' ')));
  }
  s.pocztaAuth.length = 0;
  s.skrzynka.length = 0;
  s.awaria.poczta = false;
  s.awaria.wlaczona = false;
  s.awaria.limit = false;
});

const NOWE_HASLO = 'nowe-przykladowe-haslo';
const odpowiedz = async (o: Response) => {
  const tekst = await o.text();
  return { status: o.status, tresc: (tekst ? JSON.parse(tekst) : null) as Record<string, unknown> | null };
};
const post = async (sciezka: string, tresc: unknown) => odpowiedz(await s.wyslij('POST', sciezka, { tresc }));

let numer = 0;
const nowyAdres = () => `nowa-${(numer += 1)}@gmina.example`;
const dane = (email: string, reszta: object = {}) => ({
  imie_nazwisko: 'Jan Testowy', email, haslo: HASLO, regulamin: true, klucz: `klucz-${email}`, ...reszta,
});
const zarejestruj = (email: string, reszta?: object) => post(SCIEZKI_KONTA.rejestracja, dane(email, reszta));
const potwierdz = (email: string, reszta: object = {}) =>
  post(SCIEZKI_KONTA.potwierdz, { email, kod: KOD_REJESTRACJI, klucz: `klucz-${email}`, ...reszta });
const zaloguj = (email: string, haslo = HASLO) => post(SCIEZKI_SESJI.zaloguj, { email, haslo });
const konto = async (token: string) => odpowiedz(await s.wyslij('GET', SCIEZKI_KONTA.konto, { token }));
const doListy = async (email: string) => {
  await s.sql('update redacta.jednostki set stanowiska = 1000 where id = $1', [JEDNOSTKA_A]);
  await s.sql(
    `insert into redacta.osoby (organizacja_id, jednostka_id, imie_nazwisko, email, rola, stan)
     select organizacja_id, id, 'Jan Testowy', $2, 'uzytkownik', 'zaproszona' from redacta.jednostki where id = $1`,
    [JEDNOSTKA_A, email],
  );
};
const minelaSekunda = (email: string) =>
  s.sql("update auth.users set confirmation_sent_at = confirmation_sent_at - interval '2 seconds' where email = $1", [email]);
const ile = async (email: string) => (await s.sql('select id from auth.users where email = $1', [email])).length;
const wyslanyLink = async (email: string) => {
  expect(await post(SCIEZKI_KONTA.haslo, { email })).toEqual({ status: 200, tresc: { stan: 'link_wyslany' } });
  return s.pocztaAuth.at(-1)!.token!;
};

describe('rejestracja i kod', () => {
  it('W-02/K1: adres z listy osób po kodzie ma organizację i aktywny dostęp', async () => {
    const email = nowyAdres();
    await doListy(email);
    expect(await zarejestruj(` ${email.toUpperCase()} `, { klucz: `klucz-${email}` })).toEqual({
      status: 200,
      tresc: { stan: 'kod_wyslany' },
    });
    expect(s.pocztaAuth).toEqual([{ rodzaj: 'kod', email }]);
    const sesja = await potwierdz(email, { kod: `${KOD_REJESTRACJI.slice(0, 3)} ${KOD_REJESTRACJI.slice(3)}` });
    expect(sesja).toMatchObject({ status: 200, tresc: { token: expect.any(String), role: [] } });
    expect(await konto((sesja.tresc as unknown as OdpowiedzSesji).token)).toMatchObject({
      status: 200,
      tresc: { imie_nazwisko: 'Jan Testowy', email, dostep: { stan: 'aktywna', organizacja: 'Gmina Przykładowa' } },
    });
    expect(
      await s.sql('select wersja from redacta.akceptacje_regulaminu a join auth.users u on u.id = a.user_id where email = $1', [email]),
    ).toEqual([{ wersja: 'robocza-2' }]);
    expect((await zaloguj(email)).status).toBe(200);
  });

  it('W-02/K2: adres spoza listy czeka na dostęp i nie dostaje wzorów ani list', async () => {
    const email = nowyAdres();
    await zarejestruj(email);
    const token = (await potwierdz(email)).tresc!.token as string;
    expect((await konto(token)).tresc).toMatchObject({
      dostep: { stan: 'czeka', organizacja: null, listy: [] }, wybor_dostepu: true, prosba: null,
    });
    // Trasy list i wzorów powstaną w kolejnych zadaniach (dziś 404); ten test pilnuje, że nigdy nie dadzą 2xx.
    for (const sciezka of [SCIEZKA_UPRAWNIEN, '/api/listy', '/api/wzory/1']) {
      expect((await s.wyslij('GET', sciezka, { token })).status, sciezka).toBeGreaterThanOrEqual(400);
    }
  });

  it('W-02/K3: hasło z 11 znaków nie zakłada konta', async () => {
    const email = nowyAdres();
    expect(await zarejestruj(email, { haslo: 'a'.repeat(11) })).toEqual({ status: 422, tresc: { kod: 'haslo_za_krotkie' } });
    expect(await ile(email)).toBe(0);
    expect((await zarejestruj(email, { haslo: 'a'.repeat(12) })).status).toBe(200);
  });

  it('hasło dłuższe niż 72 bajty daje osobny kod i nie zakłada konta', async () => {
    const email = nowyAdres();
    for (const haslo of ['a'.repeat(73), 'ą'.repeat(37)]) {
      expect(await zarejestruj(email, { haslo })).toEqual({ status: 422, tresc: { kod: 'haslo_za_dlugie' } });
    }
    expect(await ile(email)).toBe(0);
    expect((await zarejestruj(email, { haslo: 'ą'.repeat(36) })).status).toBe(200);
  });

  it('API i formularz mają te same limity hasła', async () => {
    for (const haslo of ['a'.repeat(11), 'a'.repeat(12), 'a'.repeat(72), 'a'.repeat(73), 'ą'.repeat(11), 'ą'.repeat(37)]) {
      const o = await post(SCIEZKI_KONTA.noweHaslo, { token: 'nieznany', haslo });
      expect(o.tresc!.kod, haslo).toBe(sprawdzHaslo(haslo) ?? 'link_wygasl');
    }
  });

  it.each([
    [{ imie_nazwisko: ' J ' }, 'niepoprawne_dane'],
    [{ imie_nazwisko: 'J'.repeat(121) }, 'niepoprawne_dane'],
    [{ email: 'bez-malpy' }, 'niepoprawne_dane'],
    [{ email: `${'a'.repeat(250)}@example.com` }, 'niepoprawne_dane'],
    [{ haslo: '' }, 'niepoprawne_dane'],
    [{ klucz: undefined }, 'niepoprawne_dane'],
    [{ regulamin: false }, 'regulamin'],
    [{ regulamin: 'tak' }, 'regulamin'],
  ])('niepoprawne pola %j dają 422 i nic nie wysyłają', async (pola, kod) => {
    expect(await zarejestruj('blad@gmina.example', pola)).toEqual({ status: 422, tresc: { kod } });
    expect(s.pocztaAuth).toEqual([]);
  });

  it('W-02/K4: nowy, niepotwierdzony i istniejący adres dają identyczną odpowiedź', async () => {
    const istniejacy = (await s.konto()).email;
    const email = nowyAdres();
    const surowa = async (adres: string) => {
      const o = await s.wyslij('POST', SCIEZKI_KONTA.rejestracja, { tresc: dane(adres) });
      return { status: o.status, naglowki: [...o.headers], tresc: await o.text() };
    };
    const nowa = await surowa(email);
    expect(nowa.status).toBe(200);
    expect(await surowa(istniejacy)).toEqual(nowa);
    expect(await surowa(email), 'druga prośba w tej samej sekundzie').toEqual(nowa);
    await minelaSekunda(email);
    expect(await surowa(email)).toEqual(nowa);
    expect((await zaloguj(istniejacy)).status, 'hasło istniejącego konta zostaje').toBe(200);

    const kod = (adres: string) => post(SCIEZKI_KONTA.kod, { email: adres });
    expect(await kod(istniejacy)).toEqual(await kod(email));
    expect(await post(SCIEZKI_KONTA.haslo, { email: istniejacy })).toEqual(
      await post(SCIEZKI_KONTA.haslo, { email: 'nieznany@example.com' }),
    );
  });

  it('po wysłaniu kodu nic nie zmienia hasła: kod z wiadomości działa od razu po rejestracji', async () => {
    const email = nowyAdres();
    await zarejestruj(email);
    expect(s.pocztaAuth).toEqual([{ rodzaj: 'kod', email }]);
    const [u] = await s.sql('select confirmation_token as kod, confirmation_sent_at is not null as czas from auth.users where email = $1', [email]);
    expect(u).toEqual({ kod: KOD_REJESTRACJI, czas: true });
    expect((await potwierdz(email)).status).toBe(200);
    expect((await zaloguj(email)).status).toBe(200);
  });

  it('dwa równoczesne zapytania zakładają jedno konto i wysyłają jeden kod', async () => {
    const email = nowyAdres();
    const wyniki = await Promise.all([zarejestruj(email), zarejestruj(email)]);
    expect(wyniki.map((w) => w.status)).toEqual([200, 200]);
    expect(await ile(email)).toBe(1);
    expect(s.pocztaAuth).toHaveLength(1);
    expect((await potwierdz(email)).status).toBe(200);
  });

  it('po „Zmień e-mail” i ponownej rejestracji działa hasło z ostatniego formularza', async () => {
    const email = nowyAdres();
    await zarejestruj(email);
    await minelaSekunda(email);
    await zarejestruj(email, { haslo: NOWE_HASLO, klucz: 'drugi' });
    expect((await potwierdz(email, { klucz: 'drugi' })).status).toBe(200);
    expect((await zaloguj(email, NOWE_HASLO)).status).toBe(200);
    expect((await zaloguj(email)).status).toBe(400);
  });

  it('hasło podane przez kogoś innego nie działa po potwierdzeniu adresu przez właściciela', async () => {
    const email = nowyAdres();
    await zarejestruj(email);
    await minelaSekunda(email);
    await zarejestruj(email, { haslo: 'haslo-obcej-osoby', klucz: 'obcy' });
    const sesja = await potwierdz(email);
    expect(sesja.status).toBe(200);
    expect((await konto(sesja.tresc!.token as string)).status).toBe(200);
    expect((await zaloguj(email, 'haslo-obcej-osoby')).status).toBe(400);
  });

  it.each(['app_metadata', 'email'] as const)(
    'potwierdzenie adresu tuż przed zmianą pola %s: konto zachowuje hasło właściciela',
    async (pole) => {
      const k = await s.konto({ potwierdzone: false });
      const zmien = s.authAdmin.zmien;
      vi.spyOn(s.authAdmin, 'zmien').mockImplementation(async (id, zmiana) => {
        if (Object.keys(zmiana).join() === pole) {
          await s.sql('update auth.users set email_confirmed_at = now() where id = $1', [id]);
        }
        return zmien(id, zmiana);
      });
      expect(await zarejestruj(k.email, { haslo: 'haslo-obcej-osoby' })).toEqual({ status: 200, tresc: { stan: 'kod_wyslany' } });
      expect((await zaloguj(k.email, 'haslo-obcej-osoby')).status).toBe(400);
      expect((await zaloguj(k.email)).status).toBe(200);
      expect(s.pocztaAuth).toEqual([]);
    },
  );

  it('przy zmianie hasła stary kod jest już nieważny, a potwierdzenie zaczęte wcześniej nie zostawia obcego hasła', async () => {
    const k = await s.konto({ potwierdzone: false });
    const zmien = s.authAdmin.zmien;
    let kod: unknown;
    vi.spyOn(s.authAdmin, 'zmien').mockImplementation(async (id, zmiana) => {
      if (zmiana.password === 'haslo-obcej-osoby') {
        [{ kod }] = (await s.sql('select confirmation_token as kod from auth.users where id = $1', [id])) as [{ kod: unknown }];
        await s.sql('update auth.users set email_confirmed_at = now() where id = $1', [id]);
      }
      return zmien(id, zmiana);
    });
    expect((await zarejestruj(k.email, { haslo: 'haslo-obcej-osoby' })).status).toBe(200);
    expect(kod).toBeNull();
    expect((await zaloguj(k.email, 'haslo-obcej-osoby')).status).toBe(400);
  });

  it('znaki specjalne wyszukiwania w adresie nie trafiają w cudze konto', async () => {
    await zarejestruj('ala_x@gmina.example');
    await zarejestruj('alabx@gmina.example', { haslo: NOWE_HASLO });
    await minelaSekunda('ala_x@gmina.example');
    await zarejestruj('ala_x@gmina.example', { haslo: 'trzecie-przykladowe-haslo' });
    expect((await potwierdz('alabx@gmina.example')).status).toBe(200);
    expect((await zaloguj('alabx@gmina.example', NOWE_HASLO)).status).toBe(200);
    expect((await potwierdz('ala_x@gmina.example')).status).toBe(200);
    expect((await zaloguj('ala_x@gmina.example', 'trzecie-przykladowe-haslo')).status).toBe(200);
  });

  it('błąd Auth przy równoczesnym zakładaniu tego samego konta nie psuje rejestracji', async () => {
    const email = nowyAdres();
    await zarejestruj(email);
    vi.spyOn(s.authAdmin, 'utworz').mockRejectedValue(new BladApi(503, 'auth_niedostepne'));
    expect((await zarejestruj(email)).status).toBe(200);
    expect(s.pocztaAuth).toHaveLength(1);
    expect((await potwierdz(email)).status).toBe(200);
    expect((await zaloguj(email)).status).toBe(200);
  });

  it('zły i wygasły kod dają 400, a po pięciu błędnych 429', async () => {
    const email = nowyAdres();
    await zarejestruj(email);
    expect(await potwierdz(email, { kod: '000000' })).toEqual({ status: 400, tresc: { kod: 'bledny_kod' } });
    await s.sql("update auth.users set confirmation_sent_at = now() - interval '16 minutes' where email = $1", [email]);
    expect(await potwierdz(email)).toEqual({ status: 400, tresc: { kod: 'bledny_kod' } });
    for (let i = 0; i < 3; i += 1) await potwierdz(email, { kod: '000000' });
    expect(await potwierdz(email)).toEqual({ status: 429, tresc: { kod: 'za_duzo_prob' } });
  });

  it('po logowaniu na niepotwierdzone konto nowy kod działa w innej przeglądarce i zostawia hasło', async () => {
    const email = nowyAdres();
    await zarejestruj(email);
    await minelaSekunda(email);
    expect((await zaloguj(email)).tresc).toEqual({ kod: 'adres_niepotwierdzony' });
    expect(await post(SCIEZKI_KONTA.kod, { email, haslo: 'zle-haslo-przyklad', klucz: 'inna' })).toEqual({
      status: 400,
      tresc: { kod: 'zle_dane' },
    });
    expect((await post(SCIEZKI_KONTA.kod, { email, haslo: HASLO, klucz: 'inna' })).status).toBe(200);
    expect(s.pocztaAuth).toHaveLength(2);
    expect((await potwierdz(email, { klucz: 'inna' })).status).toBe(200);
    expect((await zaloguj(email)).status).toBe(200);
  });

  it('zaproszenie podaje dane do formularza, a nieznane albo wygasłe daje 404', async () => {
    const email = nowyAdres();
    await doListy(email);
    const token = randomUUID();
    await s.sql(
      'insert into redacta.zaproszenia (osoba_id, token_skrot) select id, $2 from redacta.osoby where email = $1',
      [email, createHash('sha256').update(token).digest('hex')],
    );
    expect(await post(SCIEZKI_KONTA.zaproszenie, { token })).toEqual({
      status: 200,
      tresc: { email, imie_nazwisko: 'Jan Testowy', organizacja: 'Gmina Przykładowa' },
    });
    await s.sql("update redacta.zaproszenia set wazne_do = now() - interval '1 second'");
    expect((await post(SCIEZKI_KONTA.zaproszenie, { token })).status).toBe(404);
    expect((await post(SCIEZKI_KONTA.zaproszenie, { token: 'nieznany' })).status).toBe(404);
  });
});

describe('wiadomość „Masz już konto” (E-001)', () => {
  const surowa = async (adres: string) => {
    const o = await s.wyslij('POST', SCIEZKI_KONTA.rejestracja, { tresc: dane(adres) });
    return { status: o.status, naglowki: [...o.headers], tresc: await o.text() };
  };

  it('idzie na adres z potwierdzonym kontem, z odnośnikami do logowania i „Nie pamiętam hasła”', async () => {
    const { email } = await s.konto();
    await zarejestruj(email.toUpperCase());
    await s.poOdpowiedzi();
    expect(s.skrzynka).toHaveLength(1);
    expect(s.skrzynka[0]).toMatchObject({ do: email, temat: 'Masz już konto' });
    expect(s.skrzynka[0]!.tekst).toContain('Zaloguj się: https://redacta.test/logowanie');
    expect(s.skrzynka[0]!.tekst).toContain('Nie pamiętam hasła: https://redacta.test/haslo');
    expect(s.pocztaAuth, 'bez kodu').toEqual([]);
  });

  it('nie idzie na nowy ani niepotwierdzony adres', async () => {
    const email = nowyAdres();
    await zarejestruj(email);
    await minelaSekunda(email);
    await zarejestruj(email);
    await zarejestruj((await s.konto({ potwierdzone: false })).email);
    await s.poOdpowiedzi();
    expect(s.skrzynka).toEqual([]);
  });

  it('odpowiedź jest identyczna także wtedy, gdy wysyłka się nie uda', async () => {
    const nowa = await surowa(nowyAdres());
    s.awaria.poczta = true;
    const { email } = await s.konto();
    expect(await surowa(email)).toEqual(nowa);
    await s.poOdpowiedzi();
    expect(s.skrzynka).toEqual([]);
    expect(log.join('\n')).toContain('"powod":"masz_juz_konto"');
    expect(log.join('\n')).not.toContain(email);
  });

  it('przerwaną wysyłkę widać w logu: jest początek bez końca, a adresu w logu nie ma', async () => {
    const { email } = await s.konto();
    const drugi = (await s.konto()).email;
    const wysylki = () =>
      log.map((w) => JSON.parse(w) as { zdarzenie: string }).filter((w) => w.zdarzenie.startsWith('poczta.'));
    const wpis = (zdarzenie: string) => ({ zdarzenie, id: expect.any(String), powod: 'masz_juz_konto' });

    await zarejestruj(email);
    await s.poOdpowiedzi();
    expect(wysylki()).toEqual([wpis('poczta.start'), wpis('poczta.wyslana')]);

    log.length = 0;
    // Poczta, która nie odpowiada: przy policy = "oneshot" proces kończy się w trakcie takiej wysyłki.
    const api = utworzApi({ ...s.zaleznosci, wTle: () => {}, poczta: { wyslij: () => new Promise<void>(() => {}) } });
    const o = await api.request(SCIEZKI_KONTA.rejestracja, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(dane(drugi)),
    });
    expect(o.status).toBe(200);
    await vi.waitFor(() => expect(wysylki()).toEqual([wpis('poczta.start')]));
    for (const t of [drugi, drugi.split('@')[0]!, await skrotAdresu(drugi)]) expect(log.join('\n')).not.toContain(t);
  });

  it('na jeden adres wychodzi jedna na 15 minut, a inne adresy i logowanie nie są wstrzymane', async () => {
    const { email } = await s.konto();
    const drugi = (await s.konto()).email;
    const [pierwsza] = await Promise.all([surowa(email), surowa(email), surowa(email)]);
    await s.poOdpowiedzi();
    expect(await surowa(email)).toEqual(pierwsza);
    await surowa(drugi);
    await s.poOdpowiedzi();
    expect(s.skrzynka.map((w) => w.do)).toEqual([email, drugi]);
    expect((await zaloguj(email)).status).toBe(200);

    await s.sql(`update redacta.proby_logowania set ostatnia = ostatnia - interval '16 minutes',
      wstrzymane_do = wstrzymane_do - interval '16 minutes'`);
    await surowa(email);
    await s.poOdpowiedzi();
    expect(s.skrzynka).toHaveLength(3);
  });

  it('odpowiedź nie czeka na wysyłkę, a jej najkrótszy czas jest taki sam dla nowego i istniejącego adresu', async () => {
    let wyslano = false;
    let zwolnij = () => {};
    const tlo: Promise<void>[] = [];
    const api = utworzApi({
      ...s.zaleznosci,
      czasRejestracji: 400,
      wTle: (praca) => void tlo.push(praca),
      poczta: { wyslij: () => new Promise<void>((ok) => (zwolnij = ok)).then(() => void (wyslano = true)) },
    });
    for (const adres of [nowyAdres(), (await s.konto()).email]) {
      const start = performance.now();
      const o = await api.request(SCIEZKI_KONTA.rejestracja, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(dane(adres)),
      });
      expect(o.status).toBe(200);
      expect(performance.now() - start).toBeGreaterThanOrEqual(395);
    }
    expect(tlo).toHaveLength(1);
    expect(wyslano).toBe(false);
    await vi.waitFor(() => {
      zwolnij();
      expect(wyslano).toBe(true);
    });
  });
});

describe('hasło', () => {
  it('W-02/K5: zmiana hasła linkiem kończy sesje na obu komputerach', async () => {
    const k = await s.zalogowany();
    const drugi = (await zaloguj(k.email)).tresc!.token as string;
    const token = await wyslanyLink(k.email);
    expect((await post(SCIEZKI_KONTA.noweHaslo, { token, haslo: NOWE_HASLO })).status).toBe(204);
    for (const t of [k.token, drugi]) expect((await konto(t)).status).toBe(401);
    expect((await post(SCIEZKI_SESJI.odnow, { token_odnowienia: k.tokenOdnowienia })).status).toBe(401);
    expect(await s.sql('select id from auth.sessions where user_id = $1', [k.id])).toEqual([]);
    expect((await zaloguj(k.email)).status).toBe(400);
    expect((await zaloguj(k.email, NOWE_HASLO)).status).toBe(200);
  });

  it('link działa raz, a za krótkie hasło go nie zużywa', async () => {
    const { email } = await s.konto();
    const token = await wyslanyLink(email);
    expect((await post(SCIEZKI_KONTA.noweHaslo, { token, haslo: 'krotkie' })).tresc).toEqual({ kod: 'haslo_za_krotkie' });
    expect((await post(SCIEZKI_KONTA.noweHaslo, { token, haslo: HASLO })).status, 'to samo hasło').toBe(204);
    expect(await post(SCIEZKI_KONTA.noweHaslo, { token, haslo: NOWE_HASLO })).toEqual({
      status: 400,
      tresc: { kod: 'link_wygasl' },
    });
  });
});

describe('usunięcie konta', () => {
  it('W-02/K6: nie da się zalogować, a w statystykach nie ma nazwiska ani adresu', async () => {
    const email = nowyAdres();
    await doListy(email);
    await zarejestruj(email);
    const token = (await potwierdz(email)).tresc!.token as string;
    const [osoba] = await s.sql<{ id: string }>('select id from redacta.osoby where email = $1', [email]);

    expect((await s.wyslij('DELETE', SCIEZKI_KONTA.konto, { token })).status).toBe(204);
    expect((await konto(token)).status).toBe(401);
    expect((await zaloguj(email)).status).toBe(400);
    expect(
      await s.sql('select stan, imie_nazwisko, email, user_id, jednostka_id from redacta.osoby where id = $1', [osoba!.id]),
    ).toEqual([{ stan: 'usunieta', imie_nazwisko: null, email: null, user_id: null, jednostka_id: JEDNOSTKA_A }]);
    const dziennik = JSON.stringify(await s.sql('select * from redacta.dziennik where obiekt_id = $1', [osoba!.id]));
    expect(dziennik).not.toContain(email);
    expect(dziennik).not.toContain('Testowy');
  });

  it('bez sesji i dla ostatniego administratora ISKT nic nie usuwa', async () => {
    expect((await s.wyslij('DELETE', SCIEZKI_KONTA.konto)).status).toBe(401);
    const k = await s.zalogowany();
    await s.sql("insert into redacta.role_iskt (user_id, rola) values ($1, 'administrator')", [k.id]);
    const o = await odpowiedz(await s.wyslij('DELETE', SCIEZKI_KONTA.konto, k));
    expect(o).toEqual({ status: 409, tresc: { kod: 'ostatni_administrator' } });
    expect((await zaloguj(k.email)).status).toBe(200);
  });
});

it('dostęp cofnięty i wstrzymany wraca jako stan konta', async () => {
  const k = await s.zalogowany();
  await s.sql("update redacta.osoby set stan = 'cofnieta' where user_id = $1", [k.id]);
  expect((await konto(k.token)).tresc).toMatchObject({ email: k.email, dostep: { stan: 'cofniety' } });
});

it('awaria Supabase Auth daje 503 i log konto.blad z identyfikatorem żądania', async () => {
  for (const rodzaj of ['wlaczona', 'limit'] as const) {
    s.awaria[rodzaj] = true;
    log.length = 0;
    expect((await zarejestruj('awaria@gmina.example')).status).toBe(503);
    expect((await post(SCIEZKI_KONTA.haslo, { email: 'awaria@gmina.example' })).status).toBe(503);
    expect(log.map((w) => JSON.parse(w) as unknown)).toEqual([
      { zdarzenie: 'konto.blad', id: expect.any(String) },
      { zdarzenie: 'konto.blad', id: expect.any(String) },
    ]);
    s.awaria[rodzaj] = false;
  }
});

it('logi mają zdarzenia konta, a nie mają adresu, nazwiska, hasła, kodu ani tokenów', async () => {
  const email = nowyAdres();
  await zarejestruj(email);
  await potwierdz(email, { kod: '135790' });
  const token = (await potwierdz(email)).tresc!.token as string;
  const link = await wyslanyLink(email);
  await post(SCIEZKI_KONTA.noweHaslo, { token: link, haslo: NOWE_HASLO });
  const nowy = (await zaloguj(email, NOWE_HASLO)).tresc!.token as string;
  await s.wyslij('DELETE', SCIEZKI_KONTA.konto, { token: nowy });
  await zarejestruj(email);
  for (let i = 0; i < 6; i += 1) await potwierdz(email, { kod: '135790' });

  const zdarzenia = new Set(log.map((w) => (JSON.parse(w) as { zdarzenie: string }).zdarzenie));
  expect(zdarzenia).toEqual(
    new Set([
      'konto.rejestracja', 'konto.kod_bledny', 'konto.potwierdzenie', 'konto.haslo', 'konto.usuniecie',
      'konto.limit_prob', 'sesja.start',
    ]),
  );
  const calosc = log.join('\n');
  const tajne = [
    email, email.split('@')[0]!, await skrotAdresu(email), 'Testowy', HASLO, NOWE_HASLO, KOD_REJESTRACJI, '135790',
    token, nowy, link, `klucz-${email}`,
  ];
  for (const t of tajne) expect(calosc).not.toContain(t);
});
