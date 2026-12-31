import type { Level } from '../sim/level';
import { Layout, across } from './layout';

/** The town: a market street of painted houses and tin shacks, where an army has made its camp. The points keep the names the herald speaks. */
const HALF = 30, WALL = 29.4, t = new Layout();
export const TOWN_PLACES = t.places;

t.put('firepit', 0, 0);
// Houses at the four corners of the square.
t.pair('house_pink', -10.4, -11.4, 0, 'house_yellow'); t.pair('house_tall', 10.4, -11.4, 0, 'house_blue'); t.pair('house_green', -21.4, -14.4, 0, 'house_pink');
t.pair('shack', -23.6, -5.6, 0); t.pair('shack', 17.6, -9.6, 3); t.pair('awning', -11.9, -8.4, 0, 'awning', 2.75); t.pair('awning', 11.9, -8.4, 0, 'awning', 2.75);
// What the army brought: a tank and a helicopter across the street, a tent at two corners and a watchtower at the others.
t.put('tank', 0.8, -18.2, 1); t.put('helicopter', -0.8, 18.2, 1);
t.pair('tent', 22.4, -20.4, 3, 'tent_010'); t.pair('tower', -26, -25, 0); t.pair('hummer', 25.6, -9.6, 0); t.pair('radiostation', 9.8, -24.9, 1, 'box_022');
// The workshop in the west, the storehouse in the east.
t.pair('generator', -24.6, 0.6, 1, 'box_022'); t.pair('table', -20.4, 3.6, 0); t.pair('box', -19.6, -3.4, 1, 'box_005'); t.pair('barrel', -21.4, -2.2); t.pair('barrel', -20.8, -1.5); t.pair('tires', -26.6, 3.4, 0, 'barrel'); t.pair('tires', -25.7, 4.1, 0, 'barrel'); t.pair('kitchen', -16.6, 6.4, 1, 'tarp');
t.pair('box_005', 23.4, -1.6, 0); t.pair('box_005', 23.4, -1.6, 0, 'box_005', 0.68); t.pair('bricks', 19, -4.2, 0); t.pair('gas', -19.2, 3.5, 0, 'can_yellow');
// Cover in the square and along the street.
t.pair('tarp', -6, -2.8, 1); t.pair('cloth_table', -5.6, -2.6, 0); t.pair('bottles', -5.4, -2.6, 0, 'can_blue', 0.74); t.pair('chair', -5.4, -1.6, 2, 'white_chair'); t.pair('white_chair', -6.7, -3.4, 1, 'chair');
t.pair('barrier_007', 2.6, -6.4, 0); t.pair('stonewall', -13.6, -2, 1); t.pair('stonewall', 12.4, -3.4, 0); t.pair('hesco', -4.4, -10.2, 0); t.pair('hesco', -4.4, -11.5, 1); t.pair('hesco', 4.6, -13.2, 2); t.pair('barrier', -15.8, -20.6, 0); t.pair('hedgehog', 3.6, -23); t.pair('hedgehog', -5.6, -22.6, 1); t.pair('box_022', -16, -15.4, 0);
t.pair('hesco', 27.4, -14.6, 0); t.pair('hesco', 16, -16.4, 1);
t.pair('rock_6', -27, 22, 1); t.pair('rock_4', 13, -27.4); t.pair('rock_1', -7.6, -20.8, 2);
// What people live with.
t.pair('sandpile', 15.2, -13.4); t.pair('cement', 14.2, -12.5, 1); t.pair('tank_blue', -14.2, -9.4, 0, 'tank_black'); t.pair('pole', -7, -6.4, 0); t.pair('pole', 27.9, -16.6, 3); t.pair('banana', -27.6, -10.4); t.pair('banana', 27.8, -4.4); t.pair('bucket_plant', -8.2, -7.8); t.pair('tyre_flowers', 8.4, -7.8); t.pair('tap', -27.4, 8.6, 1); t.pair('can_yellow', -26.4, 9.9, 1); t.pair('can_blue', -26.2, 7.6); t.pair('milk_crate', 13.6, -7.9); t.pair('bench', 9.6, -8, 0);
t.pair('post', -17.4, -10.7); t.pair('post', -14.4, -10.7); t.pair('laundry', -15.9, -10.7, 0, 'sheets', 2.1); t.pair('firewood', -20.9, -7.2, 0);
// The wall round it all, and the streets beyond.
for (let i = 0; i < 20; i++) { const at = -28.5 + 3 * i, k = ['wall_brick', 'wall_pink', 'wall_brick', 'wall_green', 'wall_brick'][(i * 3) % 5]; t.pair(k, at, -WALL, 0); t.pair(k, -WALL, at, 1); }
for (const [i, at] of [-31, -20, -9, 3, 14, 26].entries()) { const k = ['far_pink', 'far_tall', 'far_yellow'][i % 3]; t.pair(k, at, -36 - (i % 2) * 3, i, k); t.pair(k, -36 - ((i + 1) % 2) * 3, at, i + 1, k); }
t.ring(WALL, 2.9);

const keep: [number, number][] = [[-2.6, -26.4], [0, -26.8], [2.6, -26.4], [-9, -26.4], [-14, -26.8], [-19.4, -26]];
export const TOWN: Level = {
  half: HALF, middle: 'Market square',
  spawns: { keep, gate: across(keep), any: [...keep.slice(0, 5), ...across(keep.slice(0, 5)), [-27, -19], [27, 19], [-14.6, 24], [14.6, -20.8]] },
  points: { A: [-17, 0.4], B: [0, 2.6], C: [17, -0.4] }, sites: { A: [-17, 0.4], B: [17, -0.4] },
  colliders: t.colliders(), torches: [{ p: [0, 0.55, 0], power: 2.4 }, { p: [-16.6, 1.9, 6.4], power: 0.8 }, { p: [16.6, 1.9, -6.4], power: 0.8 }],
  supplies: [{ kind: 'arms', x: -27.6, z: -14, face: 1 }, { kind: 'arms', x: 27.6, z: 14, face: -1 }, { kind: 'armour', x: 7.4, z: -4.6, face: -1 }, { kind: 'armour', x: -7.4, z: 4.6, face: 1 }],
};
