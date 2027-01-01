import { execFile } from 'node:child_process';
import { createSocket } from 'node:dgram';
import { networkInterfaces } from 'node:os';
import { promisify } from 'node:util';
import type { SecureStore } from './types.js';

export function mac(input = '') {
  const value = input.trim().replaceAll('-', ':').toUpperCase();
  if (
    /^([A-F0-9]{2}:){5}[A-F0-9]{2}$/.test(value) &&
    value !== '00:00:00:00:00:00' &&
    !(Number.parseInt(value, 16) & 1)
  )
    return value;
}

export function packet(address: string) {
  const target = mac(address);
  if (!target) throw new Error('MAC invalide');
  return Buffer.from('ff'.repeat(6) + target.replaceAll(':', '').repeat(16), 'hex');
}

export function broadcast(address: string, mask: string, target: string) {
  const bytes = address.split('.').map(Number);
  const bits = mask.split('.').map(Number);
  if (target.split('.').some((part, i) => (+part & bits[i]) !== (bytes[i] & bits[i]))) return;
  return bytes.map((b, i) => b | (255 ^ bits[i])).join('.');
}

export function parseNeighbors(output: string, windows: boolean) {
  const result = new Map<string, string>();
  for (const line of output.trim().split(/\r?\n/)) {
    const [ip, field, link, state] = line.trim().split(/\s+/);
    const address = mac(windows ? field : field === 'lladdr' ? link : '');
    if (address && !['FAILED', 'INCOMPLETE', 'Unreachable', 'Incomplete'].includes(windows ? link : state))
      result.set(ip, address);
  }
  return result;
}

const run = async (file: string, ...args: string[]) =>
  (await promisify(execFile)(file, args, { timeout: 3000, windowsHide: true })).stdout;
async function inspect(name: string, address: string) {
  const win = process.platform === 'win32';
  if (win) {
    const output = await run(
      'powershell.exe',
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `
 $i=(Get-NetIPAddress -IPAddress '${address}').InterfaceIndex
 $g=Get-NetRoute -InterfaceIndex $i -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Sort-Object RouteMetric | Select-Object -First 1
 Write-Output ("gateway "+$g.NextHop)
 Get-NetNeighbor -AddressFamily IPv4 -InterfaceIndex $i | ForEach-Object { "$($_.IPAddress) $($_.LinkLayerAddress) $($_.State)" }
 `,
    );
    const neighbors = parseNeighbors(output, true);
    return { neighbors, gateway: neighbors.get(output.match(/^gateway ([\d.]+)/)?.[1]) };
  }
  const [routes, output] = await Promise.all([
    run('ip', '-4', 'route', 'show', 'default', 'dev', name).catch(() => ''),
    run('ip', '-4', 'neigh', 'show', 'dev', name),
  ]);
  const neighbors = parseNeighbors(output, false);
  return { neighbors, gateway: neighbors.get(routes.match(/via ([\d.]+)/)?.[1]) };
}

export class WakeOnLan {
  constructor(
    private ip: string,
    private store: SecureStore,
    private inspectNetwork = inspect,
  ) {}
  private network() {
    for (const [name, entries] of Object.entries(networkInterfaces())) {
      for (const entry of entries) {
        if (entry.internal || entry.family !== 'IPv4') continue;
        const destination = broadcast(entry.address, entry.netmask, this.ip);
        if (destination) return { destination, name, address: entry.address };
      }
    }
  }
  async learn() {
    const net = this.network();
    if (!net) return;
    const { neighbors, gateway } = await this.inspectNetwork(net.name, net.address);
    const nas = neighbors.get(this.ip);
    if (!nas || nas === gateway) return;
    if (nas !== this.store.get('nasMacAddress')) this.store.set('nasMacAddress', nas);
    if (gateway && gateway !== this.store.get('gatewayMacAddress')) this.store.set('gatewayMacAddress', gateway);
  }
  async status() {
    const net = this.network();
    if (!net) return 'remote';
    const known = this.store.get('gatewayMacAddress');
    if (known && (await this.inspectNetwork(net.name, net.address)).gateway !== known) return 'remote';
    if (!mac(this.store.get('nasMacAddress'))) return 'unknown';
    return net;
  }
  async wake() {
    const net = await this.status();
    if (typeof net === 'string') throw new Error('Réveil indisponible');
    const data = packet(this.store.get('nasMacAddress'));
    const socket = createSocket('udp4');
    try {
      await new Promise<void>((resolve, reject) => {
        socket.on('error', reject);
        socket.bind(0, net.address, () => {
          try {
            socket.setBroadcast(true);
            socket.send(data, 9, net.destination, (error) => (error ? reject(error) : resolve()));
          } catch (error) {
            reject(error);
          }
        });
      });
    } finally {
      socket.close();
    }
  }
}
