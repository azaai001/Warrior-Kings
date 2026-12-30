import { coverAhead, groundAt, resolve } from './collision';
import { BOW, CLEAVE, SLASH_HIT_AT, stats, type GunLoadout, type Loadout, defaultLoadout } from './weapons';

export const TICK = 1 / 60;
export const RADIUS = 0.36;
export const MOVE = { walk: 4.1, sprint: 6.3, crouch: 2.0, slide: 8.6, slideTime: 0.75, slideCooldown: 0.5, jump: 5.3, gravity: 15.5, ground: 11, air: 2.2 };
/** Crouched, the top of the head is at 1.1 m, just under the lowest crate that counts as cover. `peek`: eyes above the edge. */
export const EYE = { stand: 1.66, crouch: 0.92, slide: 0.82, peek: 0.26 };

export const Btn = { jump: 1, crouch: 2, sprint: 4, fire: 8, aim: 16, reload: 32, use: 64, slot1: 128, slot2: 256, bomb: 512 } as const;

/** One tick of player intent. This is the only thing a client may send during play. */
export interface Cmd {
  seq: number;
  /** Strafe and forward, each -1..1. */
  mx: number; mz: number;
  yaw: number; pitch: number;
  b: number;
  /** Server tick the client was looking at, for lag compensation. */
  vt: number;
}

export type Stance = 0 | 1 | 2; // stand, crouch, slide

/** Everything prediction needs. Plain data so it can be sent and copied as is. */
export interface Body {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  yaw: number; pitch: number;
  stance: Stance; slideT: number; slideWait: number;
  eye: number; grounded: boolean;
  /** Buttons held on the previous command, for edge detection. */
  prev: number;
  slot: 0 | 1;
  mag: [number, number]; reserve: [number, number];
  fireT: number; reloadT: number; drawT: number;
  /** 0..1 aim-down-sights blend; bow draw; recent-shot heat for bloom and recoil. */
  ads: number; charge: number; heat: number;
  /** Grenades left, and seconds until the arm is free for another. */
  bombs: number; tossT: number;
  /** Melee: seconds since the swing began, or -1. */
  swing: number; cleave: boolean;
  ack: number;
}

export const newBody = (l: Loadout = defaultLoadout()): Body => ({
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, stance: 0, slideT: 0, slideWait: 0, eye: EYE.stand, grounded: true, prev: 0,
  slot: 0, mag: [stats(l.primary).magazine, stats(l.secondary).magazine], reserve: [stats(l.primary).reserve, stats(l.secondary).reserve],
  fireT: 0, reloadT: 0, drawT: 0, ads: 0, charge: 0, heat: 0, bombs: 2, tossT: 0, swing: -1, cleave: false, ack: 0,
});

export const copyBody = (b: Body): Body => ({ ...b, mag: [...b.mag], reserve: [...b.reserve] });
export const held = (b: Body, l: Loadout): GunLoadout => (b.slot === 0 ? l.primary : l.secondary);
export const bodyHeight = (b: { eye: number }) => b.eye + 0.14;

/** View direction. Yaw 0 looks down -Z, matching a three.js camera. */
export function direction(yaw: number, pitch: number): [number, number, number] {
  const c = Math.cos(pitch);
  return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c];
}

export function stepMove(p: Body, c: Cmd, l: Loadout, frozen = false) {
  const dt = TICK, on = (k: number) => (c.b & k) !== 0, pressed = (k: number) => on(k) && !(p.prev & k);
  p.yaw = c.yaw; p.pitch = c.pitch;
  let mx = frozen ? 0 : c.mx, mz = frozen ? 0 : c.mz;
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
  const wx = mx * cos - mz * sin, wz = -mx * sin - mz * cos;
  const sprinting = on(Btn.sprint) && mz > 0.5 && p.ads < 0.3 && p.reloadT <= 0 && p.charge === 0;
  const speed = Math.hypot(p.vx, p.vz);

  p.slideWait = Math.max(0, p.slideWait - dt);
  if (p.stance === 2) {
    p.slideT -= dt;
    if (p.slideT <= 0 || !on(Btn.crouch) || !p.grounded) { p.stance = on(Btn.crouch) ? 1 : 0; p.slideWait = MOVE.slideCooldown; }
  } else if (!frozen && pressed(Btn.crouch) && sprinting && p.grounded && speed > 4.6 && p.slideWait <= 0) {
    p.stance = 2; p.slideT = MOVE.slideTime;
    p.vx = (p.vx / speed) * MOVE.slide; p.vz = (p.vz / speed) * MOVE.slide;
  } else p.stance = on(Btn.crouch) ? 1 : 0;

  if (p.stance === 2) {
    const k = Math.exp(-1.5 * dt); p.vx *= k; p.vz *= k;
  } else {
    const w = stats(held(p, l));
    const target = (p.stance === 1 ? MOVE.crouch : sprinting ? MOVE.sprint : MOVE.walk) * w.mobility * (1 - 0.4 * p.ads) * (p.charge > 0 ? 0.75 : 1);
    const k = 1 - Math.exp(-(p.grounded ? MOVE.ground : MOVE.air) * dt);
    p.vx += (wx * target - p.vx) * k; p.vz += (wz * target - p.vz) * k;
  }
  if (!frozen && pressed(Btn.jump) && p.grounded) { p.vy = MOVE.jump; p.grounded = false; if (p.stance === 2) p.stance = 0; }

  p.vy -= MOVE.gravity * dt;
  p.x += p.vx * dt; p.z += p.vz * dt;
  resolve(p, RADIUS);
  const floor = groundAt(p.x, p.z, p.y, RADIUS), ny = p.y + p.vy * dt;
  if (ny <= floor || (p.grounded && p.vy <= 0 && ny - floor < STEP_DOWN)) { p.y = floor; p.vy = 0; p.grounded = true; } else { p.y = ny; p.grounded = false; }
  const eye = p.stance === 2 ? EYE.slide : p.stance === 1 ? peekHeight(p, on(Btn.aim) || on(Btn.fire), l) || EYE.crouch : EYE.stand;
  p.eye += (eye - p.eye) * (1 - Math.exp(-14 * dt));
}
const STEP_DOWN = 0.3;
/** Crouched behind something low, aiming or firing raises the eyes just over its edge; letting go drops them again. */
function peekHeight(p: Body, up: boolean, l: Loadout) {
  if (!up || p.reloadT > 0 || p.drawT > 0 || stats(held(p, l)).type === 'melee') return 0;
  const h = coverAhead(p.x, p.z, p.y, p.yaw);
  return h && Math.min(EYE.stand, h + EYE.peek);
}

export type Fire =
  | { kind: 'bullet'; spread: [number, number]; /** Where the rest of a load of shot goes. */ pellets?: [number, number][]; kick: [number, number] }
  | { kind: 'arrow'; power: number; kick: [number, number] }
  | { kind: 'swing'; cleave: boolean }
  | { kind: 'bomb' }
  | { kind: 'melee'; cleave: boolean };

const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Weapon handling. `fire` is called when something leaves the barrel; the caller decides what it hits. */
export function stepWeapon(p: Body, c: Cmd, l: Loadout, fire: (f: Fire) => void, frozen = false) {
  const dt = TICK, on = (k: number) => (c.b & k) !== 0, pressed = (k: number) => on(k) && !(p.prev & k);
  const g = held(p, l), w = stats(g), s = p.slot;
  p.fireT = Math.max(0, p.fireT - dt); p.drawT = Math.max(0, p.drawT - dt); p.tossT = Math.max(0, p.tossT - dt);
  p.heat = Math.max(0, p.heat - dt * (p.fireT > 0 ? 2 : 9));

  const want = pressed(Btn.slot1) ? 0 : pressed(Btn.slot2) ? 1 : s;
  if (want !== s) {
    p.slot = want; p.reloadT = 0; p.charge = 0; p.swing = -1; p.heat = 0; p.ads = 0; p.fireT = 0;
    p.drawT = stats(held(p, l)).draw;
    p.prev = c.b;
    return;
  }

  // The left arm throws: the gun is lowered for a moment and nothing else can be done with it.
  if (!frozen && pressed(Btn.bomb) && p.bombs > 0 && p.tossT <= 0 && p.drawT <= 0 && p.reloadT <= 0 && p.swing < 0 && p.charge === 0) { p.bombs--; p.tossT = 0.9; p.drawT = 0.45; fire({ kind: 'bomb' }); }

  const canAim = w.type !== 'melee' && on(Btn.aim) && p.reloadT <= 0 && p.drawT <= 0;
  p.ads = Math.max(0, Math.min(1, p.ads + ((canAim ? 1 : -1) * dt) / w.adsTime));

  if (p.swing >= 0) {
    const before = p.swing, at = p.cleave ? CLEAVE.hitAt : SLASH_HIT_AT;
    p.swing += dt;
    if (before < at && p.swing >= at) fire({ kind: 'melee', cleave: p.cleave });
    if (p.swing >= (p.cleave ? CLEAVE.interval : w.interval)) p.swing = -1;
  }
  if (p.reloadT > 0) {
    p.reloadT -= dt;
    if (p.reloadT <= 0) { p.reloadT = 0; const n = Math.min(w.magazine - p.mag[s], p.reserve[s]); p.mag[s] += n; p.reserve[s] -= n; }
  }
  const ready = !frozen && p.drawT <= 0 && p.fireT <= 0 && p.reloadT <= 0;
  const reload = () => { if (p.reloadT <= 0 && p.mag[s] < w.magazine && p.reserve[s] > 0) { p.reloadT = w.reload; p.charge = 0; } };

  if (w.type === 'melee') {
    if (ready && p.swing < 0 && (on(Btn.fire) || on(Btn.aim))) { p.cleave = !on(Btn.fire); p.swing = 0; fire({ kind: 'swing', cleave: p.cleave }); }
  } else if (w.type === 'bow') {
    if (ready && on(Btn.fire) && p.mag[s] > 0) p.charge = Math.min(1, p.charge + dt / BOW.drawTime);
    else if (p.charge > 0 && !on(Btn.fire)) {
      if (p.charge > 0.12 && p.mag[s] > 0 && !frozen) { p.mag[s]--; p.fireT = w.interval; fire({ kind: 'arrow', power: p.charge, kick: [w.kick[0], 0] }); }
      p.charge = 0;
    }
    if (p.mag[s] === 0 && p.fireT <= 0) reload();
  } else if (ready && (w.type === 'auto' ? on(Btn.fire) : pressed(Btn.fire))) {
    if (p.mag[s] > 0) {
      p.mag[s]--; p.fireT = w.interval;
      const moving = Math.hypot(p.vx, p.vz) / MOVE.walk;
      const cone = w.hip + (w.aimed - w.hip) * p.ads + w.bloom * p.heat + (p.grounded ? 0.012 * moving * (1 - 0.8 * p.ads) : 0.05);
      // Seeded by sequence number: client and server draw the same bullet.
      const ray = (n: number): [number, number] => { const a = hash(n) * Math.PI * 2, r = Math.sqrt(hash(n + 0.5)) * cone; return [Math.cos(a) * r, Math.sin(a) * r]; };
      const side = Math.sin(p.heat * 1.1 + 0.6) + (hash(c.seq + 0.25) - 0.5) * 0.7;
      const calm = p.stance !== 1 ? 1 : p.eye > EYE.crouch + 0.2 ? 0.65 : 0.8; // steadier crouched, steadiest over cover
      fire({ kind: 'bullet', spread: ray(c.seq), ...(w.pellets && { pellets: Array.from({ length: w.pellets - 1 }, (_, i) => ray(c.seq + (i + 1) * 0.037)) }), kick: [w.kick[0] * calm * (0.8 + Math.min(p.heat, 6) * 0.08), w.kick[1] * calm * side] });
      p.heat = Math.min(9, p.heat + 1);
    } else reload();
  }
  if (pressed(Btn.reload) && p.drawT <= 0) reload();
  p.prev = c.b;
}
