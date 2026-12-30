import { Hono } from 'hono';
import { BladApi } from './bledy.ts';
import type { Srodowisko, Zaleznosci } from './srodowisko.ts';
import { trasyAdmina } from './trasy/admin.ts';
import { trasyDostepu } from './trasy/dostep.ts';
import { trasyKonta } from './trasy/konto.ts';
import { trasyList } from './trasy/listy.ts';
import { trasyOczekujacych } from './trasy/oczekujace.ts';
import { trasyRedakcji } from './trasy/redakcja.ts';
import { trasySesji } from './trasy/sesja.ts';
import { trasySprawdzen, trasyWzorow } from './trasy/sprawdzenia.ts';
import { trasyUprawnien } from './trasy/uprawnienia.ts';
import { trasyUrzadzen } from './trasy/urzadzenia.ts';
import { trasyListyZapisow, trasyZapisow } from './trasy/zapisy.ts';

/** Całe API. Kolejne zadania dodają trasy przez `api.route('/nazwa', trasy)`. */
export function utworzApi(z: Zaleznosci) {
  const api = new Hono<Srodowisko>().basePath('/api');

  api.use('*', async (c, next) => {
    c.set('id', crypto.randomUUID());
    await next();
    // Odpowiedzi zależą od sesji, więc nie mogą zostać w pamięci przeglądarki ani pośrednika.
    c.header('cache-control', 'no-store');
  });

  api.get('/health', (c) => c.json({ status: 'ok', usluga: 'redacta-api' }));

  api.route('/sesja', trasySesji(z));
  api.route('/uprawnienia', trasyUprawnien(z));
  api.route('/listy', trasyList(z));
  api.route('/sprawdzenia', trasySprawdzen(z));
  api.route('/wzory', trasyWzorow(z));
  api.route('/konto', trasyKonta(z));
  api.route('/urzadzenia', trasyUrzadzen(z));
  api.route('/dostep', trasyDostepu(z));
  api.route('/zapisy', trasyZapisow(z));
  api.route('/admin', trasyAdmina(z));
  // Po trasyAdmina: jej kontrola roli i drugiego składnika obejmuje wszystko pod /admin.
  api.route('/admin/oczekujace', trasyOczekujacych(z));
  api.route('/admin', trasyListyZapisow(z));
  api.route('/redakcja', trasyRedakcji(z));

  api.notFound((c) => c.json({ kod: 'nie_znaleziono' }, 404));

  api.onError((blad, c) => {
    if (blad instanceof BladApi) return c.json(blad.tresc, blad.status);
    const id = c.get('id');
    // Bez treści błędu i adresu: mogą zawierać dane osobowe albo tekst użytkownika. Kod (np. SQLSTATE) i wiersze
    // stosu takich danych nie mają.
    const { code } = blad as { code?: unknown };
    const kod = typeof code === 'string' && /^\w{1,40}$/.test(code) ? code : undefined;
    const miejsce = blad.stack?.split('\n').filter((w) => /^\s+at .+:\d+:\d+\)?$/.test(w)).slice(0, 4).map((w) => w.trim());
    console.error(JSON.stringify({ zdarzenie: 'blad_serwera', id, rodzaj: blad.name, kod, miejsce }));
    return c.json({ kod: 'blad_serwera', id }, 500);
  });

  return api;
}
