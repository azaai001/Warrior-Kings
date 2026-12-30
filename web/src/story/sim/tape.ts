import type { Chapter, Input } from './world';
import { World } from './world';

/**
 * A recording of one chapter: every input the simulation was given. The match server plays it again through the same
 * World, and pays only for what really happened there. Input is rounded before it is used, so both see the same numbers.
 */
const PRESSES = ['next', 'use', 'dodge', 'heavy', 'lock', 'horn', 'vanish', 'pause', 'cycle', 'cycleBack', 'slot1', 'slot2', 'slot3'];
const LOOK = 10_000, MOVE = 100, TAU = Math.PI * 2;
export const STEP = 1 / 60, SHORT = 1 / 240;
/** An hour of play, and far more than its recording needs. */
export const MAX_STEPS = 60 * 60 * 60, MAX_BYTES = 1_500_000;
const enum F { sprint = 1, attack = 2, aim = 4, short = 8, move = 16, look = 32, press = 64, retry = 128 }

const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, Number.isFinite(v) ? v : 0));
/** The nearest of `per` parts. Adding 0 turns -0, which a recording cannot hold, into 0. */
const part = (v: number, m: number, per: number) => Math.round(clamp(v, m) * per) / per + 0;
export function tidy(i: Input): Input {
  return { strafe: part(i.strafe, 1, MOVE), forward: part(i.forward, 1, MOVE), yaw: part(i.yaw % TAU, TAU, LOOK), pitch: part(i.pitch, 1.5, LOOK),
    sprint: i.sprint, attack: i.attack, aim: i.aim, press: i.press.filter((p) => PRESSES.includes(p)).slice(0, 15), choice: i.choice === undefined ? undefined : Math.max(0, Math.min(14, i.choice)) };
}
const same = (a: Input, b: Input) => a.strafe === b.strafe && a.forward === b.forward && a.yaw === b.yaw && a.pitch === b.pitch && a.sprint === b.sprint && a.attack === b.attack && a.aim === b.aim;

/** Chance for one run, from who plays it and its own id. */
export function seedOf(player: string, run: string) {
  let h = 2166136261; for (const c of `${player}/${run}`) { h ^= c.codePointAt(0)!; h = Math.imul(h, 16777619) >>> 0; }
  h ^= h >>> 15; h = Math.imul(h, 2246822507) >>> 0; h ^= h >>> 13; return ((h >>> 0) % 2147483645) + 1;
}

/** A running check on how a run went. Fights often end alike whatever the chance, so without it a copied recording would pass. */
const fold = (h: number, w: World) => { for (const v of [w.chance, w.hero.x * 1024, w.hero.z * 1024, w.hero.hp * 16]) { h = Math.imul(h ^ Math.round(v), 16777619) >>> 0; h = (h ^ (h >>> 15)) >>> 0; } return h; };
const CHECK = 4;

export class Tape {
  private out: number[] = []; private last: Input | null = null; private short = false; private n = 0;
  private strafe = 0; private forward = 0; private yaw = 0; private pitch = 0; private check = 1; full = false;
  constructor(readonly player: string, readonly run: string) {}
  /** Take a step and record it. The input must come from `tidy`. A page may ask for more steps in the frame that ends the chapter: the run is over by then. */
  step(w: World, i: Input, short = false) { if (w.finished) return; this.note(i, short); w.step(short ? SHORT : STEP, i); this.check = fold(this.check, w); }
  retry(w: World) { this.flush(); this.out.push(F.retry); w.retry(); }
  private note(i: Input, short: boolean) {
    if (this.last && !short && !this.short && !i.press.length && i.choice === undefined && same(this.last, i)) { this.n++; return; }
    this.flush(); this.last = i; this.short = short; this.n = 1;
  }
  private int(v: number) { let u = v < 0 ? -v * 2 - 1 : v * 2; while (u > 127) { this.out.push((u % 128) + 128); u = Math.floor(u / 128); } this.out.push(u); }
  private flush() {
    const i = this.last; if (!i) return; this.last = null; if (this.out.length > MAX_BYTES) { this.full = true; return; }
    const s = Math.round(i.strafe * MOVE), f = Math.round(i.forward * MOVE), y = Math.round(i.yaw * LOOK), p = Math.round(i.pitch * LOOK), move = s !== this.strafe || f !== this.forward, look = y !== this.yaw || p !== this.pitch, press = i.press.length > 0 || i.choice !== undefined;
    this.out.push((i.sprint ? F.sprint : 0) | (i.attack ? F.attack : 0) | (i.aim ? F.aim : 0) | (this.short ? F.short : 0) | (move ? F.move : 0) | (look ? F.look : 0) | (press ? F.press : 0));
    this.int(this.n); if (move) { this.int(s); this.int(f); } if (look) { this.int(y - this.yaw); this.int(p - this.pitch); }
    if (press) { this.out.push(i.press.length * 16 + (i.choice === undefined ? 15 : i.choice)); for (const q of i.press) this.out.push(PRESSES.indexOf(q)); }
    this.strafe = s; this.forward = f; this.yaw = y; this.pitch = p;
  }
  bytes() { this.flush(); const c = this.check; return Uint8Array.from([...this.out, c >>> 24, (c >>> 16) & 255, (c >>> 8) & 255, c & 255]); }
}

export interface Played { finished: boolean; seconds: number; killCowries: number; caches: string[]; falls: number; lastFind: string }
/** Play a recording again. Yields now and then so that a server can get on with its matches. Throws if it is not a recording. */
export function* replay(chapter: Chapter, seed: number, tape: Uint8Array, again: boolean, longest = MAX_STEPS * STEP): Generator<void, Played> {
  const w = new World(chapter, seed); w.replay = again; const end = tape.length - CHECK; let at = 0, check = 1, steps = 0, seconds = 0, strafe = 0, forward = 0, yaw = 0, pitch = 0;
  const bad = () => new Error('Not a recording.'), byte = () => { if (at >= end) throw bad(); return tape[at++]; };
  const int = () => { let u = 0, k = 1, b; do { b = byte(); u += (b & 127) * k; k *= 128; if (k > 2 ** 42) throw bad(); } while (b > 127); return u % 2 ? -(u + 1) / 2 : u / 2; };
  while (at < end && !w.finished) {
    const f = byte(); if (f & F.retry) { if (f !== F.retry) throw bad(); if (mayRetry(w)) w.retry(); if (++steps > MAX_STEPS) throw bad(); continue; }
    const n = int(), dt = f & F.short ? SHORT : STEP; if (n < 1 || (steps += n) > MAX_STEPS || seconds + n * dt > longest) throw bad();
    if (f & F.move) { strafe = int(); forward = int(); if (Math.abs(strafe) > MOVE || Math.abs(forward) > MOVE) throw bad(); }
    if (f & F.look) { yaw += int(); pitch += int(); if (Math.abs(yaw) > TAU * LOOK + 1 || Math.abs(pitch) > 1.5 * LOOK) throw bad(); }
    const press: string[] = []; let choice: number | undefined;
    if (f & F.press) { const b = byte(); if ((b & 15) !== 15) choice = b & 15; for (let k = b >> 4; k > 0; k--) { const p = PRESSES[byte()]; if (!p) throw bad(); press.push(p); } }
    const i: Input = { strafe: strafe / MOVE, forward: forward / MOVE, yaw: yaw / LOOK, pitch: pitch / LOOK, sprint: !!(f & F.sprint), attack: !!(f & F.attack), aim: !!(f & F.aim), press, choice }, held = { ...i, press: [], choice: undefined };
    for (let k = 0; k < n && !w.finished; k++) { w.step(dt, k ? held : i); check = fold(check, w); w.sfx.length = 0; seconds += dt; if (k % 64 === 63) yield; }
    yield;
  }
  if (w.finished && (at !== end || check !== [0, 1, 2, 3].reduce((n, k) => n * 256 + tape[end + k], 0))) throw bad();
  return { finished: w.finished, seconds, killCowries: w.killCowries, caches: w.found, falls: w.falls, lastFind: w.lastFind };
}
/** When a player may start the current fight again. */
export const mayRetry = (w: World) => !w.talking && (w.fallen || w.foes().length > 0);
