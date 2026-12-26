import type { StronaDziennika } from '@redacta/kontrakt';
import { Link, useSearchParams } from 'react-router';
import { Ladowanie, Tabela, useDane } from '../komponenty.tsx';
import { data, LISTY, ROLE_ISKT, ROLE_OSOB, TYPY } from '../komunikaty.ts';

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
};

const POLA: Record<string, string> = {
  nazwa: 'nazwa', nip: 'NIP', typ: 'typ', kontakt_nazwa: 'osoba kontaktowa', kontakt_email: 'e-mail osoby kontaktowej',
  informatyk_nazwa: 'informatyk', informatyk_email: 'e-mail informatyka', stanowiska: 'stanowiska', jednostka: 'jednostka',
  rodzaj: 'stan licencji', wazna_od: 'ważna od', wazna_do: 'ważna do', umowa_data: 'umowa podpisana',
  pokaz_od: 'dostęp pokazowy od', listy: 'listy', zablokowana: 'zablokowana', powod: 'powód', stan: 'stan', rola: 'rola',
  role: 'role', wysylka: 'wysyłka', zmieniono: 'zmieniono',
};

const WARTOSCI: Record<string, string> = {
  ...TYPY, ...ROLE_OSOB, ...ROLE_ISKT, ...LISTY,
  szkic: 'Szkic', pokazowa: 'Próbna', aktywna: 'Aktywna', zaproszona: 'Zaproszona', cofnieta: 'Cofnięta', usunieta: 'Usunięta',
  czeka: 'czeka', wyslane: 'wysłane', blad: 'nie wyszła', imie_nazwisko: 'imię i nazwisko',
};

/** Pola z dowolnym tekstem pokazujemy dosłownie, bez zamiany na etykiety. */
const DOSLOWNE = ['nazwa', 'jednostka', 'powod', 'kontakt_nazwa', 'informatyk_nazwa'];

function wartosc(pole: string, w: unknown): string {
  if (w === null || w === undefined || w === '') return 'brak';
  if (typeof w === 'boolean') return w ? 'tak' : 'nie';
  if (Array.isArray(w)) return w.length ? w.map((x) => wartosc(pole, x)).join(', ') : 'brak';
  const tekst = String(w);
  if (DOSLOWNE.includes(pole)) return tekst;
  return /^\d{4}-\d\d-\d\d$/.test(tekst) ? data(tekst) : (WARTOSCI[tekst] ?? tekst);
}

type Wartosci = Record<string, unknown> | null;

/** Pola, których wartość się zmieniła, albo wszystkie pola nowego wpisu. */
export function zmiany(przed: Wartosci, po: Wartosci): string[] {
  const pola = [...new Set([...Object.keys(przed ?? {}), ...Object.keys(po ?? {})])].filter((p) => p in POLA);
  return pola.flatMap((p) => {
    const nowa = wartosc(p, po?.[p]);
    if (!przed) return po?.[p] === null ? [] : [`${POLA[p]}: ${nowa}`];
    const stara = wartosc(p, przed[p]);
    return stara === nowa ? [] : [`${POLA[p]}: ${stara} → ${nowa}`];
  });
}

const czas = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Europe/Warsaw' });

export function Dziennik() {
  const [parametry] = useSearchParams();
  const { dane, blad, odswiez } = useDane<StronaDziennika>(`/api/admin/dziennik?${parametry}`);
  const starsze = new URLSearchParams(parametry);
  if (dane?.dalej) starsze.set('przed', dane.dalej);
  const najnowsze = new URLSearchParams(parametry);
  najnowsze.delete('przed');
  return (
    <>
      <h1>Dziennik</h1>
      {parametry.has('organizacja') && (
        <p>Wpisy jednej organizacji. <Link to="/dziennik">Pokaż wszystkie</Link></p>
      )}
      {!dane ? (
        <Ladowanie blad={blad} ponow={() => void odswiez()} />
      ) : dane.wpisy.length === 0 ? (
        <p>Nie ma jeszcze wpisów.</p>
      ) : (
        <Tabela opis="Dziennik" naglowki={['Kiedy', 'Kto', 'Co', 'Kogo lub czego dotyczy', 'Przed i po']}>
          {dane.wpisy.map((w) => (
            <tr key={w.id}>
              <td>{czas.format(new Date(w.kiedy))}</td>
              <td>{w.kto ?? 'konto usunięte'}</td>
              <td>{ZDARZENIA[w.zdarzenie] ?? w.zdarzenie}</td>
              <td>{[...new Set([w.organizacja, w.obiekt])].filter(Boolean).join(', ')}</td>
              <td>
                <ul>{zmiany(w.przed, w.po).map((z) => <li key={z}>{z}</li>)}</ul>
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
