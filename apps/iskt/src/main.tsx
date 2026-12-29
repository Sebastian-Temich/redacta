import { uruchomZgloszenia } from '@redacta/kontrakt/zgloszenia';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { App } from './App.tsx';
import './style.css';

void uruchomZgloszenia(__SENTRY_DSN__);

// Router z danymi, bo tylko on umie zatrzymać przejście przy niezapisanych zmianach. Strony są w App.
// Puste errorElement: po błędzie renderowania osoba nie widzi angielskiego ekranu routera z treścią wyjątku.
const router = createBrowserRouter([{ path: '*', element: <App />, errorElement: <></> }], { basename: '/iskt' });

createRoot(document.getElementById('aplikacja')!).render(
  <StrictMode>
    {/* Router łapie błędy renderowania, więc oddajemy je przeglądarce, skąd biorą je zgłoszenia. */}
    <RouterProvider router={router} onError={(blad) => reportError(blad)} />
  </StrictMode>,
);
