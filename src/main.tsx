import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Suppress benign Vite HMR websocket errors in this environment
// This helps keep the console clean in the AI Studio preview.
window.addEventListener('error', (event) => {
  if (event.message?.includes('[vite] failed to connect to websocket')) {
    event.preventDefault();
  }
});

window.addEventListener('unhandledrejection', (event) => {
  if (event.reason && (
    (event.reason.message && event.reason.message.includes('WebSocket closed without opened')) ||
    (event.reason.message && event.reason.message.includes('[vite] failed to connect to websocket'))
  )) {
    event.preventDefault();
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
