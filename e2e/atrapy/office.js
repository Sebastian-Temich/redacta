/**
 * Atrapa Office.js: tyle API Worda, ile używa apps/panel/src/word/office.ts. Podstawia ją e2e zamiast skryptu
 * z serwera Microsoftu, a test jednostkowy office.test.ts wczytuje ten sam plik.
 *
 * Jak prawdziwy Office.js: polecenia działają dopiero po sync(), a właściwości trzeba przedtem wczytać
 * przez load(). Dokument i ustawienia są w globalThis.atrapaWorda.
 */
(() => {
  const stan = {
    akapity: [],
    pakiet: '',
    /** Adres albo ścieżka otwartego pliku. */
    adres: '',
    platforma: 'OfficeOnline',
    wersja: '16.0.przyklad',
    wordApi: 9,
    tryb: 'Off',
    tryby: [],
    zmiany: [],
    komentarze: [],
    podkreslenia: [],
    zaznaczenie: undefined,
    /** Gdzie użytkownik postawił kursor. */
    kursor: { akapit: 0, start: 0, dlugosc: 0 },
    /** Dokument otwarty tylko do odczytu. */
    tylkoOdczyt: false,
    /** Ochrona hasłem, np. AllowOnlyReading. Zna ją tylko Word na komputerze (`pulpit`: numer WordApiDesktop). */
    ochrona: 'NoProtection',
    pulpit: 0,
    zakladki: {},
    kopie: [],
    zamkniete: 0,
    /** Nazwy wykonanych poleceń, które zmieniają dokument albo otwierają nowy (W-07/K6). */
    zapisy: [],
    /** Nazwa polecenia, po którym sync() ma zakończyć się błędem. */
    psuj: undefined,
    /** Word wstawia tekst, ale mimo włączonego trybu nie oznacza go jako śledzonej zmiany. */
    niesledz: false,
    /** Ile pierwszych odczytów listy zmian jest pustych, choć zmiana już jest w dokumencie (#86). */
    spoznioneZmiany: 0,
    /** Ile zamian tego tekstu Word pominie bez błędu, np. { '[OSOBA_1]': 1 } (#86). */
    pominZamiany: {},
    /** Ile odczytów akapitów po zamianie oddaje jeszcze tekst sprzed niej (#86). */
    spoznionyTekst: 0,
    tekstSprzedZamiany: undefined,
    /** Word online podaje na liście odpowiedzi także sam komentarz (próba 8, #44). */
    komentarzWOdpowiedziach: true,
    ...globalThis.atrapaWorda,
  };
  globalThis.atrapaWorda = stan;

  const blad = (code) => Object.assign(new Error(`Atrapa: ${code}`), { name: 'RichApi.Error', code });

  class Kontekst {
    kolejka = [];
    document = new Dokument(this);
    application = {
      createDocument: (base64) => ({ open: () => this.zlec('open', () => stan.kopie.push(base64)) }),
    };
    zlec(nazwa, praca) {
      this.kolejka.push([nazwa, praca]);
    }
    async sync() {
      const kolejka = this.kolejka;
      this.kolejka = [];
      for (const [nazwa, praca] of kolejka) {
        if (stan.psuj === nazwa) throw blad('GeneralException');
        // Każde polecenie poza odczytem i zaznaczeniem, więc nowe polecenie zapisu nie umknie testom.
        if (!['load', 'select', 'getReviewedText'].includes(nazwa)) stan.zapisy.push(nazwa);
        praca();
      }
    }
  }

  /** Miejsca znalezione przez search(). Jak w Wordzie przesuwają się, gdy zmienia się tekst przed nimi. */
  const znalezione = [];
  /** Zmiana długości tekstu przesuwa wszystkie miejsca za nią w tym samym akapicie. */
  function przesun(akapit, od, ile, poza) {
    for (const m of new Set([...znalezione, ...stan.zmiany, ...Object.values(stan.zakladki), stan.kursor])) {
      if (m !== poza && m.akapit === akapit && m.start >= od) m.start += ile;
    }
  }

  /** Obiekt z właściwościami dostępnymi dopiero po load() i sync(). */
  class Obiekt {
    #wczytane = {};
    constructor(kontekst, wlasciwosci) {
      this.context = kontekst;
      for (const [nazwa, odczyt] of Object.entries(wlasciwosci)) {
        Object.defineProperty(this, nazwa, {
          configurable: true,
          get: () => {
            if (!(nazwa in this.#wczytane)) throw blad('PropertyNotLoaded');
            return this.#wczytane[nazwa];
          },
          set: (w) => {
            kontekst.zlec(nazwa, () => this.ustaw(nazwa, w));
          },
        });
        this[`_${nazwa}`] = odczyt;
      }
    }
    ustaw() {
      throw blad('ReadOnly');
    }
    load(nazwy) {
      this.context.zlec('load', () => {
        for (const n of nazwy.split(',')) {
          const [pierwsza, druga] = n.split('/');
          this.#wczytane[pierwsza] ??= this[`_${pierwsza}`]();
          if (druga) for (const e of this.#wczytane.items) e.wczytajTeraz(druga);
        }
      });
    }
    wczytajTeraz(nazwa) {
      this.#wczytane[nazwa] = this[`_${nazwa}`]();
    }
  }

  const kolekcja = (kontekst, elementy) => new Obiekt(kontekst, { items: elementy });

  /** Jak w Wordzie: każde wystąpienie, a następne szukane jest dopiero za poprzednim. */
  function wystapienia(akapit, od, koniec, szukany) {
    const tekst = stan.akapity[akapit].slice(0, koniec);
    const wynik = [];
    for (let start = tekst.indexOf(szukany, od); start >= 0; start = tekst.indexOf(szukany, start + szukany.length)) {
      const miejsce = { akapit, start, dlugosc: szukany.length };
      znalezione.push(miejsce);
      wynik.push(miejsce);
    }
    return wynik;
  }

  /** Fragment akapitu; położenie jest znane dopiero po wykonaniu kolejki. */
  class Zakres extends Obiekt {
    constructor(kontekst, miejsce) {
      super(kontekst, { isNullObject: () => !miejsce(), text: () => this.tekst() });
      this.miejsce = miejsce;
    }
    tekst() {
      const { akapit, start, dlugosc } = this.miejsce();
      return stan.akapity[akapit].slice(start, start + dlugosc);
    }
    search(szukany) {
      return kolekcja(this.context, () => {
        const { akapit, start, dlugosc } = this.miejsce();
        return wystapienia(akapit, start, start + dlugosc, szukany).map((m) => new Zakres(this.context, () => m));
      });
    }
    select() {
      this.context.zlec('select', () => {
        stan.zaznaczenie = this.tekst();
        stan.kursor = { ...this.miejsce() };
      });
    }
    get paragraphs() {
      return {
        getFirst: () =>
          new Akapit(this.context, () => {
            const { akapit } = this.miejsce();
            return { akapit, start: 0, dlugosc: stan.akapity[akapit].length };
          }),
      };
    }
    insertText(tekst, gdzie) {
      let nowe;
      this.context.zlec('insertText', () => {
        const { akapit, start, dlugosc } = this.miejsce();
        const a = stan.akapity[akapit];
        if (gdzie === 'Replace') {
          stan.tekstSprzedZamiany ??= [...stan.akapity];
          const zamieniany = this.tekst();
          if (stan.pominZamiany[zamieniany] > 0) {
            stan.pominZamiany[zamieniany]--;
            nowe = this.miejsce();
            return;
          }
        }
        const od = gdzie === 'After' ? start + dlugosc : start;
        stan.akapity[akapit] = a.slice(0, od) + tekst + a.slice(start + dlugosc);
        przesun(akapit, start + dlugosc, od + tekst.length - (start + dlugosc), this.miejsce());
        nowe = { akapit, start: od, dlugosc: tekst.length };
        if (stan.tryb !== 'Off' && !stan.niesledz) stan.zmiany.push({ type: 'Added', ...nowe, text: tekst });
      });
      return new Zakres(this.context, () => nowe);
    }
    delete() {
      this.context.zlec('delete', () => {
        const { akapit, start, dlugosc } = this.miejsce();
        const a = stan.akapity[akapit];
        // Przy włączonym śledzeniu Word tylko oznacza tekst jako usunięty.
        if (stan.tryb === 'Off') {
          stan.akapity[akapit] = a.slice(0, start) + a.slice(start + dlugosc);
          stan.zmiany = stan.zmiany.filter((z) => !(z.akapit === akapit && z.start === start && z.dlugosc === dlugosc));
          przesun(akapit, start + dlugosc, -dlugosc);
        } else stan.zmiany.push({ type: 'Deleted', akapit, start, dlugosc, text: this.tekst() });
      });
    }
    insertBookmark(nazwa) {
      this.context.zlec('insertBookmark', () => (stan.zakladki[nazwa] = this.miejsce()));
    }
    insertComment(content) {
      const komentarz = { content };
      this.context.zlec('insertComment', () => {
        Object.assign(komentarz, { id: `k${++numerKomentarza}`, tekst: this.tekst() });
        stan.komentarze.push(komentarz);
      });
      return new Komentarz(this.context, komentarz);
    }
    getTrackedChanges() {
      return kolekcja(this.context, () => {
        const m = this.miejsce();
        if (stan.spoznioneZmiany > 0) {
          stan.spoznioneZmiany--;
          return [];
        }
        // Word oddaje też zmiany, które tylko stykają się z zakresem.
        return stan.zmiany
          .filter((z) => z.akapit === m.akapit && z.start <= m.start + m.dlugosc && z.start + z.dlugosc >= m.start)
          .map((z) => new Zmiana(this.context, z));
      });
    }
  }

  class Akapit extends Zakres {
    insertAnnotations({ critiques }) {
      this.context.zlec('insertAnnotations', () => {
        const tekst = this.tekst();
        for (const c of critiques) stan.podkreslenia.push(tekst.slice(c.start, c.start + c.length));
      });
    }
  }

  class Zmiana extends Obiekt {
    constructor(kontekst, zmiana) {
      super(kontekst, { type: () => zmiana.type, text: () => zmiana.text });
      this.reject = () =>
        kontekst.zlec('reject', () => {
          const a = stan.akapity[zmiana.akapit];
          stan.akapity[zmiana.akapit] = a.slice(0, zmiana.start) + a.slice(zmiana.start + zmiana.dlugosc);
          stan.zmiany = stan.zmiany.filter((z) => z !== zmiana);
          przesun(zmiana.akapit, zmiana.start + zmiana.dlugosc, -zmiana.dlugosc);
        });
    }
  }

  let numerKomentarza = 0;
  class Komentarz extends Obiekt {
    constructor(kontekst, komentarz) {
      super(kontekst, { content: () => komentarz.content, id: () => komentarz.id });
      this.replies = kolekcja(kontekst, () =>
        [...(stan.komentarzWOdpowiedziach ? [komentarz] : []), ...(komentarz.odpowiedzi ?? [])].map(
          (o) => new Obiekt(kontekst, { content: () => o.content, id: () => o.id }),
        ),
      );
      this.delete = () =>
        kontekst.zlec('delete', () => (stan.komentarze = stan.komentarze.filter((k) => k !== komentarz)));
    }
  }

  class Tresc extends Obiekt {
    constructor(kontekst) {
      super(kontekst, {});
      this.paragraphs = kolekcja(kontekst, () => {
        if (stan.tekstSprzedZamiany && stan.spoznionyTekst > 0) {
          stan.spoznionyTekst--;
          return stan.tekstSprzedZamiany.map((a) => new Obiekt(kontekst, { text: () => a }));
        }
        return stan.akapity.map((a, akapit) => new Akapit(kontekst, () => ({ akapit, start: 0, dlugosc: a.length })));
      });
    }
    search(szukany) {
      return kolekcja(this.context, () =>
        stan.akapity.flatMap((a, akapit) =>
          wystapienia(akapit, 0, a.length, szukany).map((m) => new Zakres(this.context, () => m)),
        ),
      );
    }
    getComments() {
      return kolekcja(this.context, () => stan.komentarze.map((k) => new Komentarz(this.context, k)));
    }
  }

  class Dokument extends Obiekt {
    constructor(kontekst) {
      super(kontekst, { changeTrackingMode: () => stan.tryb, protectionType: () => stan.ochrona });
      this.body = new Tresc(kontekst);
    }
    ustaw(nazwa, wartosc) {
      stan.tryb = wartosc;
      stan.tryby.push(wartosc);
    }
    getSelection() {
      return Object.assign(new Zakres(this.context, () => stan.kursor), {
        getReviewedText: () => {
          let wartosc;
          this.context.zlec('getReviewedText', () => (wartosc = stan.zaznaczenie ?? ''));
          return {
            get value() {
              if (wartosc === undefined) throw blad('ValueNotLoaded');
              return wartosc;
            },
          };
        },
      });
    }
    getBookmarkRangeOrNullObject(nazwa) {
      return new Zakres(this.context, () => stan.zakladki[nazwa]);
    }
    deleteBookmark(nazwa) {
      this.context.zlec('deleteBookmark', () => delete stan.zakladki[nazwa]);
    }
  }

  const sukces = (value) => ({ status: 'succeeded', value });
  globalThis.Word = { run: (praca) => praca(new Kontekst()) };
  globalThis.Office = {
    onReady: () => Promise.resolve({ host: 'Word', platform: stan.platforma }),
    AsyncResultStatus: { Succeeded: 'succeeded', Failed: 'failed' },
    FileType: { Compressed: 'compressed' },
    DocumentMode: { ReadOnly: 'readOnly', ReadWrite: 'readWrite' },
    context: {
      partitionKey: 'partycja-',
      diagnostics: { host: 'Word', platform: stan.platforma, version: stan.wersja },
      requirements: {
        isSetSupported: (zestaw, wersja) =>
          Number(wersja.split('.')[1]) <= ({ WordApi: stan.wordApi, WordApiDesktop: stan.pulpit }[zestaw] ?? 0),
      },
      document: {
        mode: stan.tylkoOdczyt ? 'readOnly' : 'readWrite',
        url: stan.adres,
        getFileAsync: (_typ, { sliceSize }, gotowe) => {
          const dane = Array.from(atob(stan.pakiet), (z) => z.charCodeAt(0));
          // Mniejsze fragmenty niż w Wordzie, żeby odczyt składał plik z wielu części.
          const rozmiar = Math.min(sliceSize, 10_000);
          const plik = {
            size: dane.length,
            sliceCount: Math.ceil(dane.length / rozmiar),
            getSliceAsync: (i, wynik) => {
              if (stan.psuj === 'getSliceAsync') {
                wynik({ status: 'failed', error: { name: 'Internal Error', code: 5001, message: 'Atrapa: 5001' } });
                return;
              }
              const data = dane.slice(i * rozmiar, (i + 1) * rozmiar);
              wynik(sukces({ data, index: i, size: data.length }));
            },
            closeAsync: (wynik) => {
              stan.zamkniete++;
              wynik(sukces(undefined));
            },
          };
          gotowe(sukces(plik));
        },
      },
    },
  };
})();
