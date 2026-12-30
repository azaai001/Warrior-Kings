import * as THREE from 'three';
import type { WeaponId } from '../sim/weapons';

/**
 * Bought guns, fitted by scripts/models/armoury.mjs. The file cannot be shared, so a copy of this project may lack it;
 * then `geo` is empty and the game draws its own guns.
 */
export interface Armoury { geo: Map<string, THREE.BufferGeometry>; metal: THREE.Material; wood: THREE.Material }
type P3 = [number, number, number];
/** Which gun stands in for which weapon, and where its muzzle, the supporting hand and the sight line are. */
export const BOUGHT: Partial<Record<WeaponId, { body: string; loose: string; muzzle: P3; fore: P3; sight: [number, number] }>> = {
  repeater: { body: 'ak', loose: 'akmag', muzzle: [0, 0.068, -0.63], fore: [0, 0.034, -0.31], sight: [0.142, 0.14] },
  musket: { body: 'shotgun', loose: 'pump', muzzle: [0, 0.036, -0.8], fore: [0, -0.02, -0.345], sight: [0.07, 0.14] },
};

/** A small grey picture that repeats: `f` gives its brightness, 0..1. */
function picture(w: number, h: number, f: (x: number, y: number) => number) {
  const d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = Math.max(0, Math.min(255, f(x / w, y / h) * 255)); d.set([v, v, v, 255], (y * w + x) * 4); }
  const t = new THREE.DataTexture(d, w, h); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const TAU = Math.PI * 2, noise = (x: number, y: number) => { const s = Math.sin(Math.round(x) * 127.1 + Math.round(y) * 311.7) * 43758.5; return s - Math.floor(s); };

let done: Promise<Armoury> | undefined;
/** Loads the bought guns once, for both games. */
export function loadArmoury(load: (url: string) => Promise<{ scene: THREE.Object3D }>): Promise<Armoury> {
  return (done ??= load(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/assets/models/armoury.glb`).catch(() => null).then((g) => {
    // Colours come from the guns; the pictures only add the grain of the wood and the wear of the steel.
    const grain = picture(128, 128, (x, y) => 0.8 + 0.1 * Math.sin(TAU * (x * 9 + 0.35 * Math.sin(TAU * y) + 0.15 * Math.sin(TAU * y * 3))) + 0.07 * Math.sin(TAU * (x * 23 + 0.2 * Math.sin(TAU * y * 2))) - 0.1 * (noise(x * 128, y * 14) > 0.9 ? 1 : 0));
    const wear = picture(64, 128, (x, y) => 0.8 + 0.12 * (noise(x * 64, y * 5) - 0.5) + 0.12 * (noise(x * 64, y * 128) - 0.5));
    return {
      geo: new Map((g?.scene.children ?? []).map((o) => [(o.userData.name ?? o.name) as string, (o as THREE.Mesh).geometry])),
      metal: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.52, roughnessMap: wear, envMapIntensity: 1.7 }),
      wood: new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, metalness: 0, roughness: 0.48, envMapIntensity: 1 }),
    };
  }));
}
