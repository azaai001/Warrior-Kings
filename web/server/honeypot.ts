import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';

/** Addresses the game never uses but scanners and break-in tools always try. Never add a path the game needs. */
const DECOYS = [
  /^\/\.(env|git|aws|ssh|svn|htpasswd|npmrc)/i,
  /^\/(wp-|wordpress|xmlrpc\.php|phpmyadmin|pma|cgi-bin|vendor\/phpunit|actuator|server-status)/i,
  /^\/(admin|administrator|login|signin|console|debug|config|backup|dump|database)([./]|$)/i,
  /\.(php\d?|aspx?|jsp|sql|bak)$/i,
  /^\/api\/\d+\/(envelope|store)\/?$/i, // a pretend Sentry inbox
];
const BAN_MS = 15 * 60_000; // short, because homes, schools and phone networks share addresses
const MAX_BANS = 10_000, REPORTS_PER_HOUR = 20;
const JOINS_PER_MINUTE = 30; // per network: far above a full household, far below a bot filling every room

export interface Hit { path: string; agent: string; ip: string; banned: boolean }
interface Options { report: (hit: Hit) => void; proxies?: number; now?: () => number }

export function isDecoy(url = '/') {
  let path = url.split('?')[0];
  try { path = decodeURIComponent(path); } catch { /* malformed: judge it as sent */ }
  path = path.replace(/\/{2,}/g, '/');
  return DECOYS.some((d) => d.test(path));
}

/** One IPv6 customer owns a whole /64, so block that rather than a single address. */
export function network(ip: string) {
  const v4 = ip.replace(/^::ffff:(?=\d+\.)/i, '');
  if (!v4.includes(':')) return v4;
  const [head, tail] = v4.split('::').map((s) => (s ? s.split(':') : []));
  const all = tail ? [...head, ...Array<string>(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
  return all.slice(0, 4).map((h) => parseInt(h, 16).toString(16)).join(':') + '::/64';
}

/**
 * Forwarding headers can be forged, so they count only when `proxies` says how many of our own proxies add to them.
 * Null means the address cannot be trusted, and blocking it could lock out everyone behind an undeclared proxy.
 */
export function clientIp(req: IncomingMessage, proxies: number): string | null {
  const hops = String(req.headers['x-forwarded-for'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (proxies > 0) return hops.at(-proxies) ?? null;
  return hops.length || req.headers['x-real-ip'] || req.headers.forwarded ? null : (req.socket.remoteAddress ?? null);
}

/** Sits in front of every HTTP request and WebSocket upgrade, before Colyseus sees them. */
export function guard(server: Server, { report, proxies = 0, now = Date.now }: Options) {
  const bans = new Map<string, number>();
  const joins = new Map<string, number>();
  let hour = 0, reports = 0, minute = 0;

  /** 'trap' for a decoy, 'ban' for a blocked visitor, 'slow' for too many joins, null to let the request through. */
  const judge = (req: IncomingMessage) => {
    const ip = clientIp(req, proxies), key = ip && network(ip), t = now();
    const until = key ? bans.get(key) : undefined;
    if (until !== undefined) { if (until > t) return 'ban'; bans.delete(key!); }
    if (key && req.method === 'POST' && /^\/+matchmake\//i.test(req.url ?? '')) {
      if (t - minute > 60_000) { minute = t; joins.clear(); }
      const n = (joins.get(key) ?? 0) + 1; joins.set(key, n);
      return n > JOINS_PER_MINUTE ? 'slow' : null;
    }
    if (!isDecoy(req.url)) return null;

    // Another website could make a player's browser open a decoy, so those requests never block anyone.
    const tricked = ['cross-site', 'same-site'].includes(String(req.headers['sec-fetch-site']));
    const banned = !!key && !tricked;
    if (banned) {
      if (bans.size >= MAX_BANS) bans.delete(bans.keys().next().value!);
      bans.set(key, t + BAN_MS);
    }
    if (t - hour > 3_600_000) { hour = t; reports = 0; }
    if (reports++ < REPORTS_PER_HOUR) report({ path: (req.url ?? '').split('?')[0].slice(0, 100), agent: String(req.headers['user-agent'] ?? '').slice(0, 200), ip: ip ?? 'unknown', banned });
    return 'trap';
  };

  // Colyseus adds its own listeners later, and a listener cannot stop the others, so step in where events are sent out.
  const emit = server.emit.bind(server) as (event: string | symbol, ...args: unknown[]) => boolean;
  server.emit = ((event: string | symbol, ...args: unknown[]) => {
    if (event !== 'request' && event !== 'upgrade') return emit(event, ...args);
    const verdict = judge(args[0] as IncomingMessage);
    if (!verdict) return emit(event, ...args);
    if (event === 'upgrade') { (args[1] as Duplex).destroy(); return true; }
    // A decoy looks like it worked, but there is nothing behind it.
    const res = args[1] as ServerResponse;
    res.writeHead({ trap: 200, ban: 403, slow: 429 }[verdict], { 'content-type': 'application/json', connection: 'close' }).end('{}');
    return true;
  }) as typeof server.emit;
}
