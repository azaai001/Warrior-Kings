import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WeaponId } from '../sim/weapons';
import type { GunLoadout } from '../sim/weapons';
import { BOUGHT, type BoughtGun } from './armoury';
import { storyAda } from './ada';
import type { Assets, TextureName } from './assets';
import { bakedMaterial } from './materials';

/**
 * Weapons come from weapons.glb (see scripts/models) and the ada from the story's warrior; attachments and arrows are small enough to build here.
 * Every weapon has its origin at the right-hand grip, muzzle or blade towards -Z, +Y up, metres.
 */
export interface WeaponModel {
  id: WeaponId; group: THREE.Group; muzzle: THREE.Vector3; fore: [number, number, number];
  /** Sight line in weapon space: height, and distance of the eye behind the grip. */
  sight: [number, number];
  melee: boolean; bow: boolean;
  /** The loose magazine, on guns drawn in full. */
  magazine?: THREE.Object3D;
  /** The sliding fore-end of the shotgun, likewise. */
  pump?: THREE.Object3D;
  /** The revolver's cylinder and the sawn-off's barrels, which open to load. */
  drum?: THREE.Object3D; barrels?: THREE.Object3D;
  /** Has a part that moves while loading, which the far mesh leaves out. */
  moves: boolean;
  /** This is the bought shotgun, not the old musket. */
  shells: boolean;
  setDraw?: (k: number) => void; nock?: (k: number) => THREE.Vector3;
}
type Mat = 'steel' | 'dark' | 'wood' | 'brass' | 'leather' | 'glass' | 'string';
const SURFACES = ['forged', 'rifle', 'kit', 'glass', 'ada', 'ak', 'shotgun', 'revolver', 'sawnoff', 'm4', 'optic', 'dmr'] as const;
type Surface = Exclude<(typeof SURFACES)[number], Mat>;
export type WeaponParts = Record<Mat | Surface, THREE.Material> & { geo: Map<string, THREE.BufferGeometry> };

export function weaponParts({ tex, models, armoury, people }: Assets): WeaponParts {
  const t = (n: TextureName, r: number) => { const c = tex[n].clone(); c.repeat.set(r, r); return c; };
  const steel = { normalMap: t('steel_nor', 5), roughnessMap: t('steel_arm', 5), metalnessMap: t('steel_arm', 5), metalness: 1 };
  const ada = storyAda(people.warrior), bare = new THREE.MeshStandardMaterial(), bought = (n: BoughtGun) => armoury.skin[n] ?? bare;
  return {
    steel: new THREE.MeshStandardMaterial({ ...steel, color: '#7d8186', roughness: 0.95, envMapIntensity: 1.5 }),
    dark: new THREE.MeshStandardMaterial({ ...steel, color: '#4a4a4c', roughness: 1.1, envMapIntensity: 1.4 }),
    brass: new THREE.MeshStandardMaterial({ ...steel, color: '#84653a', roughness: 1, envMapIntensity: 1.3 }),
    wood: new THREE.MeshStandardMaterial({ map: t('wood_diff', 2.2), normalMap: t('leather_nor', 3), normalScale: new THREE.Vector2(0.35, 0.35), color: '#94735a', roughness: 0.62 }),
    leather: new THREE.MeshStandardMaterial({ map: t('leather_diff', 6), normalMap: t('leather_nor', 6), color: '#77604e', roughness: 0.85 }),
    glass: new THREE.MeshStandardMaterial({ color: '#0c1a22', roughness: 0.05, metalness: 0.4, envMapIntensity: 2, transparent: true, opacity: 0.35 }),
    string: new THREE.MeshStandardMaterial({ color: '#b9ae95', roughness: 1 }),
    forged: bakedMaterial(tex, 'forged_diff', 'forged', { envMapIntensity: 1.35 }),
    rifle: bakedMaterial(tex, 'rifle_diff', 'rifle', { envMapIntensity: 1.35 }),
    kit: bakedMaterial(tex, 'kit_diff', 'kit', { envMapIntensity: 1.2 }),
    ada: ada.material, ak: bought('ak'), shotgun: bought('shotgun'), revolver: bought('revolver'), sawnoff: bought('sawnoff'), m4: bought('m4'), optic: bought('optic'), dmr: bought('dmr'),
    geo: new Map([...models.weapons.children.map((o) => [(o.userData.name ?? o.name) as string, (o as THREE.Mesh).geometry] as const), ...armoury.geo, ['ada|ada', ada.geometry] as const].filter(([n]) => !n.startsWith('ada|') || n === 'ada|ada')),
  };
}

type Bag = Partial<Record<Mat, THREE.BufferGeometry[]>>;
const put = (bag: Bag, m: Mat, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const f = g.index ? g.toNonIndexed() : g;
  f.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
  (bag[m] ??= []).push(f);
};
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
/** Tube along Z from z0 (rear) to z1 (front, more negative). */
const tube = (bag: Bag, m: Mat, r0: number, r1: number, z0: number, z1: number, y: number, seg = 14, x = 0) => put(bag, m, new THREE.CylinderGeometry(r1, r0, z0 - z1, seg), x, y, (z0 + z1) / 2, -Math.PI / 2);
/** Where things sit on each weapon: muzzle, supporting hand, and sight line. */
const LAYOUT: Record<WeaponId, { muzzle: [number, number, number]; fore: [number, number, number]; sight: [number, number] }> = {
  repeater: { muzzle: [0, 0.053, -0.71], fore: [0, 0.012, -0.32], sight: [0.077, 0.14] },
  carbine: { muzzle: [0, 0.053, -0.71], fore: [0, 0.012, -0.32], sight: [0.077, 0.14] },
  marksman: { muzzle: [0, 0.053, -0.71], fore: [0, 0.012, -0.32], sight: [0.077, 0.14] },
  longrifle: { muzzle: [0, 0.053, -0.94], fore: [0, 0.026, -0.44], sight: [0.077, 0.12] },
  musket: { muzzle: [0, 0.066, -0.94], fore: [0, 0.012, -0.4], sight: [0.094, 0.14] },
  bow: { muzzle: [0, 0.03, -0.1], fore: [0, 0, 0.17], sight: [0.1, 0.3] },
  revolver: { muzzle: [0, 0.066, -0.27], fore: [-0.012, -0.03, -0.03], sight: [0.1, 0.18] },
  sawnoff: { muzzle: [0, 0.046, -0.46], fore: [0, -0.004, -0.28], sight: [0.07, 0.16] },
  ada: { muzzle: [0, 0, -0.8], fore: [0, 0, 0.07], sight: [0.1, 0.1] },
};
/** Where the bought scope sits: the height of its mounts, and how far along the gun. Its middle is 0.0285 above them. */
const MOUNT: Partial<Record<WeaponId, readonly [number, number]>> = { carbine: [0.11, -0.05], longrifle: [0.062, -0.09] };
const cache = new Map<string, { bag: { m: Mat; g: THREE.BufferGeometry }[]; muzzle: THREE.Vector3; fore: [number, number, number]; sight: [number, number] }>();

/** Attachments for a loadout, and how they move the muzzle and the sight line. */
function attach(l: GunLoadout, bought: boolean, scope: boolean) {
  const b: Bag = {}, own = (bought && BOUGHT[l.id]) || LAYOUT[l.id], { fore } = own, muzzle = new THREE.Vector3(...own.muzzle), ak = bought && l.id === 'repeater', m4 = bought && (l.id === 'carbine' || l.id === 'marksman'), up = ak || m4 ? 0.05 : 0, on = ak ? -0.165 : -0.135;
  let sight = own.sight;
  if (!bought && l.id === 'revolver') { // plain ones, for a copy without the bought guns
    tube(b, 'dark', 0.011, 0.011, -0.05, -0.27, 0.066); tube(b, 'steel', 0.024, 0.024, -0.05, -0.1, 0.052, 6); put(b, 'dark', box(0.018, 0.075, 0.075), 0, 0.05, -0.06); put(b, 'wood', box(0.026, 0.1, 0.036), 0, -0.012, 0.012, 0.35); put(b, 'dark', box(0.004, 0.016, 0.012), 0, 0.084, -0.258);
  }
  if (!bought && l.id === 'sawnoff') { for (const x of [-0.016, 0.016]) tube(b, 'dark', 0.0155, 0.0155, -0.1, -0.46, 0.046, 14, x); put(b, 'steel', box(0.03, 0.05, 0.13), 0, 0.02, -0.12); put(b, 'wood', box(0.036, 0.028, 0.16), 0, 0.014, -0.28); put(b, 'wood', box(0.032, 0.05, 0.17), 0, -0.01, 0.015, 0.35); }

  if (l.optic === 'brassSight') {
    const y = sight[0] + 0.024, z = l.id === 'musket' ? -0.06 : -0.225;
    put(b, 'brass', new THREE.TorusGeometry(0.02, 0.0028, 8, 28), 0, y, z); put(b, 'brass', box(0.01, y - 0.075, 0.02), 0, (y + 0.035) / 2, z);
    put(b, 'dark', box(0.0012, 0.016, 0.002), 0, y - 0.011, z); sight = [y, 0.16];
  } else if (l.optic === 'longGlass') sight = scope && MOUNT[l.id] ? [MOUNT[l.id]![0] + 0.0285, 0.2] : [0.086, 0.2];
  if (l.barrel === 'muffler') { tube(b, 'leather', 0.026, 0.026, muzzle.z + 0.06, muzzle.z - 0.14, muzzle.y, 18); for (const d of [0.05, -0.04, -0.13]) put(b, 'dark', new THREE.TorusGeometry(0.0265, 0.003, 6, 18), 0, muzzle.y, muzzle.z + d); muzzle.z -= 0.15; }
  if (l.barrel === 'rifledBarrel') { tube(b, 'steel', 0.018, 0.02, muzzle.z + 0.02, muzzle.z - 0.07, muzzle.y, 6); muzzle.z -= 0.08; }
  if (l.magazine === 'quickPouch' && l.id !== 'revolver' && l.id !== 'sawnoff') put(b, 'leather', box(0.052, 0.05, 0.08), 0, up - 0.035, 0.19);
  if (l.magazine === 'drumMagazine') {
    put(b, 'dark', box(0.024, 0.06, 0.07), 0, up - 0.015, on);
    put(b, 'dark', new THREE.CylinderGeometry(0.066, 0.066, 0.07, 32), 0, up - 0.095, on, 0, 0, Math.PI / 2);
    for (const x of [-0.033, 0.033]) put(b, 'steel', new THREE.TorusGeometry(0.064, 0.003, 8, 36), x, up - 0.095, on, 0, Math.PI / 2, 0);
    put(b, 'brass', new THREE.CylinderGeometry(0.018, 0.018, 0.078, 16), 0, up - 0.095, on, 0, 0, Math.PI / 2);
  }

  const bag = (Object.entries(b) as [Mat, THREE.BufferGeometry[]][]).map(([m, gs]) => ({ m, g: mergeGeometries(gs)! }));
  return { bag, muzzle, fore, sight };
}

/** `far` picks the lighter mesh used in other fighters' hands. */
export function weaponModel(w: WeaponId | GunLoadout, parts: WeaponParts, far = false): WeaponModel {
  const l: GunLoadout = typeof w === 'string' ? { id: w, optic: 'none', barrel: 'none', magazine: 'none' } : w, key = `${l.id}|${l.optic}|${l.barrel}|${l.magazine}`;
  const swap = BOUGHT[l.id], bought = !!swap && parts.geo.has(`${swap.body}|${swap.body}`), scope = parts.geo.has('scope10|optic'), plain = l.id === 'carbine' || l.id === 'marksman' ? 'repeater' : l.id, auto = plain === 'repeater', glass = l.optic === 'longGlass'; let d = cache.get(key);
  if (!d) cache.set(key, (d = attach(l, bought, scope)));
  const group = new THREE.Group(), scanned = auto || l.id === 'longrifle', bodies = bought ? [far ? `${swap.body}_lod` : swap.body] : [scanned && far ? `${plain}_lod` : plain];
  if (auto && !far && l.magazine !== 'drumMagazine') bodies.push(bought ? swap.loose : 'magazine');
  if (bought && l.id === 'carbine' && !far && !glass) bodies.push('m4sight');
  if (bought && !auto && !far) bodies.push(swap.loose);
  if (glass) bodies.push(scope ? 'scope10' : 'scope');
  let magazine: THREE.Object3D | undefined, pump: THREE.Object3D | undefined, drum: THREE.Object3D | undefined, barrels: THREE.Object3D | undefined;
  for (const n of bodies) for (const m of SURFACES) { const g = parts.geo.get(`${n}|${m}`); if (g) { const o = new THREE.Mesh(g, parts[m]); if (n === 'magazine' || n === 'akmag' || n === 'm4mag' || n === 'dmrmag') magazine = o; else if (n === 'pump') pump = o; else if (n === 'drum') drum = o; else if (n === 'barrels') barrels = o; else if (n === 'scope10') o.position.set(0, ...MOUNT[l.id]!); group.add(o); } }
  for (const { m, g } of d.bag) group.add(new THREE.Mesh(g, parts[m]));
  const model: WeaponModel = { id: l.id, group, muzzle: d.muzzle.clone(), fore: d.fore, sight: d.sight, melee: l.id === 'ada', bow: l.id === 'bow', shells: bought && l.id === 'musket', magazine, pump, drum, barrels, moves: auto || bought };
  if (model.bow) {
    const nock = (k: number) => new THREE.Vector3(0, 0.03, 0.17 + k * 0.36), half = [0, 1].map(() => new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 1, 5), parts.string)), arrow = arrowModel(parts);
    group.add(...half, arrow);
    model.nock = nock;
    model.setDraw = (k) => {
      const n = nock(Math.max(0, k));
      half.forEach((h, i) => { const tip = new THREE.Vector3(0, i ? 0.72 : -0.72, 0.17), d2 = n.clone().sub(tip); h.position.copy(tip).addScaledVector(d2, 0.5); h.scale.y = d2.length(); h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d2.normalize()); });
      arrow.visible = k >= 0; arrow.position.copy(n);
    };
    model.setDraw(0);
  }
  return model;
}

let arrowGeo: { m: Mat; g: THREE.BufferGeometry }[] | undefined;
/** Arrow with its nock at the origin, pointing down -Z. */
export function arrowModel(parts: WeaponParts) {
  if (!arrowGeo) {
    const b: Bag = {};
    tube(b, 'wood', 0.0038, 0.0038, 0, -0.74, 0, 7);
    put(b, 'steel', new THREE.ConeGeometry(0.0095, 0.05, 4), 0, 0, -0.765, -Math.PI / 2);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; put(b, 'string', box(0.0012, 0.02, 0.11), -Math.sin(a) * 0.012, Math.cos(a) * 0.012, -0.085, 0, 0, a); }
    arrowGeo = (Object.entries(b) as [Mat, THREE.BufferGeometry[]][]).map(([m, g]) => ({ m, g: mergeGeometries(g)! }));
  }
  const g = new THREE.Group();
  for (const { m, g: geo } of arrowGeo) g.add(new THREE.Mesh(geo, parts[m]));
  return g;
}
