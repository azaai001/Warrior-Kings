import * as THREE from 'three';
import type { Bone } from '../character/skeleton';

type P3 = [number, number, number];
/** The gladiator who fights among Benin's warriors, fitted by scripts/models/champion.mjs: its shape on the arena's bones, and where its joints, fists and right eye are. */
export interface Champion { geometry: THREE.BufferGeometry; frame: { joints: Record<Bone, P3>; hold: Record<'handL' | 'handR', P3>; eye: P3; /** The hinges of the cloths at his belt, from belt to hem: the one in front, then the one behind. */ drape?: P3[][] }; material: THREE.MeshStandardMaterial }

/** The file cannot be shared, so a copy of this project may lack it; then there is none, and the story's warrior takes the place. */
export async function loadChampion(load: (url: string) => Promise<{ scene: THREE.Object3D }>, picture: (url: string) => Promise<THREE.Texture>): Promise<Champion | null> {
  const base = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/assets`;
  try {
    const { scene } = await load(`${base}/models/champion.glb`), [map, normalMap, arm] = await Promise.all(['diff', 'nor', 'arm'].map((k) => picture(`${base}/tex/champion_${k}.ktx2`)));
    let mesh: THREE.Mesh | undefined; scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; }); if (!mesh) return null;
    for (const t of [map, normalMap, arm]) t.anisotropy = 4;
    // The pictures are stored top row first, so the green of the normals runs the other way. The cloth is a single sheet, seen from both sides.
    return { geometry: mesh.geometry, frame: mesh.userData.frame, material: new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(1, -1), aoMap: arm, roughnessMap: arm, metalnessMap: arm, roughness: 1, metalness: 1, envMapIntensity: 1.2, side: THREE.DoubleSide }) };
  } catch { return null; }
}
