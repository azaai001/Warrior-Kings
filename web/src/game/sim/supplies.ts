/** Crates in the yard. They stand open while there is something in them, and are filled again after `wait` seconds. */
export type SupplyKind = 'arms' | 'armour';
/** `face`: the way the open side looks along x, 1 or -1. Two lie towards each end of the yard, so neither side has them to itself. */
export interface Supply { kind: SupplyKind; x: number; z: number; face: 1 | -1 }
export const SUPPLIES: readonly Supply[] = [
  { kind: 'arms', x: -19.5, z: 14.5, face: 1 }, { kind: 'arms', x: 19.5, z: -11.5, face: -1 },
  { kind: 'armour', x: 10.5, z: 14.5, face: -1 }, { kind: 'armour', x: -10.5, z: -7.5, face: 1 },
];
export const SUPPLY = { reach: 1.75, wait: { arms: 30, armour: 45 }, deep: 0.56, wide: 0.96, high: 0.5 };
/** `soak`: the share of a blow the armour takes until it is worn out. It covers the body and legs, not the head. */
export const ARMOUR = { full: 75, soak: 0.6, /** Bots want it only below this share of their health. */ bots: 0.4 };
/** As the level's own boxes: x0, z0, x1, z1, height. */
export const supplyBoxes = SUPPLIES.map(({ x, z }): [number, number, number, number, number] => [x - SUPPLY.deep / 2, z - SUPPLY.wide / 2, x + SUPPLY.deep / 2, z + SUPPLY.wide / 2, SUPPLY.high]);
