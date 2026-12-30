import { zlozWiadomosc, type Wiadomosc } from '../poczta.ts';

/** Wiadomość po przypisaniu osoby z „Oczekujących” do organizacji (W-23). */
export const wiadomoscODostepie = (w: { email: string; organizacja: string; adresAplikacji: string }): Wiadomosc =>
  zlozWiadomosc({
    do: w.email,
    temat: 'Masz dostęp do Redacty',
    akapity: [
      `${w.organizacja} daje Ci dostęp do Redacty.`,
      'Zaloguj się w panelu Redacta w Wordzie tym adresem e-mail i swoim hasłem.',
    ],
    odnosniki: [{ adres: `${w.adresAplikacji}/konto`, tekst: 'Otwórz swoje konto' }],
  });
