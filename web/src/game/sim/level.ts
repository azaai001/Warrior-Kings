import outpost from '../world/level.json';
import { CASTLE } from '../world/castle';
import { TOWN } from '../world/town';
import type { Supply } from './supplies';

type Box = [number, number, number, number, number];
type Circle = [number, number, number, number];
type Spot = [number, number];
/** All that the rules and the picture need to know about one place to fight. Lengths are metres; the middle is 0, 0. */
export interface Level {
  /** Half the width of the square people walk in. */
  half: number;
  spawns: { keep: Spot[]; gate: Spot[]; any: Spot[] }; points: Record<string, Spot>; sites: Record<'A' | 'B', Spot>;
  /** Boxes are x0, z0, x1, z1, height; circles x, z, radius, height. */
  colliders: { boxes: Box[]; circles: Circle[] };
  torches: { p: number[]; power: number }[]; supplies: readonly Supply[];
  /** What the guide calls the middle. */
  middle: string;
}
export const MAPS = {
  outpost: { name: 'The Outpost', about: 'They burned Benin City and carried its bronzes away. Now British soldiers hold an outpost on Benin’s red earth, with bronzes on its walls, and the warriors are through the gate. This battle is imagined. The burning, in 1897, was real.' },
  town: { name: 'The Town', about: 'The soldiers have driven a tank into a market town and pitched camp among its painted houses. The warriors come street by street to give it back to its people. This battle is imagined.' },
  castle: { name: 'The Castle', about: 'The warriors have followed the stolen bronzes over the sea, to an old castle in Britain. They are inside its walls. This battle is imagined. The bronzes really were carried there, and many have still not come home.' },
} as const;
export type MapId = keyof typeof MAPS;
export const MAP_IDS = Object.keys(MAPS) as MapId[];
/** The maps this copy of the game can draw. The models of all but the outpost are bought, so a copy may lack them (next.config.ts looks). */
export const OPEN_MAPS: MapId[] = process.env.PLACES === 'yes' ? MAP_IDS : ['outpost'];

const LEVELS: Record<MapId, Level> = {
  outpost: { ...(outpost as unknown as Level), half: 23, middle: 'Outpost yard', supplies: [
    // Two lie towards each end of the yard, so neither side has them to itself.
    { kind: 'arms', x: -19.5, z: 14.5, face: 1 }, { kind: 'arms', x: 19.5, z: -11.5, face: -1 },
    { kind: 'armour', x: 10.5, z: 14.5, face: -1 }, { kind: 'armour', x: -10.5, z: -7.5, face: 1 },
  ] },
  town: TOWN, castle: CASTLE,
};

/** The place being fought over. The match server never changes it: online matches are always at the outpost. */
export let level = LEVELS.outpost;
export let mapId: MapId = 'outpost';
const redo: (() => void)[] = [];
/** Work something out from the level now, and again whenever another map is opened. Runs in the order the modules load. */
export function perLevel(f: () => void) { redo.push(f); f(); }
/** Only between matches. */
export function openMap(id: MapId) { if (id === mapId) return; mapId = id; level = LEVELS[id]; for (const f of redo) f(); }
