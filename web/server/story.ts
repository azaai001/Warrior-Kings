import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { challengesMet } from '../src/economy/earn';
import { CHAPTERS } from '../src/story/sim/chapters';
import { MAX_BYTES, replay, seedOf } from '../src/story/sim/tape';
import type { StoryPay, StoryRow } from './profiles';

/** What the desk needs from the database. */
export interface Books {
  player(token: string): Promise<string | null>;
  progress(player: string): Promise<{ chapters: string[]; caches: string[]; /** When the last paid run arrived, or the account began. */ since: string } | null>;
  /** Null when the database refuses the run. A run that was paid before gives the same answer again, and no more money. */
  pay(row: StoryRow): Promise<StoryPay | null>;
}
const PATH = /^\/story\/([a-z]{1,20})\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;
const WAITING = 12, SLICE_MS = 3, BODY_MS = 30_000, GRACE_S = 120, REST_MS = 120_000;

const read = (req: IncomingMessage) => new Promise<Uint8Array | null>((ok, no) => {
  const parts: Buffer[] = []; let size = 0; const slow = setTimeout(() => { ok(null); req.destroy(); }, BODY_MS);
  req.on('data', (b: Buffer) => { if ((size += b.length) > MAX_BYTES + 1000) { ok(null); req.pause(); } else parts.push(b); });
  req.on('end', () => { clearTimeout(slow); ok(Buffer.concat(parts)); }); req.on('error', (e) => { clearTimeout(slow); no(e); }); req.on('close', () => clearTimeout(slow));
});

/** Plays the recording in short slices, so that the matches on this server never miss a beat. */
async function watch(chapter: (typeof CHAPTERS)[number], seed: number, tape: Uint8Array, again: boolean, longest: number) {
  const run = replay(chapter, seed, tape, again, longest);
  for (;;) {
    const until = performance.now() + SLICE_MS;
    do { const r = run.next(); if (r.done) return r.value; } while (performance.now() < until);
    await new Promise((r) => setTimeout(r, SLICE_MS));
  }
}

/**
 * Pays for story chapters. A browser sends the recording of a run, never a result: the run is played again here with
 * the chance that belongs to this player and this run, and only what happens in that replay is paid.
 */
export function storyDesk(server: Server, books: Books | null) {
  const busy = new Set<string>(), resting = new Map<string, number>(); let line: Promise<unknown> = Promise.resolve();

  const serve = async (req: IncomingMessage, chapterId: string, run: string): Promise<[number, unknown]> => {
    const chapter = CHAPTERS.find((c) => c.id === chapterId), token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1], arrived = new Date();
    if (!chapter) return [404, { error: 'Unknown chapter.' }];
    if (!books) return [503, { error: 'Accounts are not connected.' }];
    const player = token ? await books.player(token) : null; if (!player) return [401, { error: 'Sign in first.' }];
    if (busy.has(player) || busy.size >= WAITING) return [429, { error: 'Try again in a moment.' }];
    // A recording that failed cost this machine work, so the next one from that player has to wait.
    for (const [id, until] of resting) if (until < Date.now()) resting.delete(id);
    if (resting.has(player)) return [429, { error: 'Try again in a moment.' }];
    const refuse = (): [number, unknown] => { resting.set(player, Date.now() + REST_MS); return [422, { error: 'This run could not be checked.' }]; };
    busy.add(player);
    try {
      const tape = await read(req); if (!tape) return [413, { error: 'The recording is too long.' }];
      const before = await books.progress(player); if (!before) return [503, { error: 'The account could not be read.' }];
      // Nobody can have played for longer than the time since their last run. The database checks this again.
      const longest = (arrived.getTime() - Date.parse(before.since)) / 1000 + GRACE_S;
      // One replay at a time: this machine is also refereeing matches.
      const turn = line.then(() => watch(chapter, seedOf(player, run), tape, before.chapters.includes(chapter.id), longest)); line = turn.catch(() => {});
      let seen; try { seen = await turn; } catch { return refuse(); }
      if (!seen.finished) return refuse();
      const challenges = challengesMet({ chapter: chapter.id, falls: seen.falls, caches: [...before.caches, ...seen.caches], lastFind: seen.lastFind });
      const paid = await books.pay({ player, run, chapter: chapter.id, seconds: Math.ceil(seen.seconds), arrived: arrived.toISOString(), kill_cowries: seen.killCowries, caches: seen.caches, challenges });
      return paid ? [200, paid] : [409, { error: 'This run was not paid.' }];
    } finally { busy.delete(player); }
  };

  // Like the guard, step in where events are sent out: Colyseus answers every request it hears about.
  const emit = server.emit.bind(server) as (event: string | symbol, ...args: unknown[]) => boolean;
  server.emit = ((event: string | symbol, ...args: unknown[]) => {
    const req = args[0] as IncomingMessage, at = event === 'request' ? PATH.exec((req.url ?? '').split('?')[0]) : null;
    if (!at) return emit(event, ...args);
    // Any page may ask, because only the player's own token, which other sites cannot read, opens the account.
    const res = args[1] as ServerResponse, headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'POST', 'access-control-max-age': '86400', 'cache-control': 'no-store' };
    const say = (code: number, body?: unknown) => { if (!res.headersSent) res.writeHead(code, { ...headers, 'content-type': 'application/json', ...(code >= 400 ? { connection: 'close' } : {}) }).end(body === undefined ? undefined : JSON.stringify(body)); };
    if (req.method === 'OPTIONS') say(204); else if (req.method !== 'POST') say(405, { error: 'Send a recording.' });
    else serve(req, at[1], at[2]).then(([code, body]) => say(code, body), (e) => { console.error('Could not pay a story run:', e); say(500, { error: 'The run could not be saved.' }); });
    return true;
  }) as typeof server.emit;
}
