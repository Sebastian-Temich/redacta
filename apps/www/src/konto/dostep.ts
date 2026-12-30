import type { DaneKonta } from '@redacta/kontrakt';
import { wyslijZSesja } from './api.ts';
import { KOMUNIKATY_DOSTEPU, TEKSTY_KONTA } from './komunikaty.ts';
import type { BladFormularza } from './walidacja.ts';

const { opis, dostep: DOSTEP } = TEKSTY_KONTA;

type Konto = Pick<DaneKonta, 'dostep' | 'prosba' | 'wybor_dostepu'>;

export interface WidokKonta {
  /** `czeka` to ekran „Konto czeka na dostęp”, także po cofnięciu dostępu (W-13). */
  widok: 'konto' | 'czeka' | 'demo';
  dostep: string;
  organizacja: string | null;
  sprawdzenia?: string;
  uwaga?: string;
}

/** Konto otwarte celowo z ekranu wyboru albo po odmowie: bez powrotu do wyboru. */
const BEZ_WYBORU = '#konto';
const DEMO_WYKORZYSTANE = '#demo-wykorzystane';
export const KONTO_BEZ_WYBORU = `/konto${BEZ_WYBORU}`;

/** Zdanie pod nagłówkiem strony. Wygasły i wstrzymany dostęp opisują same dane konta. */
export function opisKonta({ dostep, prosba }: Konto, hash = ''): string {
  const czeka = prosba?.stan === 'czeka';
  if (dostep.stan === 'czeka' && hash === DEMO_WYKORZYSTANE) return opis.demoWykorzystane;
  switch (dostep.stan) {
    case 'aktywna':
    case 'zalegla_platnosc':
      return opis.dostep;
    case 'probna':
      if (dostep.plan !== 'demo') return opis.dostep;
      return czeka ? `${opis.demo} ${opis.prosba}` : opis.demo;
    case 'czeka':
      if (czeka) return opis.prosba;
      return prosba?.stan === 'odrzucona' ? opis.odrzucona : opis.brak;
    case 'cofniety':
      return opis.brak;
    case 'wygasla':
    case 'zablokowana':
      return '';
  }
}

export function widokKonta({ dostep }: Pick<DaneKonta, 'dostep'>): WidokKonta {
  const organizacja = 'organizacja' in dostep ? dostep.organizacja : null;
  switch (dostep.stan) {
    case 'aktywna':
    case 'zalegla_platnosc':
      return { widok: 'konto', dostep: DOSTEP.aktywny, organizacja };
    case 'probna':
      if (dostep.plan === 'demo' && dostep.demo) {
        const sprawdzenia = TEKSTY_KONTA.wykorzystano(dostep.demo.wykorzystane, dostep.demo.limit);
        return { widok: 'demo', dostep: DOSTEP.demo, organizacja: null, sprawdzenia };
      }
      return { widok: 'konto', dostep: DOSTEP.pokazowy, organizacja };
    case 'wygasla':
      return { widok: 'konto', dostep: DOSTEP.wygasla, organizacja };
    case 'zablokowana':
      return { widok: 'konto', dostep: DOSTEP.wstrzymany, organizacja, uwaga: TEKSTY_KONTA.wstrzymany };
    case 'czeka':
    case 'cofniety':
      return { widok: 'czeka', dostep: DOSTEP.brak, organizacja: null };
  }
}

/** Po odrzuceniu prośby na nic się już nie czeka (W-23/K4). */
export const tytulKonta = (konto: Konto): string =>
  widokKonta(konto).widok === 'czeka' && konto.prosba?.stan !== 'odrzucona' ? TEKSTY_KONTA.tytulCzeka : TEKSTY_KONTA.tytul;

/** Konto bez dostępu i bez wyboru widzi najpierw /dostep (W-22/K1, R9). Bez pól ze starszego API zostaje konto. */
export const najpierwWybor = ({ wybor_dostepu, prosba }: Konto, hash: string): boolean =>
  wybor_dostepu === true && prosba === null && ![BEZ_WYBORU, DEMO_WYKORZYSTANE].includes(hash);

/**
 * Drogi do dostępu na ekranie bez dostępu. Osoba z listy organizacji, np. po cofnięciu dostępu, nie wyśle prośby
 * z serwisu, więc pisze do ISKT. `prosba` to wtedy adres nowej wiadomości, a bez niej zostaje formularz.
 */
export function drogiDoDostepu(konto: Konto & Pick<DaneKonta, 'email'>, hash: string, adresIskt: string) {
  if (konto.wybor_dostepu === false) {
    const { dostep, tresc } = TEKSTY_KONTA.wiadomosc;
    return { prosba: wiadomoscDoIskt(adresIskt, dostep, tresc(konto.email)), demo: false };
  }
  return { prosba: undefined, demo: hash !== DEMO_WYKORZYSTANE };
}

const POLA: Record<string, { komunikat: string; pola: string[] }> = {
  // Formularze dostępu nie mają tego pola, więc komunikat nie wskazuje żadnego.
  imie_nazwisko: { komunikat: KOMUNIKATY_DOSTEPU.imieNazwisko, pola: [] },
  zgody: { komunikat: KOMUNIKATY_DOSTEPU.zgody, pola: ['praca_zawodowa'] },
  organizacja: { komunikat: KOMUNIKATY_DOSTEPU.organizacja, pola: ['organizacja'] },
  rodzaj: { komunikat: KOMUNIKATY_DOSTEPU.rodzaj, pola: ['rodzaj'] },
  nip: { komunikat: KOMUNIKATY_DOSTEPU.nip, pola: ['nip'] },
};

/** Włącza demo albo wysyła prośbę. Zwraca adres następnej strony albo błąd dla formularza. */
export async function wyslijWybor(sciezka: string, tresc: object): Promise<string | BladFormularza> {
  const wynik = await wyslijZSesja('POST', sciezka, tresc);
  if (wynik.ok) return '/konto';
  if (wynik.status === 401) return '/logowanie';
  // Osoba ma już dostęp organizacji albo wykorzystane demo: konto pokazuje aktualny stan.
  if (wynik.status === 409) return wynik.kod === 'demo_wykorzystane' ? `/konto${DEMO_WYKORZYSTANE}` : KONTO_BEZ_WYBORU;
  return POLA[wynik.kod] ?? { komunikat: KOMUNIKATY_DOSTEPU.awaria, pola: [] };
}

/** Wiadomość do ISKT, gdy prośby nie da się wysłać z serwisu, np. po cofnięciu dostępu. */
export const wiadomoscDoIskt = (adres: string, temat: string, tresc = '') =>
  `mailto:${adres}?subject=${encodeURIComponent(temat)}${tresc ? `&body=${encodeURIComponent(tresc)}` : ''}`;
