import type { Level } from '../sim/level';
import { Layout, across } from './layout';

/** The castle: a cobbled yard inside high walls, a gatehouse at either end and a round tower in every corner. The points keep the names the herald speaks. */
const HALF = 30, WALL = 29.4, t = new Layout();
export const CASTLE_PLACES = t.places;

t.put('firepit', 0, 0);
// One gatehouse shows the yard its front, with the two drums, and the other its back.
t.put('gatehouse', 0, -WALL - 9.9, 0); t.put('gatehouse', 0, WALL, 0); t.circles.push([-5.6, -WALL, 3.3, 14], [5.6, -WALL, 3.3, 14]);
for (const x of [-14, -24, 14, 24]) { t.put('curtain', x, -WALL, 2); t.put('curtain', x, WALL, 0); }
for (const z of [-20, -10, 0, 10, 20]) { t.put('curtain', -WALL, z, 3); t.put('curtain', WALL, z, 1); }
for (const x of [-1, 1]) for (const z of [-1, 1]) t.put('round_tower', x * 29.6, z * 29.6, 0);
// What is left of older walls inside.
t.pair('inner', 17.6, -7.4, 0); t.pair('inner', -17, -8.2, 0); t.pair('inner', -11.4, -12.6, 0); t.pair('inner', 12.4, -11.4, 1); t.pair('inner', -20.4, -15.4, 1); t.pair('inner', 7.4, -19.4, 0);
// The smithy in the west is the workshop; the stores stand in the east.
t.put('smithy', -23.8, 0.4, 1); t.put('leanto', 23.8, -0.4, 3); t.put('anvil', -20.4, -1); t.put('trough', -20.6, 2.2, 1); t.put('grindstone', -21.4, 4.6, 1); t.put('logs', -23, 5, 0); t.put('trestle', -22.6, -4.6, 0);
t.put('sacks', 22.8, 0.8, 1); t.put('cask', 22.6, -1.4); t.put('cask', 23.2, -2); t.put('sack', 22.2, 1.8); t.put('crate', 21.4, -4.6, 1); t.put('crate', 21.4, -4.6, 0, 0.48); t.put('chest', 22.6, 4.6, 0); t.put('cask', 20.4, -2.2);
t.put('spears', 28.9, 4, 3); t.put('spears', -28.9, -4, 1);
// Cover in the yard.
t.pair('inner', 0, -15.2, 0); t.pair('stall', -1.2, -12.2, 0); t.put('well', -5.4, 3.8, 0); t.put('haycart', 5.4, -3.8, 1); t.pair('haycart', -5.4, -7.6, 0, 'cart'); t.pair('hay', 13.6, -4.2); t.pair('sheaf', 15.2, -5.2); t.pair('sheaf', 15.5, -4.5, 1);
t.pair('trestle', -13.4, -3.6, 1); t.pair('settle', -12.4, -3.6, 1); t.pair('stool', -14.4, -3.2); t.pair('cask', -14.6, -10.4); t.pair('cask', -15.3, -10.8); t.pair('rain', 10.4, -9); t.pair('crate', -8.2, -10.4, 0); t.pair('crate', -8.2, -10.4, 1, 'crate', 0.48); t.pair('sacks', -7.2, -10.6, 1); t.pair('cart', -15.2, -20.4, 1, 'haycart'); t.pair('hay', -24.4, -10.2); t.pair('stall', 20.6, -15.6, 3); t.pair('crate', 18.8, -17.8, 0); t.pair('sacks', 19.8, -13.2, 0); t.pair('apples', 19.4, -14.4); t.pair('trestle', 1.8, -20.8, 0); t.pair('cask', 3.4, -21); t.pair('rock_6', -26.4, -17); t.pair('rock_1', 2.9, -9.4, 1); t.pair('rock_4', 16.4, -24.4); t.pair('logs', 25.4, -21, 1); t.pair('block', 24.4, -21); t.pair('bucket', 24.9, -19.8); t.pair('chest', 9.8, -21.4, 0); t.pair('cask', 12.6, -8.2); t.pair('trough', -9.6, -14.6, 0);
// Fire on posts, and the arms of the garrison on its walls.
t.pair('cresset', -9.6, -4.6); t.pair('cresset', 9.4, -14.2); t.pair('cresset', -17.4, -17.4); t.pair('ladder', -28.8, 12, 1);
for (const x of [-14, 14]) { t.put('drape', x, -WALL + 0.12, 0, 6); t.put('drape', x, WALL - 0.12, 2, 6); } for (const z of [-15, 15]) { t.put('arms', -WALL + 0.1, z, 1, 5.6); t.put('arms', WALL - 0.1, z, 3, 5.6); }
t.ring(WALL, 8.4);

const keep: [number, number][] = [[-1.6, -25.6], [0, -26.2], [1.6, -25.6], [-12, -26.6], [13, -26.6], [-19.5, -26.2]], cressets: [number, number][] = [[-9.6, -4.6], [9.4, -14.2], [-17.4, -17.4]];
export const CASTLE: Level = {
  half: HALF, middle: 'Castle yard',
  spawns: { keep, gate: across(keep), any: [...keep, ...across(keep), [-27, -5], [27, 5], [-26, 20], [26, -14]] },
  points: { A: [-16.8, 0.6], B: [0, 2.6], C: [16.8, -0.6] }, sites: { A: [-16.8, 0.6], B: [16.8, -0.6] },
  colliders: t.colliders(), torches: [{ p: [0, 0.55, 0], power: 2.4 }, { p: [-25, 1.1, 1.6], power: 1.2 }, ...[...cressets, ...across(cressets)].map(([x, z]) => ({ p: [x, 2.25, z], power: 1.4 }))],
  supplies: [{ kind: 'arms', x: -28.4, z: -7.4, face: 1 }, { kind: 'arms', x: 28.4, z: 7.4, face: -1 }, { kind: 'armour', x: 9.2, z: -6.4, face: -1 }, { kind: 'armour', x: -9.2, z: 6.4, face: 1 }],
};
