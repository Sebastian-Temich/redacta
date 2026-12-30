import { zlozWiadomosc, type Wiadomosc } from '../poczta.ts';

interface Adresat {
  email: string;
  adresAplikacji: string;
  /** Identyfikator zapisu i jego token wypisania. */
  id: string;
  wypisanie: string;
}

// Tokeny po „#” nie trafiają do logów serwera, tak jak w zaproszeniach.
const wypisz = ({ adresAplikacji, id, wypisanie }: Adresat) => ({
  adres: `${adresAplikacji}/zapis/wypisz#id=${id}&token=${wypisanie}`,
  tekst: 'Wypisz się',
});

/** Po wysłaniu formularza (W-24, krok 3). */
export const wiadomoscZPotwierdzeniem = (w: Adresat & { potwierdzenie: string }): Wiadomosc =>
  zlozWiadomosc({
    do: w.email,
    temat: 'Potwierdź zapis na listę oczekujących',
    akapity: [
      'Ktoś zapisał ten adres na listę oczekujących na start Redacty.',
      'Jeśli to Ty, otwórz link i wybierz „Potwierdź zapis”. Link działa 7 dni.',
      'Jeśli to nie Ty, zignoruj tę wiadomość. Bez potwierdzenia usuniemy adres po 7 dniach.',
    ],
    odnosniki: [
      { adres: `${w.adresAplikacji}/zapis/potwierdz#token=${w.potwierdzenie}`, tekst: 'Potwierdź zapis' },
      wypisz(w),
    ],
  });

/** Formularz z adresem, który jest już na liście. Strona tego nie mówi (R2), więc wie o tym tylko właściciel adresu. */
export const wiadomoscJuzNaLiscie = (w: Adresat): Wiadomosc =>
  zlozWiadomosc({
    do: w.email,
    temat: 'Jesteś już na liście',
    akapity: [
      'Ktoś ponownie zapisał ten adres na listę oczekujących na start Redacty. Nic się nie zmieniło.',
      'Napiszemy, gdy Redacta będzie gotowa.',
    ],
    odnosniki: [wypisz(w)],
  });

/** „Powiadom mnie” z konta albo z Worda. */
export const wiadomoscNaLiscie = (w: Adresat): Wiadomosc =>
  zlozWiadomosc({
    do: w.email,
    temat: 'Jesteś na liście',
    akapity: [
      'Napiszemy, gdy Redacta będzie gotowa.',
      'Możesz się wypisać w każdej chwili, także po usunięciu konta.',
    ],
    odnosniki: [wypisz(w)],
  });
