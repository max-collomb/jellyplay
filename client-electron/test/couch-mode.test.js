import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import { setupCouchMode } from '../dist/couch-mode.js';

function fixture(width, height, scaleFactor = 1) {
  const contents = Object.assign(new EventEmitter(), {
    zoom: 1.25,
    getZoomFactor: () => contents.zoom,
    setZoomFactor: (value) => {
      contents.zoom = value;
    },
  });
  const window = Object.assign(new EventEmitter(), {
    webContents: contents,
    full: false,
    getBounds: () => ({ x: 2000, y: 0, width: 800, height: 600 }),
    isFullScreen: () => window.full,
    setFullScreen: (value) => {
      window.full = value;
      if (!value) window.emit('leave-full-screen');
    },
  });
  setupCouchMode(window, {
    getDisplayMatching: (bounds) => {
      assert.deepEqual(bounds, window.getBounds());
      return { size: { width, height }, scaleFactor };
    },
  });
  const input = (overrides = {}) => {
    let prevented = false;
    const event = {
      preventDefault() {
        prevented = true;
      },
    };
    contents.emit('before-input-event', event, { key: 'F11', type: 'keyDown', ...overrides });
    return prevented;
  };
  return { window, contents, input };
}

for (const scale of [1, 1.25, 1.5]) {
  test(`4K avec facteur système ${scale} et restauration du zoom`, () => {
    const { window, contents, input } = fixture(3840 / scale, 2160 / scale, scale);
    assert.ok(input());
    assert.equal(window.full, true);
    assert.equal(contents.zoom, 2);
    input({ isAutoRepeat: true });
    assert.equal(window.full, true);
    input({ type: 'keyUp' });
    assert.equal(window.full, true);
    input();
    assert.equal(window.full, false);
    assert.equal(contents.zoom, 1.25);
  });
}

test('F11 par key ou code, sans zoom hors 4K', () => {
  for (const width of [1920, 2560]) {
    const { window, contents, input } = fixture(width, (width * 9) / 16);
    assert.equal(input({ key: 'F12' }), false);
    assert.ok(input());
    assert.equal(window.full, true);
    assert.equal(contents.zoom, 1.25);
    assert.ok(input({ key: 'Unidentified', code: 'F11' }));
    assert.equal(window.full, false);
  }
});
