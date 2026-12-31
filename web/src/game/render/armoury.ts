import * as THREE from 'three';
import type { WeaponId } from '../sim/weapons';

/**
 * Bought guns, fitted by scripts/models/armoury.mjs. The file cannot be shared, so a copy of this project may lack it;
 * then `geo` is empty and the game draws its own guns.
 */
export interface Armoury { geo: Map<string, THREE.BufferGeometry>; skin: Partial<Record<BoughtGun, THREE.Material>> }
export type BoughtGun = 'ak' | 'shotgun' | 'revolver' | 'sawnoff' | 'm4' | 'optic' | 'dmr';
/** From packs of their own (scripts/models/m4.mjs, rifle.mjs), which a copy may have or lack apart from the rest. */
const PACKS: Record<string, readonly BoughtGun[]> = { armoury: ['ak', 'shotgun', 'revolver', 'sawnoff'], armoury_m4: ['m4', 'optic'], armoury_dmr: ['dmr'] };
type P3 = [number, number, number];
/** Which gun stands in for which weapon, and where its muzzle, the supporting hand and the sight line are. */
export const BOUGHT: Partial<Record<WeaponId, { body: BoughtGun; loose: string; muzzle: P3; fore: P3; sight: [number, number] }>> = {
  repeater: { body: 'ak', loose: 'akmag', muzzle: [0, 0.068, -0.63], fore: [0, 0.034, -0.31], sight: [0.142, 0.14] },
  carbine: { body: 'm4', loose: 'm4mag', muzzle: [0, 0.078, -0.587], fore: [0, 0.046, -0.29], sight: [0.147, 0.13] },
  marksman: { body: 'dmr', loose: 'dmrmag', muzzle: [0, 0.084, -0.573], fore: [0, 0.052, -0.3], sight: [0.1485, 0.13] },
  musket: { body: 'shotgun', loose: 'pump', muzzle: [0, 0.036, -0.8], fore: [0, -0.02, -0.345], sight: [0.07, 0.14] },
  revolver: { body: 'revolver', loose: 'drum', muzzle: [0, 0.068, -0.281], fore: [-0.012, -0.03, -0.03], sight: [0.102, 0.18] },
  sawnoff: { body: 'sawnoff', loose: 'barrels', muzzle: [0, 0.046, -0.478], fore: [0, -0.004, -0.3], sight: [0.066, 0.16] },
};

const done = new Map<string, Promise<Armoury>>();
/** Loads the bought guns once: their shapes, and the steel and wood baked for each of `guns`. All of a pack, or nothing. */
export function loadArmoury(load: (url: string) => Promise<{ scene: THREE.Object3D }>, picture: (url: string) => Promise<THREE.Texture>, guns: readonly BoughtGun[] = ['ak', 'shotgun', 'revolver', 'sawnoff', 'm4', 'optic', 'dmr']): Promise<Armoury> {
  const base = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/assets`;
  const skin = async (gun: string) => {
    const [map, normalMap, arm] = await Promise.all(['diff', 'nor', 'arm'].map((k) => picture(`${base}/tex/armoury_${gun}_${k}.ktx2`)));
    for (const t of [map, normalMap, arm]) t.anisotropy = 8;
    // The pictures are stored top row first, so the green of the normals runs the other way.
    return new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(1, -1), aoMap: arm, roughnessMap: arm, metalnessMap: arm, roughness: 1, metalness: 1, envMapIntensity: 1.6 });
  };
  const key = guns.join(); let all = done.get(key); if (all) return all;
  const pack = (file: string, some: readonly BoughtGun[]) => !some.length ? Promise.resolve<Armoury>({ geo: new Map(), skin: {} }) : load(`${base}/models/${file}.glb`).then(async (g): Promise<Armoury> => {
    const skins = await Promise.all(some.map(async (n) => [n, await skin(n)] as const));
    return { geo: new Map(g.scene.children.map((o) => [(o.userData.name ?? o.name) as string, (o as THREE.Mesh).geometry])), skin: Object.fromEntries(skins) };
  }).catch((): Armoury => ({ geo: new Map(), skin: {} }));
  done.set(key, (all = Promise.all(Object.entries(PACKS).map(([file, own]) => pack(file, guns.filter((n) => own.includes(n))))).then((all) => ({ geo: new Map(all.flatMap((a) => [...a.geo])), skin: Object.assign({}, ...all.map((a) => a.skin)) }))));
  return all;
}
