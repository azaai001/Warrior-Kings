import { flush, reportIntruder } from './sentry';
import { createServer } from 'node:http';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { ArenaRoom, FriendsRoom } from './ArenaRoom';
import { guard } from './honeypot';
import { books } from './profiles';
import { storyDesk } from './story';

const port = Number(process.env.PORT ?? 2567);
const http = createServer();
storyDesk(http, books); // before the guard, which must stay in front
guard(http, { report: reportIntruder, proxies: Number(process.env.TRUSTED_PROXIES) || 0 });
const server = new Server({ transport: new WebSocketTransport({ server: http, maxPayload: 8 * 1024 }) });

// Matchmaking: join a room for the requested mode with the most people in it, or open a new one.
server.define('arena', ArenaRoom).filterBy(['mode', 'code']).sortBy({ clients: -1 });
server.define('friends', FriendsRoom).filterBy(['code']);

server.onShutdown(flush);

server.listen(port).then(() => console.log(`Warrior Kings match server on ws://localhost:${port}`));
