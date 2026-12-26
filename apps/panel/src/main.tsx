import { uruchomZgloszenia } from '@redacta/kontrakt/zgloszenia';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './style.css';
import { zglosGotowosc } from './word/gotowosc.ts';

void uruchomZgloszenia(__SENTRY_DSN__);
void zglosGotowosc();

createRoot(document.getElementById('aplikacja')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
