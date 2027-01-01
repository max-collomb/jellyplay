import type { BrowserWindow, Screen } from 'electron';

export function setupCouchMode(window: BrowserWindow, screen: Screen): void {
  const contents = window.webContents;
  let previousZoom: number | undefined;

  window.on('leave-full-screen', () => {
    if (previousZoom !== undefined) {
      contents.setZoomFactor(previousZoom);
      previousZoom = undefined;
    }
  });

  contents.on('before-input-event', (event, input) => {
    if (input.key !== 'F11' && input.code !== 'F11') return;
    event.preventDefault();
    if (input.type !== 'keyDown' || input.isAutoRepeat) return;

    if (window.isFullScreen()) {
      window.setFullScreen(false);
      return;
    }

    // Electron exprime la taille en pixels logiques, même sur un écran 4K.
    const { size, scaleFactor } = screen.getDisplayMatching(window.getBounds());
    if (Math.round(size.width * scaleFactor) === 3840 && Math.round(size.height * scaleFactor) === 2160) {
      previousZoom = contents.getZoomFactor();
      contents.setZoomFactor(2);
    }
    window.setFullScreen(true);
  });
}
