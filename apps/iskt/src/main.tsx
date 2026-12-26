import { uruchomZgloszenia } from '@redacta/kontrakt/zgloszenia';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App.tsx';
import './style.css';

void uruchomZgloszenia(__SENTRY_DSN__);

createRoot(document.getElementById('aplikacja')!).render(
  <StrictMode>
    <BrowserRouter basename="/iskt">
      <App />
    </BrowserRouter>
  </StrictMode>,
);
