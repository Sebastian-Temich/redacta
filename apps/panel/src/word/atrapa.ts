import { BladWorda, type DokumentWorda, type Srodowisko } from './interfejs.ts';
import { akapityPakietu } from './pakiet.ts';

type Czynnosc = Exclude<keyof DokumentWorda, 'srodowisko' | 'obsluguje'>;

/** Word do testów: dokument z pliku .docx w pamięci. `bledy` każe wybranej czynności zakończyć się błędem. */
export class AtrapaWorda implements DokumentWorda {
  akapity: string[];
  komentarze: string[] = [];
  zapis: string | undefined;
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

  podkresl(tekst: string) {
    return this.wykonaj('podkresl', () => {
      this.znajdz(tekst);
      this.podkreslenia.push(tekst);
    });
  }

  wstawZapis(tresc: string, poTekscie: string) {
    return this.wykonaj('wstawZapis', () => {
      const i = this.znajdz(poTekscie);
      if (this.zapis !== undefined) throw new BladWorda('zapis_juz_wstawiony', 'Zapis już jest.');
      this.akapity[i] = this.akapity[i]!.replace(poTekscie, () => poTekscie + tresc);
      this.zapis = tresc;
    });
  }

  cofnijZapis(tresc: string) {
    return this.wykonaj('cofnijZapis', () => {
      if (this.zapis !== tresc) throw new BladWorda('brak_zapisu', 'Najpierw wstaw zapis.');
      this.akapity = this.akapity.map((a) => a.replace(tresc, ''));
      this.zapis = undefined;
    });
  }

  dodajKomentarz(tresc: string, doTekstu: string) {
    return this.wykonaj('dodajKomentarz', () => {
      this.znajdz(doTekstu);
      this.komentarze.push(tresc);
    });
  }

  usunKomentarz(tresc: string) {
    return this.wykonaj('usunKomentarz', () => {
      if (!this.komentarze.includes(tresc)) throw new BladWorda('brak_komentarza', 'Najpierw dodaj komentarz.');
      this.komentarze = this.komentarze.filter((k) => k !== tresc);
    });
  }

  otworzKopie(pakiet: Uint8Array) {
    return this.wykonaj('otworzKopie', () => {
      this.otwarteKopie.push(pakiet);
    });
  }

  zamien(pary: [string, string][]) {
    return this.wykonaj('zamien', () => {
      let liczba = 0;
      for (const [z, na] of pary) {
        this.akapity = this.akapity.map((a) => {
          const czesci = a.split(z);
          liczba += czesci.length - 1;
          return czesci.join(na);
        });
      }
      return liczba;
    });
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
