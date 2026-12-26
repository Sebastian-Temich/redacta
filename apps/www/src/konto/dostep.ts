import type { DaneKonta } from '@redacta/kontrakt';

export interface WidokKonta {
  /** `czeka` to ekran „Konto czeka na dostęp”, także po cofnięciu dostępu (W-13). */
  widok: 'konto' | 'czeka';
  dostep: string;
  organizacja: string | null;
  uwaga?: string;
}

export function widokKonta({ dostep }: Pick<DaneKonta, 'dostep'>): WidokKonta {
  const organizacja = 'organizacja' in dostep ? dostep.organizacja : null;
  switch (dostep.stan) {
    case 'aktywna':
    case 'zalegla_platnosc':
      return { widok: 'konto', dostep: 'Aktywny', organizacja };
    case 'probna':
      return { widok: 'konto', dostep: 'Pokazowy', organizacja };
    case 'wygasla':
      return { widok: 'konto', dostep: 'Licencja wygasła', organizacja };
    case 'zablokowana':
      return {
        widok: 'konto',
        dostep: 'Wstrzymany',
        organizacja,
        uwaga: 'Dostęp do Redacty jest wstrzymany. Skontaktuj się z ISKT.',
      };
    case 'czeka':
    case 'cofniety':
      return { widok: 'czeka', dostep: 'Brak', organizacja: null };
  }
}

/** Prośba o dostęp to gotowa wiadomość do ISKT, a nie zapis w systemie (W-03 R3). */
export const wiadomoscDoIskt = (adres: string, temat: string, tresc = '') =>
  `mailto:${adres}?subject=${encodeURIComponent(temat)}${tresc ? `&body=${encodeURIComponent(tresc)}` : ''}`;
