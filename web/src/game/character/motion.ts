import * as THREE from 'three';
import { BONES, type Bone } from './skeleton';

/** What people were recorded doing, cut by scripts/models/moves.mjs. */
export const MOTIONS = ['fall', 'kneel', 'cheer', 'pump', 'grieve', 'stand', 'folded', 'chat', 'glad'] as const;
export type Motion = (typeof MOTIONS)[number];
/** Every bone's turn in the body's own space, from limbs hanging straight down, and how far the hips have gone, in metres. How high they are is for the ground to say. */
export interface Pose { turn: THREE.Quaternion[]; way: [number, number] }
export const pose = (): Pose => ({ turn: BONES.map(() => new THREE.Quaternion()), way: [0, 0] });

const WIDE = BONES.length * 4 + 2, q = new THREE.Quaternion();
export class Motions {
  private head: Record<Motion, { fps: number; from: number; frames: number }>; private body: Int16Array;
  constructor(file: ArrayBuffer) {
    const n = new DataView(file).getUint32(0, true); this.head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n))); this.body = new Int16Array(file, 4 + n);
    for (const m of MOTIONS) { const h = this.head[m]; if (!h || (h.from + h.frames) * WIDE > this.body.length) throw new Error(`moves.bin lacks ${m}`); }
  }
  /** How long it takes, in seconds. */
  length(m: Motion) { const h = this.head[m]; return (h.frames - 1) / h.fps; }
  /** The pose `t` seconds in. Past the end the last is held, or with `round` it begins again, easing from the end into the start. */
  at(m: Motion, t: number, out: Pose, round = false) {
    const h = this.head[m], long = this.length(m); if (!round) return this.read(h, t, out);
    const ease = Math.min(0.5, long / 4), lap = long - ease, u = ((t % lap) + lap) % lap; this.read(h, u, out);
    if (u < ease && t >= lap) this.mix(this.read(h, lap + u, SPARE), 1 - THREE.MathUtils.smoothstep(u, 0, ease), out); return out;
  }
  private read(h: { fps: number; from: number; frames: number }, t: number, out: Pose) {
    const f = THREE.MathUtils.clamp(t * h.fps, 0, h.frames - 1), i = Math.min(h.frames - 2, Math.floor(f)), k = f - i, a = (h.from + i) * WIDE, b = a + WIDE, d = this.body, n = 1 / 32767;
    for (let j = 0; j < BONES.length; j++) { const o = j * 4; out.turn[j].set(d[a + o] * n, d[a + o + 1] * n, d[a + o + 2] * n, d[a + o + 3] * n).normalize().slerp(q.set(d[b + o] * n, d[b + o + 1] * n, d[b + o + 2] * n, d[b + o + 3] * n).normalize(), k); }
    for (const j of [0, 1] as const) { const o = WIDE - 2 + j; out.way[j] = (d[a + o] + (d[b + o] - d[a + o]) * k) * n * 4; } return out;
  }
  /** Bring `out` towards another pose. */
  private mix(to: Pose, k: number, out: Pose) { for (let j = 0; j < BONES.length; j++) out.turn[j].slerp(to.turn[j], k); for (const j of [0, 1] as const) out.way[j] += (to.way[j] - out.way[j]) * k; return out; }

  /**
   * Going down, `t` seconds after the last blow: pitched forward by one from behind, or onto the knees first and then over.
   * Played faster than it was acted, so that whoever fired sees at once that it is done.
   */
  down(how: Down, t: number, out: Pose) {
    if (how === 'pitched') this.at('fall', t * 1.5, out);
    else {
      const knees = 0.72, over = 0.5, k = THREE.MathUtils.smoothstep(t, knees, knees + 0.35); this.at('kneel', t * 2.2, out);
      if (k > 0) { const [x, z] = out.way, from = this.at('fall', over, SPARE).way, start: [number, number] = [from[0], from[1]]; this.at('fall', over + (t - knees) * 1.3, SPARE); SPARE.way[0] += x - start[0]; SPARE.way[1] += z - start[1]; this.mix(SPARE, k, out); }
    }
    const flat = THREE.MathUtils.smoothstep(t, how === 'pitched' ? 0.6 : 0.95, how === 'pitched' ? 1 : 1.35); for (const [thigh, shin] of LEGS) out.turn[shin].slerp(out.turn[thigh], flat * 0.8); // the actor keeps a foot in the air
    out.way[0] *= 0.5; out.way[1] *= 0.5; // the actor dives two metres; a body in a fight drops nearer to where it stood
    return out;
  }
}
const SPARE = pose(), LEGS = [['thighL', 'shinL'], ['thighR', 'shinR']].map((l) => l.map((b) => BONES.indexOf(b as Bone)));
export type Down = 'pitched' | 'knees';

let pending: Promise<Motions | null> | undefined;
/** The file cannot be shared, so a copy of this project may lack it; then nobody acts, and the code alone moves them as before. */
export const loadMotions = () => (pending ??= fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/assets/models/moves.bin`).then(async (r) => (r.ok ? new Motions(await r.arrayBuffer()) : null)).catch(() => null));
