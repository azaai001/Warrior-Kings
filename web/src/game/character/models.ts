import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Assets } from '../render/assets';
import { fading, fighterMaterials, outlined, type House } from '../render/materials';
import { BONES } from './skeleton';

/** 0: great helm, 1 and 3: open helm over a scanned face, 2: crested plate with a fur mantle. */
export const VARIANTS = 4;
const BODY = ['base', 'arm', 'leg', 'coat', 'skirt'];
const PARTS = [['plate', 'pauldron', 'helm0'], ['jerkin', 'helm1'], ['plate', 'pauldron', 'mantle', 'helm2'], ['plate', 'helm1']];
/** The right side is the left side mirrored, sharing its texture space. */
const MIRRORED = new Set(['arm', 'leg', 'pauldron']);
const SIDES = ['foe', 'mate', 'self'] as const;
/** How a fighter is drawn for this player: outlined as an enemy or a comrade, or plain for the player's own. */
export type Side = (typeof SIDES)[number];
const SURFACES = ['baked', 'mail', 'fur'] as const;
const FUR = { varrow: '#4a443c', ashmark: '#2c241e' };

export interface FighterModel { near: THREE.BufferGeometry; far: THREE.BufferGeometry; materials: THREE.Material[] }

/** Plain float copy of a packed part, with its baked occlusion turned into vertex colour. */
function unpack(src: THREE.BufferGeometry, tint: THREE.Color): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), n = src.attributes.position.count, ao = src.attributes._ao;
  const copy = (from: string, to: string, size: number) => {
    const a = src.attributes[from], out = new Float32Array(n * size);
    for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k);
    g.setAttribute(to, new THREE.BufferAttribute(out, size));
  };
  copy('position', 'position', 3); copy('normal', 'normal', 3); copy('uv', 'uv', 2); copy('skinWeight', 'skinWeight', 4);
  const w = g.attributes.skinWeight, joints = new Uint8Array(n * 4), color = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) joints[i * 4 + k] = src.attributes.skinIndex.getComponent(i, k);
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += w.getComponent(i, k);
    for (let k = 0; k < 4; k++) w.setComponent(i, k, w.getComponent(i, k) / sum); // compression rounds them
    const k = ao ? ao.getX(i) : 1;
    color.set([tint.r * k, tint.g * k, tint.b * k], i * 3);
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4)); g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setIndex(Array.from(src.index!.array));
  return g;
}

function mirror(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.clone(), p = g.attributes.position, n = g.attributes.normal, j = g.attributes.skinIndex, idx = g.index!.array;
  for (let i = 0; i < p.count; i++) {
    p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i));
    for (let k = 0; k < 4; k++) { const b = BONES[j.getComponent(i, k)], s = b.at(-1); if (s === 'L') j.setComponent(i, k, BONES.indexOf(`${b.slice(0, -1)}R` as (typeof BONES)[number])); }
  }
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; }
  return g;
}

export class Models {
  private parts = new Map<string, THREE.BufferGeometry>();
  private fighters = new Map<string, FighterModel>();
  private arms = new Map<string, THREE.BufferGeometry>();
  private materials: ReturnType<typeof fighterMaterials>;
  /** How solid the player's own fighter is drawn, 0 to 1. */
  readonly solid = { value: 1 };
  private sides: Record<Side, ReturnType<typeof fighterMaterials>>;

  constructor(assets: Assets) {
    const base = (this.materials = fighterMaterials(assets.tex)), side = (foe: boolean) => Object.fromEntries(Object.entries(base).map(([k, m]) => [k, outlined(m, foe)])) as typeof base;
    // The player's own back fills a good part of the screen: no outline, and mail that does not glare in the snow light.
    const self = Object.fromEntries(Object.entries(base).map(([k, src]) => { const m = fading(src, this.solid); if (k === 'mail') { m.color.multiplyScalar(0.4); m.envMapIntensity = 0.7; } else if (k !== 'fur') m.color.multiplyScalar(0.75); return [k, m]; })) as typeof base;
    this.sides = { foe: side(true), mate: side(false), self };
    for (const o of assets.models.fighters.children) {
      const mesh = o as THREE.Mesh;
      this.parts.set(mesh.userData.name ?? mesh.name, mesh.geometry);
    }
  }

  private pick(groups: string[], house: House, lod: string): (THREE.BufferGeometry | null)[] {
    return SURFACES.map((s) => {
      const tint = new THREE.Color(s === 'mail' ? (house === 'varrow' ? '#8b9096' : '#6d6966') : s === 'fur' ? FUR[house] : '#ffffff'), list: THREE.BufferGeometry[] = [];
      for (const g of groups) {
        const src = this.parts.get(`${g}|${s}${lod}`);
        if (!src) continue;
        const a = unpack(src, tint);
        list.push(a);
        if (MIRRORED.has(g)) list.push(mirror(a));
      }
      return list.length ? mergeGeometries(list) : null;
    });
  }

  fighter(house: House, variant: number, side: Side = 'foe'): FighterModel {
    const key = `${house}${variant}${side}`, hit = this.fighters.get(key);
    if (hit) return hit;
    // Two faces per house, so no face fights on both sides.
    const face = variant === 1 ? (house === 'varrow' ? 'faceA' : 'faceC') : variant === 3 ? 'faceB' : null, white = new THREE.Color(1, 1, 1);
    const m = this.sides[side], materials = [m[house], m.mail, m.fur, face ? m[face] : m.fur], twin = SIDES.map((o) => this.fighters.get(`${house}${variant}${o}`)).find(Boolean);
    if (twin) { const model = { ...twin, materials }; this.fighters.set(key, model); return model; }
    const build = (lod: string) => {
      const list = this.pick([...BODY, ...PARTS[variant]], house, lod), used = list.map((g, i) => ({ g, i })).filter((x) => x.g);
      if (face) used.push({ g: unpack(this.parts.get(`${face}|${face}${lod}`)!, white), i: 3 });
      const g = mergeGeometries(used.map((x) => x.g!), true)!;
      g.groups.forEach((grp, k) => { grp.materialIndex = used[k].i; });
      return g;
    };
    const model = { near: build(''), far: build('_lod'), materials };
    this.fighters.set(key, model);
    return model;
  }

  /** First-person arm: grip centre at the origin, thumb towards +Y, forearm running back along +Z. */
  arm(side: 1 | -1, house: House): { geometry: THREE.BufferGeometry; materials: THREE.Material[] } {
    const key = `${house}${side}`;
    let g = this.arms.get(key);
    if (!g) {
      const list = (['baked', 'mail'] as const).map((s) => { const a = unpack(this.parts.get(`arm|${s}`)!, new THREE.Color(s === 'mail' ? '#8b9096' : '#ffffff')); return side > 0 ? a : mirror(a); });
      g = mergeGeometries(list, true)!;
      g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight');
      g.applyMatrix4(new THREE.Matrix4().set(-1, 0, 0, side * 0.175, 0, 0, 1, 0, 0, 1, 0, -0.822, 0, 0, 0, 1));
      this.arms.set(key, g);
    }
    return { geometry: g, materials: [this.materials[house], this.materials.mail] };
  }
}
