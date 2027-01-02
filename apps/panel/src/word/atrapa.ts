import { BladWorda, wystapienia, type CelPrzejscia, type DokumentWorda, type Srodowisko } from './interfejs.ts';
import { akapityPakietu } from './pakiet.ts';

type Czynnosc = Exclude<keyof DokumentWorda, 'srodowisko' | 'obsluguje'>;

/** Word do testów: dokument z pliku .docx w pamięci. `bledy` każe wybranej czynności zakończyć się błędem. */
export class AtrapaWorda implements DokumentWorda {
  akapity: string[];
  nazwa = 'umowa-przykładowa.docx';
  komentarze: string[] = [];
  /** Wstawione zapisy według zakładki. */
  zapisy = new Map<string, string>();
  kursor = { akapit: 0, znak: 0 };
  /** Dokument tylko do odczytu. */
  chroniony = false;
  zaznaczenie: string | undefined;
  podkreslenia: string[] = [];
  otwarteKopie: Uint8Array[] = [];
  bledy: Partial<Record<Czynnosc, unknown>> = {};
  wywolania: Czynnosc[] = [];
  readonly opis: Srodowisko;
  private readonly pakiet: Uint8Array;

  constructor(pakiet: Uint8Array, opis: Partial<Srodowisko> = {}) {
    this.pakiet = pakiet;
    this.akapity = akapityPakietu(pakiet);
    this.opis = { wWordzie: true, platforma: 'Mac', wersja: '16.93.1', wordApi: '1.9', partycja: '', ...opis };
  }

  srodowisko() {
    return Promise.resolve(this.opis);
  }

  obsluguje(wordApi: string) {
    const numer = (w: string) => Number(w.split('.')[1] ?? 0);
    return numer(wordApi) <= numer(this.opis.wordApi);
  }

  czytajAkapity() {
    return this.wykonaj('czytajAkapity', () => [...this.akapity]);
  }

  pobierzPakiet() {
    return this.wykonaj('pobierzPakiet', () => this.pakiet);
  }

  czytajZaznaczenie() {
    return this.wykonaj('czytajZaznaczenie', () => this.zaznaczenie ?? '');
  }

  przejdzDo(tekst: string) {
    return this.wykonaj('przejdzDo', () => {
      this.znajdz(tekst);
      this.zaznaczenie = tekst;
    });
  }

  przejdzDoMiejsca({ tekst, numer, ile, zaznacz }: CelPrzejscia) {
    return this.wykonaj('przejdzDoMiejsca', () => {
      const miejsca = this.akapity.flatMap((a, akapit) => wystapienia(a, tekst).map((znak) => ({ akapit, znak })));
      const miejsce = miejsca[numer];
      const wTekscie = wystapienia(tekst, zaznacz.tekst)[zaznacz.numer];
      if (!miejsce || miejsca.length < ile || wTekscie === undefined) throw new BladWorda('nie_znaleziono_tekstu', 'Nie ma tekstu.');
      this.zaznaczenie = zaznacz.tekst;
      this.kursor = { akapit: miejsce.akapit, znak: miejsce.znak + wTekscie };
    });
  }

  podkresl(tekst: string) {
    return this.wykonaj('podkresl', () => {
      this.znajdz(tekst);
      this.podkreslenia.push(tekst);
    });
  }

  tylkoDoOdczytu() {
    return this.wykonaj('tylkoDoOdczytu', () => this.chroniony);
  }

  wstawZapis(tresc: string, poTekscie?: string, zakladka = '') {
    return this.wykonaj('wstawZapis', () => {
      const { akapit, znak } = this.miejsce(poTekscie);
      if (this.zapisy.has(zakladka)) throw new BladWorda('zapis_juz_wstawiony', 'Zapis już jest.');
      const a = this.akapity[akapit]!;
      this.akapity[akapit] = a.slice(0, znak) + tresc + a.slice(znak);
      this.zapisy.set(zakladka, tresc);
    });
  }

  cofnijZapis(tresc: string, zakladka = '') {
    return this.wykonaj('cofnijZapis', () => {
      if (this.zapisy.get(zakladka) !== tresc) throw new BladWorda('brak_zapisu', 'Najpierw wstaw zapis.');
      const i = this.akapity.findIndex((a) => a.includes(tresc));
      if (i < 0) throw new BladWorda('zmiana_nieodnaleziona', 'Tekst jest inny.');
      this.akapity[i] = this.akapity[i]!.replace(tresc, '');
      this.zapisy.delete(zakladka);
    });
  }

  dodajKomentarz(tresc: string, doTekstu?: string) {
    return this.wykonaj('dodajKomentarz', () => {
      this.miejsce(doTekstu);
      this.komentarze.push(tresc);
      return `komentarz:${tresc}`;
    });
  }

  usunKomentarz(tresc: string) {
    return this.wykonaj('usunKomentarz', () => {
      if (!this.komentarze.includes(tresc)) throw new BladWorda('brak_komentarza', 'Najpierw dodaj komentarz.');
      this.komentarze = this.komentarze.filter((k) => k !== tresc);
    });
  }

  nazwaDokumentu() {
    return this.wykonaj('nazwaDokumentu', () => this.nazwa);
  }

  otworzKopie(pakiet: Uint8Array) {
    return this.wykonaj('otworzKopie', () => {
      this.otwarteKopie.push(pakiet);
    });
  }

  zamien(pary: [string, string][]) {
    return this.wykonaj('zamien', () => {
      const znalezione = pary.map(([z, na]) => {
        let liczba = 0;
        this.akapity = this.akapity.map((a) => {
          const czesci = a.split(z);
          liczba += czesci.length - 1;
          return czesci.join(na);
        });
        return liczba;
      });
      return { znalezione, tryb: 'Off' };
    });
  }

  private miejsce(poTekscie: string | undefined) {
    if (poTekscie === undefined) return this.kursor;
    const akapit = this.znajdz(poTekscie);
    return { akapit, znak: this.akapity[akapit]!.indexOf(poTekscie) + poTekscie.length };
  }

  private znajdz(tekst: string): number {
    const i = this.akapity.findIndex((a) => a.includes(tekst));
    if (i < 0) throw new BladWorda('nie_znaleziono_tekstu', 'Nie ma tekstu.');
    return i;
  }

  private async wykonaj<T>(czynnosc: Czynnosc, praca: () => T): Promise<T> {
    this.wywolania.push(czynnosc);
    if (this.bledy[czynnosc] !== undefined) throw this.bledy[czynnosc];
    return praca();
  }
}
