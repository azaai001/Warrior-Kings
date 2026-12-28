import { Server } from '@colyseus/core';
import { Client } from '@colyseus/sdk';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { createServer } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ArenaRoom } from '../server/ArenaRoom';
import { guard, isDecoy, network, type Hit } from '../server/honeypot';
import { defaultLoadout } from '../src/game/sim/weapons';

const PORT = 25672, URL = `http://localhost:${PORT}`;
let server: Server, clock = Date.now(), hits: Hit[] = [];
beforeAll(async () => {
  const http = createServer();
  guard(http, { report: (h) => hits.push(h), now: () => clock });
  server = new Server({ transport: new WebSocketTransport({ server: http }), greet: false, gracefullyShutdown: false });
  server.define('arena', ArenaRoom);
  await server.listen(PORT);
});
afterAll(async () => { await server.gracefullyShutdown(false); });
beforeEach(() => { clock += 2 * 3_600_000; hits = []; }); // earlier blocks have expired

const join = () => new Client(URL).joinOrCreate('arena', { mode: 'ffa', name: 'A', loadout: defaultLoadout() });
const get = async (path: string, headers = {}) => { const r = await fetch(URL + path, { headers }); await r.text(); return r.status; };

describe('honeypot', () => {
  it('knows decoys from game addresses', () => {
    for (const p of ['/.env', '/.git/config', '//.env', '/%2eenv', '/wp-login.php', '/admin', '/api/1/envelope/?x=1', '/x/backup.sql']) expect(isDecoy(p), p).toBe(true);
    for (const p of ['/', '/matchmake/joinOrCreate/arena', '/aB3_-x/admin99', '/__healthcheck', '/robots.txt', '/favicon.ico', '/%']) expect(isDecoy(p), p).toBe(false);
  });
  it('groups addresses by network', () => {
    expect(network('::ffff:1.2.3.4')).toBe('1.2.3.4');
    expect(network('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(network('2001:db8:0:0:9:8:7:6')).toBe(network('2001:db8::1'));
  });
  it('lets players join, blocks new requests after a decoy, then forgives', async () => {
    const before = await join(); before.onMessage('*', () => {});
    let closed = false; before.onLeave(() => { closed = true; });
    expect(await get('/.env')).toBe(200);
    expect(hits).toMatchObject([{ path: '/.env', banned: true }]);
    expect(await get('/')).toBe(403);
    await expect(join()).rejects.toThrow();
    await expect(new Promise((ok, no) => { const w = new WebSocket(`ws://localhost:${PORT}/a/b?sessionId=c`); w.onopen = ok; w.onerror = () => no(new Error('refused')); })).rejects.toThrow('refused');
    expect(closed).toBe(false); // a match in progress is left alone
    clock += 16 * 60_000;
    const after = await join(); after.onMessage('*', () => {});
    await before.leave(); await after.leave();
  });
  it('does not block on forgeable or tricked requests', async () => {
    expect(await get('/.env', { 'x-forwarded-for': '9.9.9.9' })).toBe(200);
    expect(await get('/.env', { 'sec-fetch-site': 'cross-site' })).toBe(200);
    expect(hits.map((h) => h.banned)).toEqual([false, false]);
    expect(await get('/')).not.toBe(403);
  });
  it('uses the address our own proxy added, not the forged one', async () => {
    const http = createServer((_q, r) => { r.end('ok'); });
    guard(http, { report: () => {}, proxies: 1 });
    await new Promise<void>((r) => http.listen(PORT + 1, r));
    const via = async (path: string, xff: string) => (await fetch(`http://localhost:${PORT + 1}${path}`, { headers: { 'x-forwarded-for': xff } })).status;
    await via('/.env', '5.5.5.5, 7.7.7.7');
    expect(await via('/', '7.7.7.7')).toBe(403);
    expect(await via('/', '5.5.5.5')).toBe(200);
    http.close();
  });
  it('limits how often one network can join', async () => {
    const post = async () => { const r = await fetch(`${URL}/matchmake/joinOrCreate/nowhere`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); await r.text(); return r.status; };
    for (let i = 0; i < 30; i++) expect(await post()).not.toBe(429);
    expect(await post()).toBe(429);
    clock += 61_000;
    expect(await post()).not.toBe(429);
  });
  it('limits reports', async () => {
    for (let i = 0; i < 25; i++) await get('/.env', { 'sec-fetch-site': 'cross-site' });
    expect(hits.length).toBe(20);
  });
});
