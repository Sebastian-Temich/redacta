import { utworzApi } from './app.ts';

// Typy Deno nie są zainstalowane, a z całego API środowiska potrzebna jest jedna funkcja.
declare const Deno: { serve(obsluga: (zadanie: Request) => Response | Promise<Response>): void };

const api = utworzApi();
Deno.serve((zadanie) => api.fetch(zadanie));
