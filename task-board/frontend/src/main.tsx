import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import './styles/variables.css';
import { App } from './app/App';

const PRELOAD_RELOAD_KEY = 'taskboard-vite-preload-reload-at';

window.addEventListener('vite:preloadError', (event) => {
  const lastReloadAt = Number(sessionStorage.getItem(PRELOAD_RELOAD_KEY));
  if (Date.now() - lastReloadAt < 30_000) return;

  event.preventDefault();
  sessionStorage.setItem(PRELOAD_RELOAD_KEY, String(Date.now()));
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
