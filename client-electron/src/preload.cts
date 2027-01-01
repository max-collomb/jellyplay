import { contextBridge, ipcRenderer } from 'electron';
import type { ElectronAPI } from './types.js';

// Expose les API au processus de rendu
contextBridge.exposeInMainWorld('electronAPI', {
  submitAuth: (config: { username: string; password: string }) => ipcRenderer.send('submit-auth', config),
  getAuth: () => ipcRenderer.invoke('get-auth'),
  getPendingVersion: () => {
    return ipcRenderer.invoke('get-pending-version');
  },
  checkForUpdates: () => {
    ipcRenderer.invoke('check-for-updates');
  },
  getClientInfo: () => ipcRenderer.invoke('get-client-info'),
  ...(process.platform === 'win32' && {
    getMpvInfo: () => ipcRenderer.invoke('get-mpv-info'),
    checkForMpvUpdates: () => ipcRenderer.invoke('check-for-mpv-updates'),
    applyMpvUpdate: () => ipcRenderer.invoke('apply-mpv-update'),
  }),
  updateAndRestart: () => {
    ipcRenderer.invoke('update-and-restart');
  },
} as ElectronAPI);

// Expose _customSchemesSupported au processus de rendu
contextBridge.exposeInMainWorld('_customSchemesSupported', true);

// Déclarer le type global pour TypeScript
declare global {
  interface Window {
    electronAPI: ElectronAPI;
    _customSchemesSupported: boolean;
    _setPosition: (position: number) => void;
  }
}
if (globalThis.location.protocol === 'file:' && globalThis.location.pathname.endsWith('/offline.html')) {
  contextBridge.exposeInMainWorld('nas', { action: (name: string) => ipcRenderer.invoke('nas-action', name) });
}
