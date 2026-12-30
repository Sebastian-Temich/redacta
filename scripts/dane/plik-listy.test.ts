import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import ogolna from '../../packages/silnik/dane/lista-ogolna-przykladowa.json';
import { wymagajLokalnejBazy } from './dodaj.ts';
import { czytajPlikListy } from './plik-listy.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- testy celowo psują dowolne pole pliku
type Plik = any;

const [pelny, uzupelnienie] = [...readFileSync(new URL('README.md', import.meta.url), 'utf8').matchAll(/```json\n(.*?)```/gs)]
  .map(([, json]) => JSON.parse(json!) as Plik) as [Plik, Plik];
const czytaj = (dane: unknown) => czytajPlikListy(Buffer.from(JSON.stringify(dane)));

function komunikat(zrodlo: Plik, zmien: (p: Plik) => void): string {
  const p = structuredClone(zrodlo) as Plik;
  zmien(p);
  try {
    czytaj(p);
  } catch (blad) {
    return (blad as Error).message;
  }
  return 'przyjęty';
}

describe('plik listy', () => {
  it('przykłady z README są poprawne, a ten sam plik daje te same identyfikatory', () => {
    const a = czytaj(pelny);
    expect(a.regulacje[0]!.przepisy).toHaveLength(2);
    expect(czytaj(structuredClone(pelny))).toEqual(a);
    expect(czytaj(uzupelnienie).rodzajeDokumentow).toEqual([{ dokument: 'Umowa przykładowa A', rodzaj: 'pewna' }]);
  });

  it('przyjmuje przegląd ogólny, a jego pól nie przyjmuje w liście szczegółowej', () => {
    const plik = {
      ...pelny,
      lista: { id: 'przeglad', nazwa: 'Przegląd przykładowy', rodzaj: 'ogolna' },
      tresc: { ...ogolna, punkty: ogolna.punkty.map((p) => ({ ...p, przepisy: ['pkt-1'] })) },
      dokumenty: [{ nazwa: 'Dokument', fikcyjna: true, tekst: 'Tekst', oczekiwane: { 'przyklad-robot': 'ukryty' } }],
    };
    expect(czytaj(plik).lista.rodzaj).toBe('ogolna');
    expect(komunikat(plik, (p) => (p.tresc.punkty[1].waga = 'krytyczny'))).toContain('tresc.punkty[1].waga: format');
    expect(komunikat(plik, (p) => (p.lista.rodzaj = 'szczegolowa'))).toContain('tresc.sygnaly: nieznane');
  });

  it.each<[string, Plik, (p: Plik) => void, string]>([
    ['format', pelny, (p) => (p.format = 2), 'format: format'],
    ['id listy', pelny, (p) => (p.lista.id = 'Zła Lista'), 'lista.id: format'],
    ['brak treści', pelny, (p) => delete p.tresc, 'tresc: brak'],
    ['treść razem z uzupełnieniem', pelny, (p) => (p.uzupelnij = {}), '?: nieznane'],
    ['źródło', pelny, (p) => (p.regulacje[0].zrodlo = 'http://a.example'), 'regulacje[0].zrodlo: format'],
    ['data', pelny, (p) => (p.regulacje[0].przepisy[0].od = '2026-02-30'), 'regulacje[0].przepisy[0].od: format'],
    ['kolejność dat', pelny, (p) => (p.regulacje[0].przepisy[0].do = '2025-01-01'), 'regulacje[0].przepisy[0].do: daty'],
    ['klucz drugi raz', pelny, (p) => (p.regulacje[0].przepisy[1].klucz = 'pkt-1'), 'przepisy[1].klucz: powtorzone'],
    ['nieznany przepis', pelny, (p) => (p.tresc.punkty[0].przepisy[1] = 'pkt-9'), 'tresc.punkty[0].przepisy[1]: nieznany_przepis'],
    ['punkt bez przepisów', pelny, (p) => delete p.tresc.punkty[0].przepisy, 'tresc.punkty[0].przepisy: brak'],
    ['fraza', pelny, (p) => (p.tresc.punkty[0].frazy[0] = 'a*'), 'tresc.punkty[0].frazy[0]: format'],
    ['dokument prawdziwy', pelny, (p) => (p.dokumenty[0].fikcyjna = false), 'dokumenty[0].fikcyjna: brak'],
    ['wynik punktu', pelny, (p) => (p.dokumenty[0].oczekiwane.obuwie = 'tak'), 'dokumenty[0].oczekiwane[0]: format'],
    ['dokument drugi raz', pelny, (p) => p.dokumenty.push(p.dokumenty[0]), 'dokumenty[1].nazwa: powtorzone'],
    ['znak zerowy', pelny, (p) => (p.dokumenty[0].tekst = 'a\u0000b'), 'plik: znak_zerowy'],
    ['puste uzupełnienie', uzupelnienie, (p) => ((p.uzupelnij = {}), delete p.dokumenty), 'uzupelnij: brak'],
    ['za mało fraz', uzupelnienie, (p) => (p.uzupelnij.rozpoznanie.tresc = ['jedna']), 'uzupelnij.rozpoznanie.tresc: dlugosc'],
    ['zastąpione', uzupelnienie, (p) => (p.uzupelnij.zastepuje = ['a', 'a']), 'uzupelnij.zastepuje: powtorzone'],
    ['rodzaj', uzupelnienie, (p) => (p.uzupelnij.oczekiwany_rodzaj[0].rodzaj = 'tak'), 'uzupelnij.oczekiwany_rodzaj[0].rodzaj: format'],
  ])('odrzuca: %s', (_, zrodlo, zmien, oczekiwany) => {
    const tresc = komunikat(zrodlo, zmien);
    expect(tresc).toContain('Nic nie zapisano.');
    expect(tresc).toContain(oczekiwany);
  });

  it('komunikat nie cytuje pliku, także z nazw pól i z uszkodzonego JSON', () => {
    const TAJNE = 'zdanie kontrolne';
    const bledy = [
      komunikat(pelny, (p) => {
        p[TAJNE] = 1;
        p.lista.nazwa = 'x';
      }),
      komunikat(pelny, (p) => {
        p.regulacje[0][TAJNE] = 1;
        p.regulacje[0].przepisy[0].od = TAJNE;
        p.tresc[TAJNE] = 1;
        p.tresc.punkty[0][`tekst.${TAJNE}`] = 1;
        p.tresc.punkty[0].frazy = [`${TAJNE} a*`];
        p.tresc.punkty[0].przepisy = [TAJNE];
        p.dokumenty[0][`nazwa${TAJNE}`] = 1;
        p.dokumenty[0].oczekiwane = { [TAJNE]: TAJNE };
      }),
      komunikat(uzupelnienie, (p) => (p.uzupelnij[TAJNE] = 1)),
    ];
    for (const zle of [`{"nazwa": ${TAJNE}`, `{"a": "${TAJNE}",\n "b": ${TAJNE}}`]) {
      try {
        czytajPlikListy(Buffer.from(zle));
      } catch (blad) {
        bledy.push((blad as Error).message);
      }
    }
    expect(bledy).toHaveLength(5);
    for (const b of bledy) {
      expect(b).toContain('Nic nie zapisano.');
      expect(b).not.toContain('zdanie');
      expect(b).not.toContain('kontrolne');
    }
    expect(bledy[1]).toContain('tresc.punkty[0].tekst.?: nieznane');
    expect(() => czytajPlikListy(Uint8Array.of(0x22, 0xff, 0x22))).toThrow('plik: kodowanie');
  });

  it('odmawia bazy spoza lokalnego adresu', () => {
    for (const adres of [undefined, '', 'http://127.0.0.1:55621', 'http://localhost:55621', 'http://[::1]:55621']) {
      expect(() => wymagajLokalnejBazy(adres)).not.toThrow();
    }
    for (const adres of ['https://projekt.supabase.example', 'http://127.0.0.1.example', 'http://192.168.1.10:55621', 'zły adres']) {
      expect(() => wymagajLokalnejBazy(adres)).toThrow('lokalnej bazy');
    }
  });
});
