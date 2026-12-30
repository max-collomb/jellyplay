import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './app';

import 'bootstrap/dist/css/bootstrap.min.css';
import './style.css';

declare global {
  interface Window {
    _customSchemesSupported?: boolean;
    _mpvSchemeSupported?: boolean;
    _positions: { [key: string]: number };
    _setPosition: (position: number) => void;
    _exited: () => void;
    _playerAlreadyRunning: () => void;
    electronAPI: {
      checkForUpdates: () => void;
      getClientInfo?: () => Promise<{ version: string; published?: string }>;
      getMpvInfo?: () => Promise<{ active: number; pending: number }>;
      checkForMpvUpdates?: () => Promise<void>;
      applyMpvUpdate?: () => Promise<void>;
    };
  }
}
window._positions = {};

window._exited = () => {};

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root');
const root = createRoot(container);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
