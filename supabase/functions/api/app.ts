import { Hono } from 'hono';

/** Całe API. Kolejne zadania dodają trasy przez `api.route('/nazwa', trasy)`. */
export function utworzApi() {
  const api = new Hono().basePath('/api');

  api.get('/health', (c) => c.json({ status: 'ok', usluga: 'redacta-api' }));

  api.notFound((c) => c.json({ kod: 'nie_znaleziono' }, 404));

  api.onError((blad, c) => {
    const id = crypto.randomUUID();
    // Bez treści błędu i adresu: mogą zawierać dane osobowe albo tekst użytkownika.
    console.error(JSON.stringify({ zdarzenie: 'blad_serwera', id, rodzaj: blad.name }));
    return c.json({ kod: 'blad_serwera', id }, 500);
  });

  return api;
}
