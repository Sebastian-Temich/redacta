import type { NazwaListy, OrganizacjaNaLiscie, StronaDziennika } from '@redacta/kontrakt';
import { Link, useSearchParams } from 'react-router';
import { BladOdswiezenia, Ladowanie, Tabela, useDane, Wybor } from '../komponenty.tsx';
import { data, DZIENNIK, ROLE_ISKT, ROLE_OSOB, TYPY } from '../komunikaty.ts';

const ZDARZENIA: Record<string, string> = {
  'organizacja.zapis': 'Zapis organizacji',
  'jednostka.zapis': 'Zapis jednostki',
  'licencja.zapis': 'Zapis licencji',
  'licencja.blokada': 'Blokada',
  'licencja.odblokowanie': 'Odblokowanie',
  'osoba.dodanie': 'Dodanie osoby',
  'osoba.cofniecie': 'Cofnięcie dostępu',
  'osoba.przywrocenie': 'Przywrócenie dostępu',
  'osoba.zmiana': 'Zmiana osoby',
  'osoba.powiazanie': 'Połączenie z kontem',
  'zaproszenie.ponowienie': 'Ponowne zaproszenie',
  'zaproszenie.wynik': 'Wysyłka zaproszenia',
  'konto.usuniecie': 'Usunięcie konta',
  'iskt.role': 'Role konta ISKT',
  'iskt.nazwisko': 'Nazwisko konta ISKT',
  'iskt.pierwszy_administrator': 'Pierwszy administrator',
  'regulacja.zapis': 'Zapis regulacji',
  'przepis.zapis': 'Zapis przepisu',
  'lista.nowy_szkic': 'Nowy szkic listy',
  'lista.szkic': 'Zapis szkicu listy',
  'lista.publikacja': 'Publikacja listy',
  'lista.wycofanie': 'Wycofanie wersji listy',
  'umowa_testowa.zapis': 'Zapis dokumentu testowego',
  'ustawienia.wlasne_szkice': 'Ustawienie publikacji',
  'zapisy.pobranie': 'Pobranie zapisów na start',
  'zapisy.usuniecie': 'Usunięcie zapisu na start',
};

const POLA: Record<string, string> = {
  nazwa: 'nazwa', nip: 'NIP', typ: 'typ', kontakt_nazwa: 'osoba kontaktowa', kontakt_email: 'e-mail osoby kontaktowej',
  informatyk_nazwa: 'informatyk', informatyk_email: 'e-mail informatyka', stanowiska: 'stanowiska', jednostka: 'jednostka',
  rodzaj: 'stan licencji', wazna_od: 'ważna od', wazna_do: 'ważna do', umowa_data: 'umowa podpisana',
  pokaz_od: 'dostęp pokazowy od', listy: 'listy', zablokowana: 'zablokowana', powod: 'powód', stan: 'stan', rola: 'rola',
  role: 'role', wysylka: 'wysyłka', zmieniono: 'zmieniono', numer: 'numer', zrodlo: 'źródło', oznaczenie: 'oznaczenie',
  tresc: 'tekst przepisu', od: 'od', do: 'do', zmienione_punkty: 'zmienione punkty', obowiazuje_od: 'obowiązuje od',
  wlasny_szkic: 'własny szkic', uzasadnienie: 'uzasadnienie', tekst_skrot: 'skrót tekstu', oczekiwane: 'oczekiwane wyniki',
  wlasne_szkice: 'autor może zatwierdzić własny szkic', liczba: 'liczba zapisów',
};

const WARTOSCI: Record<string, string> = {
  ...TYPY, ...ROLE_OSOB, ...ROLE_ISKT,
  szkic: 'Szkic', pokazowa: 'Próbna', aktywna: 'Aktywna', zaproszona: 'Zaproszona', cofnieta: 'Cofnięta', usunieta: 'Usunięta',
  czeka: 'czeka', wyslane: 'wysłane', blad: 'nie wyszła', imie_nazwisko: 'imię i nazwisko',
};

/** Pola z dowolnym tekstem pokazujemy dosłownie, bez zamiany na etykiety. */
const DOSLOWNE = [
  'nazwa', 'jednostka', 'powod', 'kontakt_nazwa', 'informatyk_nazwa', 'numer', 'oznaczenie', 'tresc', 'zmienione_punkty',
  'uzasadnienie',
];

type Nazwy = Record<string, string>;

function wartosc(pole: string, w: unknown, listy: Nazwy): string {
  if (w === null || w === undefined || w === '') return 'brak';
  if (typeof w === 'boolean') return w ? 'tak' : 'nie';
  if (Array.isArray(w)) return w.length ? w.map((x) => wartosc(pole, x, listy)).join(', ') : 'brak';
  if (typeof w === 'object') return Object.entries(w).map(([k, x]) => `${k} (${String(x)})`).join(', ');
  const tekst = String(w);
  if (DOSLOWNE.includes(pole)) return tekst;
  if (pole === 'listy') return listy[tekst] ?? tekst;
  return /^\d{4}-\d\d-\d\d$/.test(tekst) ? data(tekst) : (WARTOSCI[tekst] ?? tekst);
}

type Wartosci = Record<string, unknown> | null;

/** Pola, których wartość się zmieniła, albo wszystkie pola nowego wpisu. `listy`: nazwy list z bazy. */
export function zmiany(przed: Wartosci, po: Wartosci, listy: Nazwy = {}): string[] {
  const pola = [...new Set([...Object.keys(przed ?? {}), ...Object.keys(po ?? {})])].filter((p) => p in POLA);
  return pola.flatMap((p) => {
    const nowa = wartosc(p, po?.[p], listy);
    if (!przed) return po?.[p] === null ? [] : [`${POLA[p]}: ${nowa}`];
    const stara = wartosc(p, przed[p], listy);
    return stara === nowa ? [] : [`${POLA[p]}: ${stara} → ${nowa}`];
  });
}

const czas = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Europe/Warsaw' });

export function Dziennik() {
  const [parametry, ustawParametry] = useSearchParams();
  const { dane, blad, odswiez } = useDane<StronaDziennika>(`/api/admin/dziennik?${parametry}`);
  // Bez nazw dziennik też jest czytelny: pokazuje wtedy identyfikatory list.
  const { dane: listy } = useDane<NazwaListy[]>('/api/admin/listy');
  const nazwy = Object.fromEntries((listy ?? []).map((l) => [l.id, l.nazwa]));
  const { dane: klienci } = useDane<OrganizacjaNaLiscie[]>('/api/admin/organizacje');
  const wybrana = parametry.get('organizacja') ?? '';
  const starsze = new URLSearchParams(parametry);
  if (dane?.dalej) starsze.set('przed', dane.dalej);
  const najnowsze = new URLSearchParams(parametry);
  najnowsze.delete('przed');
  return (
    <>
      <div className="naglowek">
        <h1>Dziennik</h1>
        <Wybor
          etykieta={DZIENNIK.organizacja}
          value={wybrana}
          // Od najnowszych wpisów: miejsce w dzienniku innej organizacji nic tu nie znaczy.
          onChange={(e) => ustawParametry(e.target.value ? { organizacja: e.target.value } : {})}
        >
          <option value="">{DZIENNIK.wszystkie}</option>
          {wybrana && !klienci?.some((k) => k.id === wybrana) && <option value={wybrana}>{DZIENNIK.bezNazwy}</option>}
          {klienci?.map((k) => <option key={k.id} value={k.id}>{k.nazwa}</option>)}
        </Wybor>
      </div>
      <p>{DZIENNIK.opis}</p>
      {dane && <BladOdswiezenia blad={blad} ponow={() => void odswiez()} />}
      {!dane ? (
        <Ladowanie blad={blad} ponow={() => void odswiez()} />
      ) : dane.wpisy.length === 0 ? (
        <p>Nie ma jeszcze wpisów.</p>
      ) : (
        <Tabela opis="Dziennik" naglowki={DZIENNIK.kolumny}>
          {dane.wpisy.map((w) => (
            <tr key={w.id}>
              <th scope="row" className="chwila">{czas.format(new Date(w.kiedy))}</th>
              <td>{w.kto ?? 'konto usunięte'}</td>
              <td>{ZDARZENIA[w.zdarzenie] ?? w.zdarzenie}</td>
              <td>{[...new Set([w.organizacja, w.obiekt])].filter(Boolean).join(', ')}</td>
              <td>
                <ul>{zmiany(w.przed, w.po, nazwy).map((z) => <li key={z}>{z}</li>)}</ul>
              </td>
            </tr>
          ))}
        </Tabela>
      )}
      <p className="przyciski">
        {parametry.has('przed') && <Link to={`/dziennik?${najnowsze}`}>Najnowsze wpisy</Link>}
        {dane?.dalej && <Link to={`/dziennik?${starsze}`}>Starsze wpisy</Link>}
      </p>
    </>
  );
}
