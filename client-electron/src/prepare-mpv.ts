import { cp } from 'node:fs/promises';
import { join } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { ctx } from './context.js';
import { MpvUpdater } from './mpv-updater.js';

const resources = app.isPackaged ? process.resourcesPath : join(import.meta.dirname, '..');
const root = join(app.getPath('userData'), 'mpv');
export const configDir = join(root, 'portable-config');

/**
 * Prépare mpv avant l’ouverture de la fenêtre principale sous Windows.
 * En l’absence de lecteur fonctionnel, attend la fin de l’installation
 * et propose de réessayer après chaque échec.
 * @returns Le chemin de mpv.exe, ou null si l’utilisateur choisit de quitter.
 */
export async function prepareMpv() {
  const updater = new MpvUpdater(
    root,
    join(resources, app.isPackaged ? '7za.exe' : 'node_modules/7zip-bin/win/x64/7za.exe'),
  );
  let active: number;
  for (;;) {
    let win: BrowserWindow | undefined;
    try {
      // Copier les fichiers manquants sans écraser les réglages personnalisés.
      await cp(join(resources, 'portable-config'), configDir, { recursive: true, force: false });
      active = await updater.activate();
      if (active) break;
      win = new BrowserWindow({
        width: 440,
        height: 140,
        resizable: false,
        closable: false,
        autoHideMenuBar: true,
        title: 'Jellyplay',
      });
      await win.loadURL(
        'data:text/html;charset=utf-8,' +
          encodeURIComponent(
            '<body style="font:16px system-ui;text-align:center;padding:24px">Installation de mpv…</body>',
          ),
      );
      const window = win;
      await updater.check(0, (message) => {
        if (!window.isDestroyed())
          void window.webContents.executeJavaScript(`document.body.textContent=${JSON.stringify(message)}`);
      });
      // Seule la première installation nécessite d’activer le lecteur dès son téléchargement.
      active = await updater.activate();
      if (!active) throw new Error('Impossible de démarrer mpv.');
      break;
    } catch (error) {
      const { response } = await dialog.showMessageBox({
        type: 'error',
        title: 'Jellyplay',
        message: 'Impossible d’installer mpv',
        detail: `Le lecteur vidéo est nécessaire au fonctionnement de Jellyplay.\n\n${String(error)}`,
        buttons: ['Réessayer', 'Quitter'],
        cancelId: 1,
        defaultId: 0,
      });
      if (response === 1) return null;
    } finally {
      win?.destroy();
    }
  }

  // Sérialiser les accès à pending, y compris la recherche automatique au démarrage.
  let operation = updater.check(active).catch((error) => console.warn('Mise à jour mpv', error));
  function enqueue(action: () => Promise<void>) {
    const result = operation.then(action);
    operation = result.catch((error) => console.warn('Mise à jour mpv', error));
    return result;
  }
  ipcMain.handle('get-mpv-info', async () => {
    await operation;
    return { active, pending: await updater.pendingVersion(active) };
  });
  ipcMain.handle('check-for-mpv-updates', () => enqueue(() => updater.check(active, undefined, true)));
  ipcMain.handle('apply-mpv-update', () =>
    enqueue(async () => {
      if (ctx.mpvBusy) throw new Error('MPV_PLAYING');
      ctx.mpvBusy = 'updating';
      try {
        const expected = await updater.pendingVersion(active);
        if (!expected) throw new Error('Mise à jour MPV indisponible');
        const installed = await updater.activate();
        if (installed !== expected) throw new Error('Échec de l’activation de MPV');
        active = installed;
      } finally {
        ctx.mpvBusy = undefined;
      }
    }),
  );
  return updater.executable;
}
