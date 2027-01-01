import assert from 'node:assert/strict';
import test from 'node:test';
import { score } from '../src/spatial.ts';

const box = (left, top) => ({ left, top, width: 90, height: 90 });
const origin = box(0, 0);
for (const [key, x, y] of [
  ['ArrowLeft', -100, 0],
  ['ArrowRight', 100, 0],
  ['ArrowUp', 0, -100],
  ['ArrowDown', 0, 100],
]) {
  test(key, () => {
    const next = score(origin, box(x, y), key);
    assert.equal(next, 100);
    assert.equal(score(origin, box(-x, -y), key), Infinity);
    assert.equal(score(origin, origin, key), Infinity);
    assert.ok(next < score(origin, box(x * 2, y * 2), key));
    assert.ok(next < score(origin, box(x + y, y - x), key));
  });
}
