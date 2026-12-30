/** Benin City as numbers: shared by the simulation (collision, paths) and the renderer. Metres; +Z is south, towards the gate. */
import { hypot } from './exact';
import { RIVERSIDE, SOUTH } from './road';
export type Vec = [number, number];
/** x0, z0, x1, z1, height. Anything taller than a man stops shots as well as feet. */
export type Box = [number, number, number, number, number];
export type Circle = [number, number, number, number];

export const GATE = 3.4;
export interface House { x: number; z: number; w: number; d: number; h: number; turn: boolean }
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rnd = seeded(1897);
export const HOUSES: House[] = [];
for (const s of [-1, 1]) for (const x of [14, 26.5, 38]) for (const z of [-19, -7, 20, 31.5]) HOUSES.push({ x: s * (x + rnd() * 0.8), z: z + rnd() * 0.8 - 0.4, w: 8 + rnd() * 1.4, d: 7 + rnd() * 1.6, h: 2.9 + rnd() * 0.7, turn: rnd() > 0.5 });

export const STALLS: { x: number; z: number; r: number; hue: number }[] = [[11, 5], [17, 5.2], [23, 4.8], [11.5, 11.6], [18, 11.8], [-12, 5], [-18, 5.4], [-13, 11.6]].map(([x, z], i) => ({ x, z, r: z > 8 ? Math.PI : 0, hue: i % 4 }));
export const LAMPS: Vec[] = [[-5.6, 34], [5.6, 27], [-5.6, 14.6], [5.6, 14.6], [-5.6, 1.4], [5.6, 1.4], [-5.6, -13], [5.6, -13], [-5.6, -25.5], [5.6, -25.5], [-12, -33], [12, -33], [-12, -46], [12, -46]];
export const PALMS: [number, number, number][] = ([[-7.6, 25.6], [7.8, 36], [7.6, -1.4], [-7.8, -12.6], [30, 8.4], [-24, 8.6], [-31, 7], [-28, -40], [28, -42], [-20, -34], [22, -33], [33, 26], [-32.6, 25.6], [32.4, -13], [-32.4, -13]] as Vec[]).map(([x, z]) => [x, z, 7 + rnd() * 4]);
export const ALTAR: Vec = [0, -49.5];
export const PALACE = { x: 24, z0: -67, z1: -55, h: 6.2, wallZ: -29.5, wallX: 35 };
export const COLUMNS: Vec[] = [-20, -15, -10, -5, 5, 10, 15, 20].map((x) => [x, -52.4]);
export const CAMPS: Vec[] = [[-19, 82], [21, 96], [0, 114]];
export const BOUNDS = { x0: -44, z0: -53.2, x1: 44, z1: 126 };

/** The land south of the moat: forest with a road and three clearings. */
export const TREES: [number, number, number, number][] = [];
for (let tries = 0; TREES.length < 74 && tries < 900; tries++) {
  const x = -44 + rnd() * 88, z = 64 + rnd() * 64;
  if (Math.abs(x) < 6.5 || CAMPS.some(([cx, cz]) => hypot(x - cx, z - cz) < 11) || TREES.some((t) => hypot(t[0] - x, t[1] - z) < 4.2) || (z < 70 && Math.abs(x) < 16)) continue;
  TREES.push([x, z, 9 + rnd() * 9, rnd()]);
}

export const BOXES: Box[] = [
  [-52, 40, -GATE, 45, 7], [GATE, 40, 52, 45, 7], [-8.4, 38.4, -GATE, 46.6, 11], [GATE, 38.4, 8.4, 46.6, 11],
  [-52, -80, -46, 45, 7], [46, -80, 52, 45, 7], [-52, -80, 52, -74, 7],
  [-70, 46.6, -GATE - 0.2, 59.6, 0.6], [GATE + 0.2, 46.6, 70, 59.6, 0.6],
  [-PALACE.wallX, -31, -3.8, -28.4, 5], [3.8, -31, PALACE.wallX, -28.4, 5], [-37, -76, -PALACE.wallX, -28.4, 5], [PALACE.wallX, -76, 37, -28.4, 5],
  [-PALACE.x, PALACE.z0, PALACE.x, PALACE.z1, PALACE.h], [-3, -51.6, 3, -50.2, 1.1],
  ...HOUSES.map((h): Box => [h.x - h.w / 2, h.z - h.d / 2, h.x + h.w / 2, h.z + h.d / 2, h.h]),
  ...STALLS.map((s): Box => [s.x - 1.5, s.z - 0.6, s.x + 1.5, s.z + 0.6, 1.1]),
  ...SOUTH.boxes,
];
export const CIRCLES: Circle[] = [...LAMPS.map(([x, z]): Circle => [x, z, 0.28, 3]), ...PALMS.map(([x, z]): Circle => [x, z, 0.34, 7]), ...COLUMNS.map(([x, z]): Circle => [x, z, 0.5, 5]), ...TREES.map(([x, z]): Circle => [x, z, 0.55, 9])];

/** The Berlin conference room, far away from the city on the same plane. */
export const HALL = { x: 500, z: 0, w: 9, d: 13 };
const HALL_BOXES: Box[] = [[492, -1.7 - 4, 508, -1.7 - 4, 0], [500 - 1.7, -4.6, 500 + 1.7, 4.6, 0.8]];

export interface Map2D { boxes: Box[]; circles: Circle[]; bounds: { x0: number; z0: number; x1: number; z1: number } }
export const CITY: Map2D = { boxes: BOXES, circles: CIRCLES, bounds: BOUNDS };
export const ROOM: Map2D = { boxes: HALL_BOXES.slice(1), circles: [], bounds: { x0: 500 - 4.2, z0: -6.2, x1: 500 + 4.2, z1: 6.2 } };

/**
 * The outer wall of the whole city, clockwise from the south gate's right. The story is played on the great street and in
 * the palace; the rest is seen from there. The shape follows drawings of old Benin: a straight south front, a wide body.
 */
export const WALL: Vec[] = [[54, 42.5], [80, 34], [101, 12], [108, -22], [103, -60], [88, -96], [58, -121], [16, -131], [-30, -128], [-66, -112], [-92, -82], [-104, -44], [-100, -6], [-82, 28], [-54, 42.5]];
/** Nine gates: the great one, and eight more where roads leave. */
export const GATES: Vec[] = [[0, 42.5], ...[1, 3, 4, 6, 8, 9, 11, 12].map((i): Vec => [(WALL[i][0] + WALL[i + 1][0]) / 2, (WALL[i][1] + WALL[i + 1][1]) / 2])];
/** Metres outside the wall; negative inside. */
export function beyond(x: number, z: number) {
  let d = Infinity, inside = false;
  WALL.forEach(([ax, az], i) => {
    const [bx, bz] = WALL[(i + 1) % WALL.length], ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez))); d = Math.min(d, hypot(x - ax - ex * t, z - az - ez * t));
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  });
  return inside ? -d : d;
}

/** Blocks of the wider city in straight rows, with broad avenues between them. Seen, not walked. */
const COL = 9.8, ROW = 8.4, FIRST = 53, isRow = (j: number) => j % 7 !== 0;
export const inBlock = (x: number, z: number) => Math.round((Math.abs(x) - FIRST) / COL) !== 2 && isRow(Math.round((z - 8) / ROW));
export const LOTS: Vec[] = [];
for (const s of [-1, 1]) for (let i = -1; i <= 5; i++) for (let j = -16; j <= 3; j++) { const x = s * (FIRST + i * COL), z = 8 + j * ROW; if (i !== 2 && isRow(j) && beyond(x, z) < -7 && (i >= 0 || z < -124)) LOTS.push([x, z]); }

/** Gelegele, a waterside on the Benin River. Forest to the north, water to the south, one long jetty. */
export const SHORE = 12, JETTY = { x: 2.4, z: 31 };
export const HUTS: House[] = ([[-15, -8], [-27, -13], [-30, -1], [14, -20], [27, -11], [-13, -25], [27, -27], [-27, -30], [13, -34]] as Vec[]).map(([x, z], i) => ({ x, z, w: 6.4 + (i % 3) * 0.6, d: 5.2 + (i % 2) * 0.7, h: 2.5, turn: i % 2 === 0 }));
/** Open sheds where oil and cloth change hands, and stacks of casks. */
export const SHEDS: Vec[] = [[13, -4], [23, 0.5], [-11, 2.5]], CASKS: Vec[] = [[8, 6.5], [-7.4, 7], [18.5, 7.5]];
export const RIVER_PALMS: [number, number, number][] = ([[-20, 8], [28, 8], [7, -11], [-6.5, -15], [33, -4], [-34, 7], [20, -15], [-21, -20], [6.4, -27]] as Vec[]).map(([x, z], i) => [x, z, 7 + ((i * 37) % 10) * 0.35]);
export const RIVER_TREES: [number, number, number, number][] = [];
for (let tries = 0; RIVER_TREES.length < 60 && tries < 900; tries++) {
  const x = -42 + rnd() * 84, z = -66 + rnd() * 66;
  if (Math.abs(x) < 5 || (z > -40 && Math.abs(x) < 35) || RIVER_TREES.some((t) => hypot(t[0] - x, t[1] - z) < 4)) continue;
  RIVER_TREES.push([x, z, 9 + rnd() * 8, rnd()]);
}
export const RIVER: Map2D = {
  boxes: [[-70, SHORE + 0.6, -JETTY.x, 140, 0.6], [JETTY.x, SHORE + 0.6, 70, 140, 0.6], [-JETTY.x, JETTY.z, JETTY.x, 140, 0.6], ...HUTS.map((h): Box => [h.x - h.w / 2, h.z - h.d / 2, h.x + h.w / 2, h.z + h.d / 2, h.h]), ...SHEDS.map(([x, z]): Box => [x - 1.3, z - 0.6, x + 1.3, z + 0.6, 0.95]), ...CASKS.map(([x, z]): Box => [x - 1.1, z - 0.7, x + 1.1, z + 0.7, 1.5]), ...RIVERSIDE.boxes],
  circles: [...RIVER_PALMS.map(([x, z]): Circle => [x, z, 0.34, 7]), ...RIVER_TREES.map(([x, z]): Circle => [x, z, 0.55, 9])],
  bounds: { x0: -38, z0: -60, x1: 38, z1: JETTY.z },
};

export function slide(m: Map2D, p: { x: number; z: number }, r: number) {
  for (let pass = 0; pass < 2; pass++) {
    let moved = false;
    for (const b of m.boxes) {
      const x0 = b[0], z0 = b[1], x1 = b[2], z1 = b[3]; if (p.x <= x0 - r || p.x >= x1 + r || p.z <= z0 - r || p.z >= z1 + r) continue; // most are far away, and a whole town asks every step
      const cx = Math.max(x0, Math.min(p.x, x1)), cz = Math.max(z0, Math.min(p.z, z1)), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue; moved = true;
      if (d2 > 1e-9) { const d = Math.sqrt(d2); p.x += (dx * (r - d)) / d; p.z += (dz * (r - d)) / d; } else {
        const out = [p.x - x0, x1 - p.x, p.z - z0, z1 - p.z], k = out.indexOf(Math.min(...out));
        if (k === 0) p.x = x0 - r; else if (k === 1) p.x = x1 + r; else if (k === 2) p.z = z0 - r; else p.z = z1 + r;
      }
    }
    for (const c of m.circles) { const x = c[0], z = c[1], min = r + c[2], dx = p.x - x, dz = p.z - z; if (Math.abs(dx) >= min || Math.abs(dz) >= min) continue; const d = hypot(dx, dz); if (d < min && d > 1e-6) { moved = true; p.x = x + (dx / d) * min; p.z = z + (dz / d) * min; } }
    if (!moved) break;
  }
  p.x = Math.max(m.bounds.x0, Math.min(m.bounds.x1, p.x)); p.z = Math.max(m.bounds.z0, Math.min(m.bounds.z1, p.z));
}

/** How far a level shot at height `y` travels from a to b before hitting something: 0..1, 1 = clear. */
export function clear(m: Map2D, ax: number, az: number, bx: number, bz: number, y = 1.4): number {
  const dx = bx - ax || 1e-9, dz = bz - az || 1e-9; let best = 1;
  for (const [x0, z0, x1, z1, h] of m.boxes) {
    if (h < y) continue;
    const a = (x0 - ax) / dx, b = (x1 - ax) / dx, c = (z0 - az) / dz, d = (z1 - az) / dz, t0 = Math.max(Math.min(a, b), Math.min(c, d)), t1 = Math.min(Math.max(a, b), Math.max(c, d));
    if (t0 <= t1 && t1 > 0 && t0 < best) best = Math.max(0, t0);
  }
  const l2 = dx * dx + dz * dz;
  for (const [x, z, r] of m.circles) { const t = ((x - ax) * dx + (z - az) * dz) / l2; if (t > 0 && t < best && hypot(ax + dx * t - x, az + dz * t - z) < r) best = t; }
  return best;
}

/** Shortest-path directions to one goal over a 1.5 m grid, so nobody gets stuck behind a house. */
const CELL = 1.5;
export class Paths {
  private w: number; private h: number; private solid: Uint8Array; private fields = new Map<number, Int32Array>();
  /** Only what is thinner than a cell can lie between two open cells, so only that is looked for. */
  private thin: Map2D;
  constructor(private m: Map2D) {
    this.thin = { ...m, boxes: m.boxes.filter(([x0, z0, x1, z1]) => Math.min(x1 - x0, z1 - z0) < CELL), circles: [] };
    const b = m.bounds; this.w = Math.ceil((b.x1 - b.x0) / CELL) + 1; this.h = Math.ceil((b.z1 - b.z0) / CELL) + 1; this.solid = new Uint8Array(this.w * this.h);
    // A fence is thinner than a cell, so it is widened until it cannot fall between two rows of the grid.
    const wide = m.boxes.map(([x0, z0, x1, z1]): Box => { const R = Math.max(0.55, (CELL - x1 + x0) / 2 + 0.01), Q = Math.max(0.55, (CELL - z1 + z0) / 2 + 0.01); return [x0 - R, z0 - Q, x1 + R, z1 + Q, 0]; });
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) {
      const x = b.x0 + i * CELL, z = b.z0 + j * CELL;
      if (wide.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1) || m.circles.some(([cx, cz, r]) => hypot(x - cx, z - cz) < r + 0.4)) this.solid[j * this.w + i] = 1;
    }
  }
  private cell(x: number, z: number) {
    const b = this.m.bounds, i = Math.max(0, Math.min(this.w - 1, Math.round((x - b.x0) / CELL))), j = Math.max(0, Math.min(this.h - 1, Math.round((z - b.z0) / CELL)));
    if (!this.solid[j * this.w + i]) return j * this.w + i;
    // The nearest open cell on this side of whatever is in the way.
    let any = -1;
    for (let r = 1; r < 5; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const a = i + di, c = j + dj; if (Math.max(Math.abs(di), Math.abs(dj)) !== r || a < 0 || c < 0 || a >= this.w || c >= this.h || this.solid[c * this.w + a]) continue;
      if (clear(this.thin, x, z, b.x0 + a * CELL, b.z0 + c * CELL, 0) === 1) return c * this.w + a; if (any < 0) any = c * this.w + a;
    }
    return any < 0 ? j * this.w + i : any;
  }
  private field(goal: number) {
    let f = this.fields.get(goal);
    if (f) return f;
    f = new Int32Array(this.w * this.h).fill(-1); f[goal] = goal;
    const q = [goal];
    for (let k = 0; k < q.length; k++) {
      const c = q[k], i = c % this.w, j = (c - i) / this.w;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const a = i + di, b = j + dj, n = b * this.w + a;
        if (a < 0 || b < 0 || a >= this.w || b >= this.h || f[n] >= 0 || this.solid[n] || (di && dj && (this.solid[j * this.w + a] || this.solid[b * this.w + i]))) continue;
        f[n] = c; q.push(n);
      }
    }
    if (this.fields.size > 40) this.fields.delete(this.fields.keys().next().value!);
    this.fields.set(goal, f);
    return f;
  }
  /** Unit direction to walk from a towards b. */
  steer(ax: number, az: number, bx: number, bz: number): Vec {
    let tx = bx, tz = bz;
    if (clear(this.m, ax, az, bx, bz, 0) < 1) {
      const f = this.field(this.cell(bx, bz)), b = this.m.bounds; let c = this.cell(ax, az);
      for (let k = 0; k < 3 && f[c] >= 0; k++) { const n = f[c]; if (clear(this.thin, ax, az, b.x0 + (n % this.w) * CELL, b.z0 + Math.floor(n / this.w) * CELL, 0) < 1) break; c = n; } // no cutting corners through a fence
      if (f[c] >= 0) { tx = b.x0 + (c % this.w) * CELL; tz = b.z0 + Math.floor(c / this.w) * CELL; }
    }
    const d = hypot(tx - ax, tz - az) || 1;
    return [(tx - ax) / d, (tz - az) / d];
  }
  /** Points along the walk from a towards b, one every `step` metres, kept off the walls. Ends at b or after `reach` metres. */
  route(ax: number, az: number, bx: number, bz: number, reach = 24, step = 0.6): Vec[] {
    const p = { x: ax, z: az }, out: Vec[] = [];
    for (let k = 0; k < reach / step && hypot(bx - p.x, bz - p.z) > step; k++) { const [x, z] = this.steer(p.x, p.z, bx, bz); p.x += x * step; p.z += z * step; slide(this.m, p, 0.45); out.push([p.x, p.z]); }
    return out;
  }
}
