import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConnectionManager } from '../dist/connection-manager.js';
import { broadcast, mac, packet, parseNeighbors, WakeOnLan } from '../dist/wake-on-lan.js';

test('magic packet', () => {
  const bytes = packet('02-ab-cd-ef-12-34');
  assert.equal(bytes.length, 102);
  assert.equal(bytes.toString('hex'), `ffffffffffff${'02abcdef1234'.repeat(16)}`);
  assert.throws(() => packet('bad'));
  assert.equal(mac('ff:ff:ff:ff:ff:ff'), undefined);
});
test('broadcast', () => {
  assert.equal(broadcast('192.168.1.3', '255.255.254.0', '192.168.0.99'), '192.168.1.255');
  assert.equal(broadcast('192.168.1.3', '255.255.255.0', '192.168.0.99'), undefined);
});
test('neighbor cache', () => {
  for (const [win, line] of [
    [true, '02-AB-CD-EF-12-34 Reachable'],
    [false, 'lladdr 02:ab:cd:ef:12:34 STALE'],
  ]) {
    assert.equal(parseNeighbors(`192.168.0.99 ${line}`, win).get('192.168.0.99'), '02:AB:CD:EF:12:34');
  }
  assert.equal(parseNeighbors('192.168.0.99 FAILED', false).size, 0);
});
test('connection priority and HTTP errors', async (t) => {
  const manager = new ConnectionManager('local', 'remote');
  const statuses = [401, 502, 200, 503, 504];
  t.mock.method(globalThis, 'fetch', async () => ({ status: statuses.shift() }));
  for (const expected of ['local', 'remote', null]) assert.equal(await manager.getOptimalServerUrl(), expected);
});

test('learn only valid entries and reject changed gateway', async () => {
  const store = new Map();
  const ip = '192.168.0.99';
  const network = { name: 'test', address: '192.168.0.10' };
  const cache = { neighbors: new Map(), gateway: '02:10:20:30:40:50' };
  const wol = new WakeOnLan(ip, store, async () => cache);
  wol.network = () => network;
  assert.equal(await wol.status(), 'unknown');
  cache.neighbors.set(ip, '02:10:20:30:40:51');
  await wol.learn();
  cache.neighbors.clear();
  await wol.learn();
  assert.equal(await wol.status(), network);
  cache.gateway = '02:10:20:30:40:52';
  assert.equal(await wol.status(), 'remote');
  await assert.rejects(wol.wake());
});
