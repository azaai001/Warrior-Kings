import type { Level } from '../sim/level';

/**
 * A map told as one list of what stands where. The rules take their colliders from it and render/place.ts draws it, so nothing can
 * block a shot where there is nothing to see. `pair` puts a twin, turned half way round the middle, so that neither side is favoured.
 */
type Part = [x0: number, z0: number, x1: number, z1: number, height: number];
/** What stops a body or a bullet in each model, as it stands unturned, its front towards +z. No entry here or in ROUND: only for show. */
const HOUSE: Part[] = [[-3.02, -3.02, 3.02, 3.02, 3.9]];
const SOLID: Partial<Record<string, Part[]>> = {
  house_pink: HOUSE, house_yellow: HOUSE, house_blue: HOUSE, house_green: HOUSE, house_tall: [[-3.02, -3.02, 3.02, 3.02, 7]], shack: [[-1.87, -1.55, 1.85, 1.57, 2.6]],
  barrier: [[-2.45, -0.75, -1.5, 0.35, 0.95], [-1.9, 0.1, 1.9, 1.05, 1.1], [1.5, -0.75, 2.45, 0.35, 0.95]], barrier_007: [[-2.7, -0.26, 2.7, 0.26, 1.07]], hesco: [[-0.65, -0.65, 0.65, 0.65, 1.32]],
  box: [[-0.7, -0.47, 0.7, 0.47, 0.78]], box_005: [[-0.78, -0.34, 0.78, 0.34, 0.68]], box_022: [[-0.7, -0.7, 0.7, 0.7, 1.32]], stonewall: [[-1.5, -0.22, 1.5, 0.22, 2]],
  generator: [[-0.9, -1.45, 0.9, 0.75, 1.7]], table: [[-1, -0.63, 1, 0.63, 0.9]], hedgehog: [[-0.45, -0.5, 0.45, 0.5, 1.1]], cloth_table: [[-0.48, -0.24, 0.48, 0.24, 0.74]], bricks: [[-0.69, -0.36, 0.69, 0.36, 0.76]],
  tent: [[-3.4, -4.6, -2.9, 4.4, 3], [2.9, -4.6, 3.4, 4.4, 3], [-3.2, 3.95, -1, 4.4, 3], [1, 3.95, 3.2, 4.4, 3]],
  tent_010: [[-3.2, -4.6, -2.7, 4.2, 2.8], [2.1, -4.2, 3.3, 3.6, 1.7], [2.7, -4.6, 3.3, 4.2, 2.8], [-2, -5.1, 2.4, -4.4, 2.8], [-2.8, 4, -1.1, 4.7, 2.8], [1.3, 4, 2.8, 4.7, 2.8]],
  tower: [[-2.2, -2.15, -1.6, -1.6, 9], [1.6, -2.15, 2.2, -1.6, 9], [-2.2, 1.6, -1.6, 2.15, 9], [1.6, 1.6, 2.2, 2.15, 9]],
  helicopter: [[-0.8, -4.2, 0.8, 1, 2.1], [-1.1, 1, 1.1, 6.6, 2.9], [-2.7, 1.3, 2.7, 2.6, 1.9], [-0.3, -6.4, 0.3, -4.2, 3]], tank: [[-2.26, -5.6, 2.26, 4, 1.75], [-1.9, -3.2, 1.9, 2.4, 3]], hummer: [[-1.2, -2.15, 1.2, 2.15, 1.75]], radiostation: [[-1.75, -3.6, 1.75, 2.1, 3.2]],
  // The castle.
  inner: [[-2.5, -1.35, 2.5, 1.25, 6.4]], smithy: [[-2.3, 0, 0.1, 1.2, 3.3], [0.2, 0.2, 1.8, 1, 1.5], [-2.6, 2.9, -2.3, 3.2, 2.6], [2.3, 2.9, 2.6, 3.2, 2.6]], leanto: [[-2.6, 2.9, -2.3, 3.2, 2.6], [2.3, 2.9, 2.6, 3.2, 2.6]],
  stall: [[-1.25, -0.6, 1.25, 0.55, 1.05]], cart: [[-0.94, -1.1, 0.94, 1.1, 1.3]], haycart: [[-0.94, -1.1, 0.94, 1.1, 1.6]], crate: [[-0.38, -0.27, 0.38, 0.27, 0.48]], sacks: [[-0.5, -0.28, 0.5, 0.28, 0.68]], trestle: [[-0.95, -0.4, 0.95, 0.4, 0.76]], logs: [[-0.47, -0.28, 0.47, 0.28, 0.4]], chest: [[-0.53, -0.27, 0.53, 0.27, 0.54]], trough: [[-0.52, -0.22, 0.52, 0.22, 0.42]],
};
/** Round things: radius and height. */
const ROUND: Partial<Record<string, [number, number]>> = {
  barrel: [0.33, 0.85], tires: [0.5, 1.03], firepit: [0.75, 0.55], sandpile: [0.6, 1.05], tank_blue: [0.5, 0.9], tank_black: [0.5, 1.04], tyre_flowers: [0.33, 0.45], bucket_plant: [0.25, 0.6],
  round_tower: [4.15, 15], drum: [3.2, 14], well: [0.98, 1.05], hay: [1.05, 1.3], cask: [0.32, 0.86], rain: [0.32, 0.86], anvil: [0.3, 0.88], grindstone: [0.4, 0.95], cresset: [0.16, 2.2], boulder: [0.66, 0.65], rock_1: [0.72, 0.95], rock_4: [0.68, 1.7], rock_6: [0.95, 1.45], pole: [0.16, 7],
};

export interface Place { kind: string; x: number; z: number; /** Quarter turns to the left. */ turn: number; /** How high it stands. */ y: number }
export class Layout {
  readonly places: Place[] = []; readonly boxes: Part[] = []; readonly circles: [number, number, number, number][] = [];
  put(kind: string, x: number, z: number, turn = 0, y = 0) {
    turn &= 3; this.places.push({ kind, x, z, turn, y });
    // As three.js turns things about the vertical: x to -z on the first quarter.
    const c = [1, 0, -1, 0][turn], s = [0, 1, 0, -1][turn], r = ROUND[kind]; if (r) this.circles.push([x, z, r[0], y + r[1]]);
    for (const [x0, z0, x1, z1, h] of SOLID[kind] ?? []) { const ax = x0 * c + z0 * s, az = z0 * c - x0 * s, bx = x1 * c + z1 * s, bz = z1 * c - x1 * s; this.boxes.push([x + Math.min(ax, bx), z + Math.min(az, bz), x + Math.max(ax, bx), z + Math.max(az, bz), y + h]); }
  }
  pair(kind: string, x: number, z: number, turn = 0, twin = kind, y = 0) { this.put(kind, x, z, turn, y); this.put(twin, -x, -z, turn + 2, y); }
  /** A wall right round the square: how far out its face is, and how high. */
  ring(at: number, high: number) { const far = at + 3; this.boxes.push([-far, -far, -at, far, high], [at, -far, far, far, high], [-far, -far, far, -at, high], [-far, at, far, far, high]); }
  colliders(): Level['colliders'] { return { boxes: this.boxes, circles: this.circles }; }
}
/** The same spots for the other side. */
export const across = (spots: [number, number][]) => spots.map(([x, z]) => [-x, -z] as [number, number]);
