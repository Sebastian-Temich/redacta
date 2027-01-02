import { BladWorda, kodBledu, type DokumentWorda, type Srodowisko } from './interfejs.ts';

const ZAKLADKA = '_RedactaZapis';
/** Największy fragment pliku, który Word oddaje naraz (dokumentacja getFileAsync). */
const FRAGMENT = 4 * 1024 * 1024;
const NAJWYZSZE_WORDAPI = 12;
/** Szczegóły odmowy są dodatkiem, więc czekamy na nie krótko: dużo krócej niż limit całej próby. */
const LIMIT_OPISU_MS = 3_000;
/** Ile łącznie czekamy, aż wstawiony zapis pojawi się na liście śledzonych zmian (#86). */
const LIMIT_ZMIAN_MS = 5_000;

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

/**
 * Śledzone zmiany, które razem są wstawionym zapisem. Zakres mógł objąć cudzą zmianę obok, dlatego decyduje treść.
 * Zapis z kilkoma akapitami Word może podzielić na kilka kolejnych zmian.
 */
function naszeZmiany(zmiany: Word.TrackedChange[], tresc: string): Word.TrackedChange[] {
  return kolejneZTrescia(zmiany.filter((z) => z.type === 'Added'), tresc);
}

const bezOdstepow = (t: string) => t.replace(/\s+/g, '');

function kolejneZTrescia(zmiany: Word.TrackedChange[], tresc: string): Word.TrackedChange[] {
  const cel = bezOdstepow(tresc);
  for (let od = 0; od < zmiany.length; od++) {
    let tekst = '';
    for (let i = od; i < zmiany.length && tekst.length < cel.length; i++) {
      tekst += bezOdstepow(zmiany[i]!.text);
      if (tekst === cel) return zmiany.slice(od, i + 1);
    }
  }
  return [];
}

const pauza = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/** false, gdy praca nie skończyła się w podanym czasie. */
async function zdazy(praca: Promise<unknown>, ms: number): Promise<boolean> {
  let budzik: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<false>((ok) => {
    budzik = setTimeout(() => ok(false), ms);
  });
  try {
    return await Promise.race([praca.then(() => true), limit]);
  } finally {
    clearTimeout(budzik);
  }
}

/**
 * Sprawdza, czy Word śledzi wstawiony zapis. Word online może oddać listę zmian z opóźnieniem, więc czyta ją ponownie,
 * ale niczego nie wstawia drugi raz (#86). Szczegóły błędu to liczby, typy i tak/nie, bez treści dokumentu.
 */
async function sprawdzSledzenie(
  kontekst: Word.RequestContext,
  zapis: Word.Range,
  tresc: string,
  tryb: string,
): Promise<void> {
  const koniec = Date.now() + LIMIT_ZMIAN_MS;
  let zmiany: Word.TrackedChange[] = [];
  let odczyty = 0;
  for (let przerwa = 250; ; przerwa = Math.min(przerwa * 2, 1_000)) {
    const lista = zapis.getTrackedChanges();
    lista.load('items/type,items/text');
    if (!(await zdazy(kontekst.sync(), koniec - Date.now()))) break;
    odczyty += 1;
    zmiany = lista.items;
    if (naszeZmiany(zmiany, tresc).length > 0) return;
    if (Date.now() + przerwa >= koniec) break;
    await pauza(przerwa);
  }

  const takNie = (w: boolean) => (w ? 'tak' : 'nie');
  const liczby = new Map<string, number>();
  for (const { type } of zmiany) liczby.set(type, (liczby.get(type) ?? 0) + 1);
  const typy = [...liczby].map(([typ, n]) => `${typ}: ${n}`).join(', ');
  const cel = bezOdstepow(tresc);
  const wWiekszej = zmiany.some(({ text }) => bezOdstepow(text) !== cel && bezOdstepow(text).includes(cel));
  throw new BladWorda(
    'zmiana_niesledzona',
    'Word wstawił tekst, ale nie jako śledzoną zmianę. Panel usunął ten tekst, próbę można powtórzyć.',
    `Tryb po włączeniu: ${tryb}. Odczyty listy zmian: ${odczyty}. ` +
      `Zmiany w ostatnim odczycie: ${zmiany.length}${typy && ` (${typy})`}. ` +
      `Treść zgodna: ${takNie(kolejneZTrescia(zmiany, tresc).length > 0)}. ` +
      `Treść wewnątrz większej zmiany: ${takNie(wWiekszej)}.`,
  );
}

/**
 * Co Word podaje jako odpowiedzi na nasze komentarze (#38). Same liczby i tak/nie: bez treści, identyfikatorów i osób.
 * Woła się ją dopiero po odmowie, więc nie wpływa na decyzję o usunięciu, a jej błąd nie zastępuje tej odmowy.
 */
async function opiszOdpowiedzi(
  kontekst: Word.RequestContext,
  wszystkie: Word.Comment[],
  nasze: Word.Comment[],
  tresc: string,
): Promise<string> {
  const czysty = (t: string | null | undefined) => (t ?? '').trim();
  const takNie = (w: boolean) => (w ? 'tak' : 'nie');
  // Liczby, na których oparła się odmowa; ponowny odczyt może dać inne.
  const liczby = nasze.map((k) => k.replies.items.length);
  let opisy = nasze.map(() => '');
  let brak = '';
  let budzik: ReturnType<typeof setTimeout> | undefined;
  try {
    for (const k of nasze) k.replies.load('items/content,items/id');
    const limit = new Promise<never>((_, odrzuc) => {
      budzik = setTimeout(
        () => odrzuc(new BladWorda('limit_czasu', 'Word nie oddał danych odpowiedzi na czas.')),
        LIMIT_OPISU_MS,
      );
    });
    await Promise.race([kontekst.sync(), limit]);
    opisy = nasze.map((k) =>
      k.replies.items
        .map(
          (o, i) =>
            `; odpowiedź ${i + 1}: ten sam identyfikator: ${takNie(o.id === k.id)}, ` +
            `pusta treść: ${takNie(czysty(o.content) === '')}, ` +
            `treść komentarza: ${takNie(czysty(o.content) === czysty(k.content))}`,
        )
        .join(''),
    );
  } catch (blad) {
    brak = ` Word nie oddał danych odpowiedzi: ${kodBledu(blad)}.`;
  } finally {
    clearTimeout(budzik);
  }
  const oTresci = wszystkie.filter((k) => czysty(k.content) === czysty(tresc)).length;
  const komentarze = liczby.map((n, i) => ` Komentarz ${i + 1}, liczba odpowiedzi: ${n}${opisy[i]}.`).join('');
  return `Komentarze o tej treści: ${oTresci}.${komentarze}${brak}`;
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

  przejdzDoMiejsca: ({ tekst, numer, ile, zaznacz }) =>
    wDokumencie(async (kontekst) => {
      const wyniki = kontekst.document.body.search(tekst, { matchCase: true });
      wyniki.load('items');
      await kontekst.sync();
      const fragment = wyniki.items[numer];
      if (!fragment || wyniki.items.length < ile) throw nieMaTekstu();
      const wFragmencie = fragment.search(zaznacz.tekst, { matchCase: true });
      wFragmencie.load('items');
      await kontekst.sync();
      const miejsce = wFragmencie.items[zaznacz.numer];
      if (!miejsce) throw nieMaTekstu();
      miejsce.select();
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

  async tylkoDoOdczytu() {
    if (!wWordzie()) throw poza();
    if (Office.context.document.mode === Office.DocumentMode.ReadOnly) return true;
    // Ochronę hasłem Word podaje tylko w aplikacji na komputerze. Gdzie indziej ujawnia ją błąd przy wstawianiu.
    if (!Office.context.requirements.isSetSupported('WordApiDesktop', '1.4')) return false;
    return wDokumencie(async (kontekst) => {
      kontekst.document.load('protectionType');
      await kontekst.sync();
      return ['AllowOnlyReading', 'AllowOnlyFormFields', 'AllowOnlyComments'].includes(kontekst.document.protectionType);
    });
  },

  async wstawZapis(tresc, poTekscie, zakladka = ZAKLADKA) {
    if (wstawianie) throw new BladWorda('w_toku', 'Poprzednie wstawienie jeszcze trwa.');
    wstawianie = true;
    try {
      const poprzedni = await wDokumencie(async (kontekst) => {
        const { document } = kontekst;
        document.load('changeTrackingMode');
        const wczesniejszy = document.getBookmarkRangeOrNullObject(zakladka);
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
          const miejsce =
            poTekscie === undefined ? kontekst.document.getSelection() : await pierwszyFragment(kontekst, poTekscie);
          kontekst.document.changeTrackingMode = 'TrackAll';
          await kontekst.sync();
          kontekst.document.load('changeTrackingMode');
          await kontekst.sync();
          const tryb = kontekst.document.changeTrackingMode;
          const zapis = miejsce.insertText(tresc, 'After');
          zapis.insertBookmark(zakladka);
          await kontekst.sync();
          if (obsluguje('1.6')) await sprawdzSledzenie(kontekst, zapis, tresc, tryb);
        });
      } catch (b) {
        blad = b ?? new Error('nieznany');
        // Błąd mógł przyjść już po wstawieniu. Bez sprzątania zapis zostałby w dokumencie wbrew komunikatowi.
        try {
          await wDokumencie(async (kontekst) => {
            const { document } = kontekst;
            const reszta = document.getBookmarkRangeOrNullObject(zakladka);
            reszta.load('isNullObject');
            await kontekst.sync();
            if (reszta.isNullObject) return;
            document.changeTrackingMode = 'Off';
            reszta.delete();
            document.deleteBookmark(zakladka);
            await kontekst.sync();
          });
        } catch {
          blad = new BladWorda(
            'zapis_pozostal',
            'Word wstawił tekst, ale nie jako śledzoną zmianę. Usuń ten tekst skrótem Cmd+Z albo otwórz umowę od nowa.',
          );
        }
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

  cofnijZapis: (tresc, zakladka = ZAKLADKA) =>
    wDokumencie(async (kontekst) => {
      const { document } = kontekst;
      const zapis = document.getBookmarkRangeOrNullObject(zakladka);
      zapis.load('isNullObject');
      await kontekst.sync();
      if (zapis.isNullObject) throw new BladWorda('brak_zapisu', 'Najpierw wstaw zapis.');
      const zmiany = zapis.getTrackedChanges();
      zmiany.load('items/type,items/text');
      await kontekst.sync();
      const nasze = naszeZmiany(zmiany.items, tresc);
      if (nasze.length === 0) {
        throw new BladWorda('zmiana_nieodnaleziona', 'Word nie pokazuje wstawionego zapisu jako osobnej zmiany.');
      }
      for (const z of nasze) z.reject();
      await kontekst.sync();
      // Word usuwa zakładkę razem z jej tekstem, więc szukamy jej od nowa. Szukanie treści w całym dokumencie
      // znalazłoby też taki sam zapis wpisany przez użytkownika.
      const reszta = document.getBookmarkRangeOrNullObject(zakladka);
      reszta.load('isNullObject');
      await kontekst.sync();
      if (reszta.isNullObject) return;
      reszta.load('text');
      await kontekst.sync();
      if (reszta.text.includes(tresc.trim())) throw new BladWorda('zapis_pozostal', 'Zapis nadal jest w dokumencie.');
      document.deleteBookmark(zakladka);
      await kontekst.sync();
    }),

  dodajKomentarz: (tresc, doTekstu) =>
    wDokumencie(async (kontekst) => {
      const miejsce = doTekstu === undefined ? kontekst.document.getSelection() : await pierwszyFragment(kontekst, doTekstu);
      const komentarz = miejsce.insertComment(tresc);
      komentarz.load('id');
      await kontekst.sync();
      return komentarz.id;
    }),

  usunKomentarz: (tresc, id) =>
    wDokumencie(async (kontekst) => {
      const komentarze = kontekst.document.body.getComments();
      komentarze.load('items/content,items/id');
      await kontekst.sync();
      const nasze = komentarze.items.filter((k) => (id === undefined ? k.content.trim() === tresc.trim() : k.id === id));
      if (nasze.length === 0) throw new BladWorda('brak_komentarza', 'Najpierw dodaj komentarz.');
      for (const k of nasze) k.replies.load('items/id');
      await kontekst.sync();
      // Usunięcie komentarza usuwa też odpowiedzi, a tych Redacta nie dodała. Word online podaje na liście odpowiedzi
      // także sam komentarz (#44), dlatego o cudzej odpowiedzi decyduje identyfikator, a nie długość listy.
      if (nasze.some((k) => k.content.trim() !== tresc.trim() || k.replies.items.some((o) => o.id !== k.id))) {
        throw new BladWorda(
          'komentarz_zmieniony',
          'Ktoś zmienił ten komentarz albo na niego odpowiedział.',
          await opiszOdpowiedzi(kontekst, komentarze.items, nasze, tresc),
        );
      }
      for (const k of nasze) k.delete();
      await kontekst.sync();
    }),

  async nazwaDokumentu() {
    if (!wWordzie()) throw poza();
    // Word podaje adres w chmurze albo ścieżkę na dysku, zależnie od miejsca zapisu.
    const adres = Office.context.document.url ?? '';
    const zAdresu = /^(https?|file):/i.test(adres);
    const nazwa = (zAdresu ? adres.split(/[?#]/)[0]! : adres).split(/[/\\]/).at(-1)!;
    if (!zAdresu) return nazwa;
    try {
      return decodeURIComponent(nazwa);
    } catch {
      return nazwa;
    }
  },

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
      const znaTryb = obsluguje('1.4');
      if (znaTryb) kontekst.document.load('changeTrackingMode');
      await kontekst.sync();
      for (const { fragmenty, na } of znalezione) {
        for (const f of fragmenty.items) f.insertText(na, 'Replace');
      }
      await kontekst.sync();
      return {
        znalezione: znalezione.map(({ fragmenty }) => fragmenty.items.length),
        tryb: znaTryb ? kontekst.document.changeTrackingMode : 'nieznany',
      };
    }),
};
