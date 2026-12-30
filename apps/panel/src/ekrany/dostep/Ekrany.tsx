import type { Uprawnienia } from '@redacta/kontrakt';
import { Button } from '@fluentui/react-components';
import { useState, type ReactNode } from 'react';
import { Akcje, Alert, Naglowek, Przycisk, trescBledu, useCzynnosc } from '../../komponenty.tsx';
import { useSesja } from '../../sesja/kontekst.ts';
import { data, TEKSTY, wiadomoscDoIskt } from '../../teksty.ts';

export const Sprawdzanie = () => <p role="status">{TEKSTY.sprawdzanie}</p>;

export const StaryWord = () => (
  <div className="ekran">
    <Naglowek>Za stary Word</Naglowek>
    <p>{TEKSTY.staryWord}</p>
  </div>
);

/** Przycisk z gotową wiadomością do ISKT w programie pocztowym użytkownika. */
export function Napisz({ temat, tresc, children }: { temat: string; tresc: string; children: string }) {
  const [otwarto, ustawOtwarto] = useState(false);
  return (
    <>
      <p role="status">{otwarto && 'Otworzyliśmy nową wiadomość w Twojej poczcie.'}</p>
      <Button
        as="a"
        appearance="primary"
        href={wiadomoscDoIskt(temat, tresc)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => ustawOtwarto(true)}
      >
        {children}
      </Button>
    </>
  );
}

/**
 * Pasek z „Sprawdź ponownie” i „Wyloguj”. `bezZmian`: co powiedzieć, gdy serwer odpowiedział tak samo.
 * `children`: główny przycisk; bez niego głównym jest „Sprawdź ponownie”.
 */
function Czynnosci({ bezZmian, children }: { bezZmian?: string; children?: ReactNode }) {
  const { sesja } = useSesja();
  const [sprawdzono, ustawSprawdzono] = useState(false);
  const { trwa, blad, wykonaj } = useCzynnosc();
  return (
    <Akcje>
      <p role="status">{sprawdzono && bezZmian}</p>
      <Alert>{blad === undefined ? null : trescBledu(blad)}</Alert>
      {children}
      <Przycisk
        appearance={children ? 'secondary' : 'primary'}
        trwa={trwa}
        onClick={() => {
          ustawSprawdzono(false);
          void wykonaj(async () => {
            await sesja.sprawdz();
            ustawSprawdzono(true);
          });
        }}
      >
        Sprawdź ponownie
      </Przycisk>
      <Przycisk
        appearance="subtle"
        className="tekstowy"
        trwa={trwa}
        onClick={() => {
          ustawSprawdzono(false);
          void wykonaj(sesja.wyloguj);
        }}
      >
        Wyloguj
      </Przycisk>
    </Akcje>
  );
}

export function Czeka({ email, zPamieci }: { email: string; zPamieci: boolean }) {
  return (
    <div className="ekran">
      <Naglowek>Konto czeka na dostęp</Naglowek>
      <p>Konto {email} działa, ale nie jest jeszcze przypisane do licencji organizacji.</p>
      <section className="ramka" aria-labelledby="co-zrobic">
        <h2 id="co-zrobic">Co zrobić</h2>
        <p>
          Wyślij prośbę do ISKT. Dostęp nadamy po potwierdzeniu z osobą, która w Twojej organizacji odpowiada za
          Redactę. Potem wybierz „Sprawdź ponownie”.
        </p>
      </section>
      <Czynnosci bezZmian={zPamieci ? TEKSTY.polaczenie : 'Dostęp nie został jeszcze nadany.'}>
        <Napisz temat="Prośba o dostęp do Redacty" tresc={`Proszę o dostęp do Redacty dla konta ${email}.`}>
          Poproś o dostęp
        </Napisz>
      </Czynnosci>
    </div>
  );
}

/** Dostęp cofnięty osobie albo zablokowany organizacji (W-03/K4). */
export const Blokada = () => (
  <div className="ekran">
    <Naglowek>Dostęp wstrzymany</Naglowek>
    <p>{TEKSTY.wstrzymany}</p>
    <Czynnosci />
  </div>
);

export function Wygasla({ uprawnienia, pokazBraki }: { uprawnienia: Uprawnienia; pokazBraki: () => void }) {
  const { wazna_do, organizacja } = uprawnienia;
  return (
    <div className="ekran">
      <Naglowek>Licencja wygasła{wazna_do && ` ${data(wazna_do)}`}</Naglowek>
      <p>Twoje dokumenty i zapisane raporty zostają bez zmian.</p>
      <section aria-labelledby="co-mozesz">
        <h2 id="co-mozesz">Co możesz zrobić?</h2>
        <p>Napisz do ISKT. Po odnowieniu dostęp wróci bez ponownej instalacji.</p>
      </section>
      <Akcje>
        <Napisz temat="Odnowienie licencji Redacty" tresc={`Proszę o kontakt w sprawie odnowienia licencji: ${organizacja ?? ''}.`}>
          Napisz w sprawie odnowienia
        </Napisz>
        <Button onClick={pokazBraki}>Pokaż same braki</Button>
      </Akcje>
    </div>
  );
}

function BrakPolaczenia({ naglowek, tresc, ponow }: { naglowek: string; tresc: string; ponow: () => Promise<void> }) {
  const { trwa, wykonaj } = useCzynnosc();
  return (
    <div className="ekran">
      <Naglowek>{naglowek}</Naglowek>
      <Alert>{tresc}</Alert>
      <Akcje>
        <Przycisk appearance="primary" trwa={trwa} wTrakcie={TEKSTY.sprawdzanie} onClick={() => void wykonaj(ponow)}>
          Spróbuj ponownie
        </Przycisk>
      </Akcje>
    </div>
  );
}

/** Serwer nie odpowiada, a panel nie ma odpowiedzi z ostatnich 24 godzin. */
export function Awaria() {
  const { sesja } = useSesja();
  const naglowek = navigator.onLine ? TEKSTY.brakPolaczenia : TEKSTY.brakInternetu;
  return <BrakPolaczenia naglowek={naglowek} tresc={TEKSTY.polaczenie} ponow={sesja.sprawdz} />;
}

/** Word nie oddał danych środowiska. Bez nich nie ma jeszcze sesji (#41). */
export const AwariaWorda = ({ ponow }: { ponow: () => Promise<void> }) => (
  <BrakPolaczenia
    naglowek="Brak połączenia z Wordem"
    tresc="Nie udało się połączyć z Wordem. Spróbuj ponownie."
    ponow={ponow}
  />
);

/** Paski widoczne na każdym ekranie za logowaniem (W-04). */
export function Paski({ uprawnienia, zPamieci }: { uprawnienia: Uprawnienia; zPamieci: boolean }) {
  const { sesja } = useSesja();
  const { trwa, wykonaj } = useCzynnosc();
  const { stan, pelny_dostep_do } = uprawnienia;
  return (
    <>
      <div role="status" className="paski">
        {stan === 'probna' && <p className="pasek">{TEKSTY.pokaz}</p>}
        {stan === 'zalegla_platnosc' && pelny_dostep_do && (
          <p className="pasek">Minął termin płatności. Pełny dostęp działa do {data(pelny_dostep_do)}.</p>
        )}
        {zPamieci && <p className="pasek">{TEKSTY.bezPolaczenia}</p>}
      </div>
      {zPamieci && (
        <Przycisk size="small" className="ponow" trwa={trwa} wTrakcie={TEKSTY.sprawdzanie} onClick={() => void wykonaj(sesja.sprawdz)}>
          Spróbuj ponownie
        </Przycisk>
      )}
    </>
  );
}
