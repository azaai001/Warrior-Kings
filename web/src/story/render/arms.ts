import * as THREE from 'three';
import { BOUGHT, type Armoury } from '@/game/render/armoury';

/** The scanned guns, shared with the arena. Each has its origin at the grip, muzzle towards -Z. */
export interface Guns { geo: Map<string, THREE.BufferGeometry>; rifle: THREE.Material; kit: THREE.Material; bought: Armoury }
const PARTS = { assault: ['repeater|rifle', 'repeater|kit', 'magazine|rifle'], rifle: ['longrifle|rifle'] } as const, LENGTH = { assault: 0.71, rifle: 0.94 };
/** Where the right hand holds a gun in the warrior's bind space, and how much larger than life it must be for his hands. */
const GRIP = [-0.431, 0.798, 0.016] as const, SCALE = 1.12;
export type GunKind = keyof typeof PARTS;
let ak = false;

/** A gun in the warrior's bind space, for the rifle.R bone. */
export function gun({ geo, rifle, kit, bought }: Guns, kind: GunKind) {
  const g = new THREE.Group(), turn = new THREE.Group(); g.name = kind; turn.position.set(...GRIP); turn.rotation.y = Math.PI; turn.scale.setScalar(SCALE); g.add(turn);
  if (kind === 'assault' && bought.geo.has('ak|metal')) { ak = true; for (const n of ['ak|metal', 'ak|wood', 'akmag|wood']) { const m = new THREE.Mesh(bought.geo.get(n)!, n.endsWith('metal') ? bought.metal : bought.wood); m.userData.shared = true; m.name = n === 'akmag|wood' ? 'magazine' : 'ak'; turn.add(m); } return g; }
  for (const n of PARTS[kind]) { const q = geo.get(n); if (!q) throw new Error(`weapons.glb has no ${n}`); const m = new THREE.Mesh(q, n.endsWith('kit') ? kit : rifle); m.userData.shared = true; m.name = n.split('|')[0]; turn.add(m); }
  return g;
}
/** The end of the barrel in the same space as `gun`. */
export const barrel = (kind: GunKind, out: THREE.Vector3) => { const [, up, on] = kind === 'assault' && ak ? BOUGHT.repeater!.muzzle : [0, 0.053, -LENGTH[kind]]; return out.set(GRIP[0], GRIP[1] + up * SCALE, GRIP[2] - on * SCALE); };
