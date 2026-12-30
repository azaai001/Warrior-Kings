import * as THREE from 'three';
import type { WeaponId } from '../sim/weapons';

/**
 * Bought guns, fitted by scripts/models/armoury.mjs. The file cannot be shared, so a copy of this project may lack it;
 * then `geo` is empty and the game draws its own guns.
 */
export interface Armoury { geo: Map<string, THREE.BufferGeometry>; ak: THREE.Material; shotgun: THREE.Material }
type P3 = [number, number, number];
/** Which gun stands in for which weapon, and where its muzzle, the supporting hand and the sight line are. */
export const BOUGHT: Partial<Record<WeaponId, { body: string; loose: string; muzzle: P3; fore: P3; sight: [number, number] }>> = {
  repeater: { body: 'ak', loose: 'akmag', muzzle: [0, 0.068, -0.63], fore: [0, 0.034, -0.31], sight: [0.142, 0.14] },
  musket: { body: 'shotgun', loose: 'pump', muzzle: [0, 0.036, -0.8], fore: [0, -0.02, -0.345], sight: [0.07, 0.14] },
};

let done: Promise<Armoury> | undefined;
/** Loads the bought guns once, for both games: their shapes, and the steel and wood baked for each. All of it, or nothing. */
export function loadArmoury(load: (url: string) => Promise<{ scene: THREE.Object3D }>, picture: (url: string) => Promise<THREE.Texture>): Promise<Armoury> {
  const base = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/assets`;
  const skin = async (gun: string) => {
    const [map, normalMap, arm] = await Promise.all(['diff', 'nor', 'arm'].map((k) => picture(`${base}/tex/armoury_${gun}_${k}.ktx2`)));
    for (const t of [map, normalMap, arm]) t.anisotropy = 4;
    // The pictures are stored top row first, so the green of the normals runs the other way.
    return new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(1, -1), aoMap: arm, roughnessMap: arm, metalnessMap: arm, roughness: 1, metalness: 1, envMapIntensity: 1.6 });
  };
  return (done ??= load(`${base}/models/armoury.glb`).then(async (g) => {
    const [ak, shotgun] = await Promise.all([skin('ak'), skin('shotgun')]);
    return { geo: new Map(g.scene.children.map((o) => [(o.userData.name ?? o.name) as string, (o as THREE.Mesh).geometry])), ak, shotgun };
  }).catch(() => ({ geo: new Map(), ak: new THREE.MeshStandardMaterial(), shotgun: new THREE.MeshStandardMaterial() })));
}
