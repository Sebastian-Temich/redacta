import { BladWorda, type DokumentWorda, type Srodowisko } from './interfejs.ts';

const ZAKLADKA = '_RedactaZapis';
/** Największy fragment pliku, który Word oddaje naraz (dokumentacja getFileAsync). */
const FRAGMENT = 4 * 1024 * 1024;
const NAJWYZSZE_WORDAPI = 12;

const poza = () => new BladWorda('poza_wordem', 'Panel nie jest otwarty w Wordzie.');
const nieMaTekstu = () =>
  new BladWorda('nie_znaleziono_tekstu', 'W dokumencie nie ma szukanego tekstu. Otwórz umowę przykładową.');

function wWordzie(): boolean {
  // Poza Wordem Office.js też się ładuje, ale nie podaje aplikacji.
  return typeof Office !== 'undefined' && String(Office.context?.diagnostics?.host) === 'Word';
}

function obsluguje(wordApi: string): boolean {
  return wWordzie() && Office.context.requirements.isSetSupported('WordApi', wordApi);
}

async function wDokumencie<T>(praca: (kontekst: Word.RequestContext) => Promise<T>): Promise<T> {
  if (!wWordzie()) throw poza();
  return Word.run(praca);
}

async function pierwszyFragment(kontekst: Word.RequestContext, tekst: string): Promise<Word.Range> {
  const wynik = kontekst.document.body.search(tekst, { matchCase: true });
  wynik.load('items');
  await kontekst.sync();
  const [pierwszy] = wynik.items;
  if (!pierwszy) throw nieMaTekstu();
  return pierwszy;
}

function wynikOffice<T>(wywolaj: (gotowe: (w: Office.AsyncResult<T>) => void) => void): Promise<T> {
  return new Promise((ok, blad) => {
    wywolaj((w) => (w.status === Office.AsyncResultStatus.Succeeded ? ok(w.value) : blad(w.error)));
  });
}

function naBase64(dane: Uint8Array): string {
  let tekst = '';
  for (let i = 0; i < dane.length; i += 0x8000) tekst += String.fromCharCode(...dane.subarray(i, i + 0x8000));
  return btoa(tekst);
}

let wstawianie = false;

export const wordOffice: DokumentWorda = {
  obsluguje,

  async srodowisko(): Promise<Srodowisko> {
    if (typeof Office !== 'undefined') await Office.onReady();
    if (!wWordzie()) return { wWordzie: false, platforma: '', wersja: '', wordApi: '', partycja: '' };
    let wordApi = '';
    for (let i = 1; i <= NAJWYZSZE_WORDAPI; i++) if (obsluguje(`1.${i}`)) wordApi = `1.${i}`;
    const { diagnostics, partitionKey } = Office.context;
    return {
      wWordzie: true,
      platforma: String(diagnostics.platform),
      wersja: diagnostics.version,
      wordApi,
      partycja: partitionKey ?? '',
    };
  },

  czytajAkapity: () =>
    wDokumencie(async (kontekst) => {
      const { paragraphs } = kontekst.document.body;
      paragraphs.load('items/text');
      await kontekst.sync();
      return paragraphs.items.map((a) => a.text);
    }),

  async pobierzPakiet() {
    if (!wWordzie()) throw poza();
    const plik = await wynikOffice<Office.File>((gotowe) =>
      Office.context.document.getFileAsync(Office.FileType.Compressed, { sliceSize: FRAGMENT }, gotowe),
    );
    try {
      const pakiet = new Uint8Array(plik.size);
      let pozycja = 0;
      for (let i = 0; i < plik.sliceCount; i++) {
        const fragment = await wynikOffice<Office.Slice>((gotowe) => plik.getSliceAsync(i, gotowe));
        pakiet.set(fragment.data as ArrayLike<number>, pozycja);
        pozycja += fragment.size;
      }
      return pakiet;
    } finally {
      // Niezamknięty plik blokuje kolejne odczyty.
      await new Promise<void>((ok) => plik.closeAsync(() => ok()));
    }
  },

  czytajZaznaczenie: () =>
    wDokumencie(async (kontekst) => {
      const tekst = kontekst.document.getSelection().getReviewedText('Current');
      await kontekst.sync();
      return tekst.value;
    }),

  przejdzDo: (tekst) =>
    wDokumencie(async (kontekst) => {
      (await pierwszyFragment(kontekst, tekst)).select();
      await kontekst.sync();
    }),

  podkresl: (tekst) =>
    wDokumencie(async (kontekst) => {
      const akapit = (await pierwszyFragment(kontekst, tekst)).paragraphs.getFirst();
      akapit.load('text');
      await kontekst.sync();
      const start = akapit.text.indexOf(tekst);
      if (start < 0) throw nieMaTekstu();
      akapit.insertAnnotations({ critiques: [{ colorScheme: 'Red', start, length: tekst.length }] });
      await kontekst.sync();
    }),

  async wstawZapis(tresc, poTekscie) {
    if (wstawianie) throw new BladWorda('w_toku', 'Poprzednie wstawienie jeszcze trwa.');
    wstawianie = true;
    try {
      const poprzedni = await wDokumencie(async (kontekst) => {
        const { document } = kontekst;
        document.load('changeTrackingMode');
        const wczesniejszy = document.getBookmarkRangeOrNullObject(ZAKLADKA);
        wczesniejszy.load('isNullObject');
        await kontekst.sync();
        if (!wczesniejszy.isNullObject) {
          throw new BladWorda('zapis_juz_wstawiony', 'Zapis z próby już jest w dokumencie. Najpierw go cofnij.');
        }
        return document.changeTrackingMode;
      });

      let blad: unknown;
      try {
        await wDokumencie(async (kontekst) => {
          const miejsce = await pierwszyFragment(kontekst, poTekscie);
          kontekst.document.changeTrackingMode = 'TrackAll';
          await kontekst.sync();
          const zapis = miejsce.insertText(tresc, 'After');
          zapis.insertBookmark(ZAKLADKA);
          await kontekst.sync();
          if (!obsluguje('1.6')) return;
          const zmiany = zapis.getTrackedChanges();
          zmiany.load('items/type,items/text');
          await kontekst.sync();
          if (!zmiany.items.some((z) => z.type === 'Added' && z.text.trim() === tresc.trim())) {
            // Bez sprzątania ani wstawienie, ani cofnięcie nie dałyby się już uruchomić.
            let usuniete = true;
            try {
              kontekst.document.changeTrackingMode = 'Off';
              zapis.delete();
              kontekst.document.deleteBookmark(ZAKLADKA);
              await kontekst.sync();
            } catch {
              usuniete = false;
            }
            throw new BladWorda(
              'zmiana_niesledzona',
              `Word wstawił tekst, ale nie jako śledzoną zmianę. ${
                usuniete
                  ? 'Panel usunął ten tekst, próbę można powtórzyć.'
                  : 'Usuń ten tekst skrótem Cmd+Z albo otwórz umowę od nowa.'
              }`,
            );
          }
        });
      } catch (b) {
        blad = b ?? new Error('nieznany');
      }
      // Osobne wywołanie: po błędzie poprzedni kontekst może nie przyjąć kolejnych poleceń.
      try {
        await wDokumencie(async (kontekst) => {
          kontekst.document.changeTrackingMode = poprzedni;
          await kontekst.sync();
        });
      } catch {
        blad ??= new BladWorda('tryb_nieprzywrocony', 'Word nie przywrócił poprzedniego trybu śledzenia zmian.');
      }
      if (blad !== undefined) throw blad;
    } finally {
      wstawianie = false;
    }
  },

  cofnijZapis: (tresc) =>
    wDokumencie(async (kontekst) => {
      const { document } = kontekst;
      const zapis = document.getBookmarkRangeOrNullObject(ZAKLADKA);
      zapis.load('isNullObject');
      await kontekst.sync();
      if (zapis.isNullObject) throw new BladWorda('brak_zapisu', 'Najpierw wstaw zapis.');
      const zmiany = zapis.getTrackedChanges();
      zmiany.load('items/type,items/text');
      await kontekst.sync();
      // Zakres mógł objąć cudzą zmianę obok, dlatego decyduje też treść.
      const nasze = zmiany.items.filter((z) => z.type === 'Added' && z.text.trim() === tresc.trim());
      if (nasze.length === 0) {
        throw new BladWorda('zmiana_nieodnaleziona', 'Word nie pokazuje wstawionego zapisu jako osobnej zmiany.');
      }
      for (const z of nasze) z.reject();
      await kontekst.sync();
      document.deleteBookmark(ZAKLADKA);
      const zostalo = document.body.search(tresc.trim(), { matchCase: true });
      zostalo.load('items');
      await kontekst.sync();
      if (zostalo.items.length > 0) throw new BladWorda('zapis_pozostal', 'Zapis nadal jest w dokumencie.');
    }),

  dodajKomentarz: (tresc, doTekstu) =>
    wDokumencie(async (kontekst) => {
      (await pierwszyFragment(kontekst, doTekstu)).insertComment(tresc);
      await kontekst.sync();
    }),

  usunKomentarz: (tresc) =>
    wDokumencie(async (kontekst) => {
      const komentarze = kontekst.document.body.getComments();
      komentarze.load('items/content');
      await kontekst.sync();
      const nasze = komentarze.items.filter((k) => k.content.trim() === tresc);
      if (nasze.length === 0) throw new BladWorda('brak_komentarza', 'Najpierw dodaj komentarz.');
      for (const k of nasze) k.delete();
      await kontekst.sync();
    }),

  otworzKopie: (pakiet) =>
    wDokumencie(async (kontekst) => {
      kontekst.application.createDocument(naBase64(pakiet)).open();
      await kontekst.sync();
    }),

  zamien: (pary) =>
    wDokumencie(async (kontekst) => {
      const znalezione = pary.map(([z, na]) => {
        const fragmenty = kontekst.document.body.search(z, { matchCase: true });
        fragmenty.load('items');
        return { fragmenty, na };
      });
      await kontekst.sync();
      let liczba = 0;
      for (const { fragmenty, na } of znalezione) {
        for (const f of fragmenty.items) f.insertText(na, 'Replace');
        liczba += fragmenty.items.length;
      }
      await kontekst.sync();
      return liczba;
    }),
};
