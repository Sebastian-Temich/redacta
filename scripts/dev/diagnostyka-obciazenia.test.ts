import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  logKontenera,
  oknaZapytan,
  opiszProbki,
  probkujBaze,
  probkujMaszyne,
  raportObciazenia,
  skrotZapytania,
  stanZProc,
  wybierzWiersze,
  zaslon,
  type StanMaszyny,
} from './diagnostyka-obciazenia.ts';

const ms = (czas: string) => Date.parse(`2026-12-30T08:16:${czas}Z`);

describe('#84: wiersze logu z czasu najdłuższego zapytania', () => {
  const log = [
    '2026-12-30T08:16:20.000000001Z za wcześnie',
    '2026-12-30T08:16:24.300853117Z serving the request',
    '2026-12-30T08:16:28.441104442Z odpowiedź',
    '2026-12-30T08:16:35.000000000Z za późno',
    'wiersz bez znacznika czasu',
    '2026-12-30T08:16:24.400000000Z ',
    '2026-12-30T08:16:22.500000000Z drugi strumień, wcześniejszy',
    '',
  ].join('\n');

  it('wybiera wiersze z okna i sekundy zapasu z obu stron, po kolei, ze znacznikami czasu', () => {
    const okna = oknaZapytan([
      { start: ms('19.000'), czas: 150 },
      { start: ms('23.300'), czas: 5_003 },
      { start: ms('34.900'), czas: 200 },
    ]);
    expect(wybierzWiersze(log, okna)).toEqual([
      '2026-12-30T08:16:22.500000000Z drugi strumień, wcześniejszy',
      '2026-12-30T08:16:24.300853117Z serving the request',
      '2026-12-30T08:16:28.441104442Z odpowiedź',
    ]);
  });

  it('dodaje czas zapytań z błędem, także gdy błąd przyszedł szybko, i łączy nachodzące okna', () => {
    const okna = oknaZapytan([
      { start: 10_000, czas: 4_000 },
      { start: 12_000, czas: 3_000, blad: true },
      { start: 60_000, czas: 20, blad: true },
      { start: 90_000, czas: 20 },
    ]);
    expect(okna).toEqual([{ od: 9_000, do: 16_000 }, { od: 59_000, do: 61_020 }]);
  });

  it('bez zapytań nie ma okien', () => {
    expect(oknaZapytan([])).toEqual([]);
  });
});

describe('#84: odczyt logu kontenera', () => {
  const wynik = { stdout: 'pełny 1\nurwany KRUG', stderr: 'pełny 2\nurwany ewa@isk' };

  it.each(['ETIMEDOUT', 'ENOBUFS'])('po przerwaniu (%s) pomija urwany wiersz każdego strumienia i podaje błąd', (kod) => {
    const log = logKontenera('baza', new Date(0), () => ({ ...wynik, error: new Error(`spawnSync docker ${kod}`) }));
    expect(log).toContain('pełny 1\n');
    expect(log).toContain('pełny 2\n');
    expect(log).not.toContain('urwany');
    expect(log).toContain(`docker logs baza: spawnSync docker ${kod}`);
  });

  it('bez błędu zostawia ostatni wiersz także bez znaku nowej linii', () => {
    const log = logKontenera('baza', new Date(0), () => wynik);
    expect(log).toContain('urwany KRUG');
    expect(log).toContain('urwany ewa@isk');
  });
});

describe('#84: próbki obciążenia maszyny', () => {
  afterEach(() => vi.useRealTimers());

  const stat = (praca: number, wolne: number, dysk: number, zabrane: number) =>
    `cpu  ${praca} 0 0 ${wolne} ${dysk} 0 0 ${zabrane} 0 0\ncpu0 1 2 3 4 5 6 7 8 9 10\n`;
  const meminfo = 'MemTotal:       16384000 kB\nMemFree:          100000 kB\nMemAvailable:    8192000 kB\n';

  it('liczy procesor, oczekiwanie na dysk, czas zabrany i pamięć z /proc', () => {
    const wiersze = opiszProbki([
      stanZProc(stat(100, 100, 0, 0), meminfo, ms('24.000')),
      stanZProc(stat(150, 120, 20, 10), meminfo, ms('24.500')),
    ]);
    expect(wiersze).toEqual([
      '2026-12-30T08:16:24.500Z procesor 50%, oczekiwanie na dysk 20%, zabrane przez hosta 10%, pamięć zajęta 8000 z 16000 MB',
    ]);
  });

  it('bez danych o dysku (macOS) mówi to wprost', () => {
    const stan = (praca: number, wolne: number): StanMaszyny => ({ czas: ms('24.000'), praca, wolne, pamiec: 100, pamiecWolna: 40 });
    expect(opiszProbki([stan(0, 0), stan(1, 3)])[0]).toContain('procesor 25%, oczekiwanie na dysk: brak danych, pamięć zajęta 60 z 100 MB');
  });

  it('zbiera próbki z całej serii, najrzadziej co sekundę, i kończy po stopie', () => {
    vi.useFakeTimers();
    let praca = 0;
    const odczyt = vi.fn((): StanMaszyny => ({ czas: Date.now(), praca: ++praca, wolne: 0, pamiec: 1, pamiecWolna: 1 }));
    const poczatek = Date.now();
    const stop = probkujMaszyne(odczyt);
    vi.advanceTimersByTime(10_300);
    const probki = stop();

    expect(probki[0]!.czas).toBe(poczatek);
    expect(probki.at(-1)!.czas).toBe(poczatek + 10_300);
    for (const [i, p] of probki.slice(1).entries()) expect(p.czas - probki[i]!.czas).toBeLessThanOrEqual(1_000);

    const ile = odczyt.mock.calls.length;
    vi.advanceTimersByTime(5_000);
    expect(odczyt).toHaveBeenCalledTimes(ile);
  });
});

describe('#84: próbki sesji bazy', () => {
  afterEach(() => vi.useRealTimers());

  it('podaje czas odpowiedzi i sesje, nie pyta drugi raz bez odpowiedzi i pokazuje pytanie, które wisi', async () => {
    vi.useFakeTimers({ now: ms('24.000') });
    const sesje = vi.fn()
      .mockResolvedValueOnce([])
      .mockImplementationOnce(() => new Promise((ok) => setTimeout(() => ok(['postgres active Lock/relation\n 3500 ms']), 3_200)))
      .mockRejectedValueOnce(new Error('połączenie zerwane'))
      .mockReturnValue(new Promise(() => {}));
    const stop = probkujBaze(sesje);
    await vi.advanceTimersByTimeAsync(7_000);

    expect(stop()).toEqual([
      '2026-12-30T08:16:24.500Z odpowiedź po 0 ms, aktywne sesje: brak',
      '2026-12-30T08:16:25.000Z odpowiedź po 3200 ms, aktywne sesje: postgres active Lock/relation 3500 ms',
      '2026-12-30T08:16:28.500Z odpowiedź po 0 ms, błąd: Error: połączenie zerwane',
      '2026-12-30T08:16:29.000Z bez odpowiedzi od 2000 ms',
    ]);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(sesje).toHaveBeenCalledTimes(4);
  });
});

describe('#84: skrót zapytania z pg_stat_activity', () => {
  it('zostawia polecenie i nazwy, w jednym wierszu, najwyżej 100 znaków', () => {
    expect(skrotZapytania('select redacta.regulacja_zapisz($1, $2)\n  as id')).toBe('select redacta.regulacja_zapisz($1, $2) as id');
    expect(skrotZapytania(`select ${'kolumna, '.repeat(50)}`)).toHaveLength(100);
  });

  it.each([
    ['literał ucięty przez Postgresa', "select * from auth.users where email = 'ewa@isk", 'ewa'],
    ['literał z dolarami', 'select $x$KRUGS4', 'KRUG'],
    ['komentarz', 'select 1 -- KRUGS4', 'KRUG'],
    ['komentarz blokowy', 'select 1 /* KRUGS4', 'KRUG'],
    ['znany sekret na granicy 100 znaków', `select ${'a'.repeat(5)}, ${'b, '.repeat(27)} KRUGS4Z`, 'KRUG'],
    ['adres e-mail na granicy 100 znaków', `select ${'a'.repeat(5)}, ${'b, '.repeat(27)} ewa@iskt.example`, 'ewa'],
  ])('%s nie zostawia początku', (_nazwa, zapytanie, poczatek) => {
    const skrot = skrotZapytania(zapytanie, ['KRUGS4Z']);
    expect(skrot).toMatch(/^select/);
    expect(skrot).not.toContain(poczatek);
  });
});

describe('#84: raport czerwonego wyniku', () => {
  const stan = (czas: number): StanMaszyny => ({ czas, praca: czas, wolne: 0, pamiec: 2, pamiecWolna: 1 });
  const dane = {
    zapytania: [{ start: ms('24.000'), czas: 4_100 }],
    probki: [stan(ms('10.000')), stan(ms('10.500')), stan(ms('40.000'))],
    baza: ['2026-12-30T08:16:25.000Z sesja: Lock/relation ewa@iskt.example', '2026-12-30T08:16:50.000Z sesja poza oknem'],
    od: new Date(ms('09.000')),
    tajne: ['KRUGS4Z'],
  };

  it('ma logi bazy, logowania i funkcji API z tego samego czasu, zasłonięte, oraz próbki z całej serii', () => {
    const raport = raportObciazenia(dane, (kontener) =>
      `2026-12-30T08:16:25.000Z ${kontener} KRUGS4Z ewa@iskt.example\n2026-12-30T08:16:50.000Z poza oknem`);
    for (const k of ['supabase_db_redacta', 'supabase_auth_redacta', 'supabase_edge_runtime_redacta']) {
      expect(raport).toContain(`2026-12-30T08:16:25.000Z ${k} [zasłonięte] [zasłonięte]`);
    }
    expect(raport).toContain('sesja: Lock/relation [zasłonięte]');
    expect(raport).not.toContain('poza oknem');
    expect(raport).toContain('2026-12-30T08:16:10.500Z procesor');
    expect(raport).toContain('2026-12-30T08:16:40.000Z procesor');
  });

  it('mówi wprost, że logu nie ma, i podaje powód', () => {
    expect(raportObciazenia(dane, () => 'Error: No such container')).toContain('brak wierszy z tego czasu. Error: No such container');
  });

  it.each([
    ['znany sekret', 'KRUGS4Z', 'KRUG'],
    ['adres e-mail', 'ewa@iskt.example', 'ewa@'],
  ])('%s na granicy skrócenia komunikatu nie zostawia początku', (_nazwa, tajne, poczatek) => {
    const raport = raportObciazenia(dane, () => `${'x '.repeat(148)}${tajne} dalej`);
    expect(raport).toContain('brak wierszy z tego czasu. x x');
    expect(raport).not.toContain(poczatek);
  });

  it('błąd przed pierwszym zapytaniem: logi od początku testu', () => {
    const raport = raportObciazenia({ ...dane, zapytania: [] }, () => '2026-12-30T08:16:09.500Z logowanie nieudane');
    expect(raport).toContain('2026-12-30T08:16:09.500Z logowanie nieudane');
  });
});

describe('#84: zasłanianie danych w logach', () => {
  // Wartości są sklejane, żeby skan sekretów nie brał ich za prawdziwe.
  const jwt = ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxMjM0NTY3ODkwIn0', 'c2lnbmF0dXJlLXByenlrbGFk'].join('.');
  const klucz = ['sb', 'secret', 'Ab1'.repeat(6)].join('_');
  const hex = 'a1b2c3d4'.repeat(8);

  it.each([
    ['token JWT', `authorization: Bearer ${jwt}`, jwt],
    ['token JWT w treści', `invalid JWT ${jwt} odrzucony`, jwt],
    ['nieprzezroczysty token', 'Bearer abc-krotki', 'abc-krotki'],
    ['pole JSON z tokenem', '{"refresh_token":"abc123xyz","x":1}', 'abc123xyz'],
    ['pole JSON w cudzysłowach z ukośnikiem', String.raw`{"msg":"{\"token\":\"abc123xyz\"}"}`, 'abc123xyz'],
    ['token w adresie', '/verify?token=123456&type=signup', '123456'],
    ['adres e-mail', '{"actor_username":"ewa.k+1@iskt.example"}', 'ewa.k+1@iskt.example'],
    ['adres e-mail w adresie URL', '/konto?email=ewa%40iskt.example', 'ewa%40iskt.example'],
    ['klucz API', `apikey: ${klucz}`, klucz],
    ['klucz API bez nazwy pola', `odrzucony ${klucz}`, klucz],
    ['klucz HMAC', `wartość ${hex} jest błędna`, hex],
    ['hasło w adresie bazy', 'postgresql://postgres:tajne-1@db:5432/postgres', 'tajne-1'],
    ['hasło ze spacją', '{"password":"dwa slowa","x":1}', 'slowa'],
    ['parametr zapytania SQL', "DETAIL:  Parameters: $1 = 'Ewa O''Hara', $2 = '7'", 'Hara'],
  ])('%s', (_nazwa, wiersz, tajne) => {
    expect(zaslon(wiersz)).not.toContain(tajne);
    expect(zaslon(wiersz)).toContain('[zasłonięte]');
  });

  it('zasłania wartości znane testowi, choć nie wyglądają na sekret', () => {
    expect(zaslon('kod KRUGS4Z i KRUGS4Z', ['KRUGS4Z', ''])).toBe('kod [zasłonięte] i [zasłonięte]');
  });

  it('zostawia to, co wskazuje przyczynę: czas, trasę, identyfikator i czas trwania', () => {
    const wiersze = [
      '2026-12-30T08:16:24.288315181Z [Info] {"zdarzenie":"lista.zmiana","id":"010228c9-3d7a-4570-838d-26c368eb99f7","powod":"regulacja"}',
      '2026-12-30T08:16:24.300Z {"duration":4100123,"method":"GET","path":"/user","status":200,"time":"2026-12-30T08:16:24Z"}',
      '2026-12-30T08:16:24.300Z PUT /api/redakcja/regulacje/e542fdbb-aa4d-41b4-a074-ab2243b9d004: 200',
      '2026-12-30T08:16:24.300Z LOG:  checkpoint complete: wrote 44 buffers (0.3%); write=4.1 s, sync=0.002 s, total=4.2 s',
    ];
    for (const w of wiersze) expect(zaslon(w)).toBe(w);
  });
});
