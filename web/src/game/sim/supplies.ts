import { level, perLevel } from './level';

/** Crates in the yard. They stand open while there is something in them, and are filled again after `wait` seconds. */
export type SupplyKind = 'arms' | 'armour';
/** `face`: the way the open side looks along x, 1 or -1. */
export interface Supply { kind: SupplyKind; x: number; z: number; face: 1 | -1 }
export let SUPPLIES: readonly Supply[] = [];
export const SUPPLY = { reach: 1.75, wait: { arms: 30, armour: 45 }, deep: 0.56, wide: 0.96, high: 0.5 };
/** `soak`: the share of a blow the armour takes until it is worn out. It covers the body and legs, not the head. */
export const ARMOUR = { full: 75, soak: 0.6, /** Bots want it only below this share of their health. */ bots: 0.4 };
/** As the level's own boxes: x0, z0, x1, z1, height. */
export let supplyBoxes: [number, number, number, number, number][] = [];
perLevel(() => {
  SUPPLIES = level.supplies;
  supplyBoxes = SUPPLIES.map(({ x, z }) => [x - SUPPLY.deep / 2, z - SUPPLY.wide / 2, x + SUPPLY.deep / 2, z + SUPPLY.wide / 2, SUPPLY.high]);
});
