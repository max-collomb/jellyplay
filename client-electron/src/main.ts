import axios from 'axios';
import { app, ipcMain } from 'electron';
import { loadAuthConfig } from './auth.js';
import { checkForUpdates, getPendingVersion, setupAutoUpdater, updateAndRestart } from './auto-updater.js';
import { setupBasicAuthHeaders } from './basic-auth-headers.js';
import { setupCode401Handler } from './code-401-handler.js';
import { setupConnection } from './connection.js';
import { ConnectionManager } from './connection-manager.js';
import { ctx } from './context.js';
import { setupDownloadHandler } from './download-handler.js';
import { setupFrameHandler } from './frame-handler.js';
import { createWindow } from './main-window.js';
import { prepareMpv } from './prepare-mpv.js';
import { setupProtocolsHandler } from './protocols-handler.js';
import { setupWindowStatePersistence } from './window-state-persistence.js';

ipcMain.handle('get-auth', () => ctx.auth);
let publication: Promise<string | undefined> | undefined;
ipcMain.handle('get-client-info', async () => {
  const version = app.getVersion();
  publication ??= axios
    .get(`https://api.github.com/repos/max-collomb/jellyplay/releases/tags/v${version}`, { timeout: 5000 })
    .then(({ data }) => data.published_at as string)
    .catch(() => undefined);
  return { version, published: await publication };
});
ipcMain.handle('check-for-updates', checkForUpdates);
ipcMain.handle('get-pending-version', getPendingVersion);
ipcMain.handle('update-and-restart', updateAndRestart);

const urls = [
  'http://127.0.0.1:3000/*',
  'http://192.168.0.99:3000/*',
  'http://nas.colors.ovh:3000/*',
  'https://jellyplay.synology.me:37230/*',
];
const local = 'http://192.168.0.99:3000/frontend/';
const remote = 'https://jellyplay.synology.me:37230/frontend/';
const connectionManager = new ConnectionManager(local, remote);
if (process.platform === 'win32') {
  if (!app.requestSingleInstanceLock()) app.exit();
  ctx.mpvIpcSocket = '\\\\.\\pipe\\mpvsocket';
} else {
  // Linux : on utilise le mpv installé sur la machine
  ctx.mpvPath = 'mpv';
  ctx.mpvIpcSocket = '/tmp/mpvsocket';
}

// Créer la fenêtre principale lorsque Electron est prêt
app.whenReady().then(async () => {
  if (process.platform === 'win32') {
    const installing = () => {};
    app.on('window-all-closed', installing);
    const executable = await prepareMpv();
    app.off('window-all-closed', installing);
    if (!executable) return app.quit();
    ctx.mpvPath = executable;
  }
  // Si pas d'authentification, on quitte immédiatement
  await loadAuthConfig();
  if (!ctx.auth) return;

  const mainWindow = await createWindow();
  setupWindowStatePersistence(mainWindow);
  setupProtocolsHandler(mainWindow);
  setupDownloadHandler(mainWindow);
  setupFrameHandler(mainWindow);
  setupCode401Handler(mainWindow);
  setupAutoUpdater(mainWindow);
  setupBasicAuthHeaders(urls);

  if (app.isPackaged) await setupConnection(mainWindow, connectionManager, local, remote)();
  else void mainWindow.loadURL('http://127.0.0.1:3000/frontend/');
  if (!app.isPackaged) {
    mainWindow.title += ' - unpackaged';
    mainWindow.webContents.openDevTools();
  }
});
