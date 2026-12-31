import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { simplifierReady } from '@/story/render/lod';
import { loadArmoury, type Armoury } from './armoury';
import { loadChampion, type Champion } from './champion';
import { loadMotions, type Motions } from '../character/motion';

const BASE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}`;
const TEXTURES = ['mud', 'wood', 'roof', 'leather'] as const;
const ARMOUR = [
  'steel_nor', 'steel_arm', 'mail_nor', 'mail_arm',
  'forged_diff', 'forged_nor', 'forged_arm', 'rifle_diff', 'rifle_nor', 'rifle_arm', 'kit_diff', 'kit_nor', 'kit_arm',
] as const;
const MODELS = ['castle', 'weapons', 'shield', 'hammer', 'axe', 'door', 'barrel', 'bucket', 'firepit', 'rock', 'statue'] as const;

export type ModelName = (typeof MODELS)[number];
export type TextureName = `${(typeof TEXTURES)[number]}_${'diff' | 'nor' | 'arm'}` | (typeof ARMOUR)[number];

export interface Assets {
  tex: Record<TextureName, THREE.Texture>;
  models: Record<ModelName, THREE.Group>;
  /** The story's people: the warrior, and the scanned heads of everyone else. */
  people: { warrior: THREE.Object3D; heads: Map<string, THREE.Mesh> };
  armoury: Armoury;
  /** Missing from a copy without the pack. */
  champion: Champion | null;
  /** How people were recorded falling and cheering. Likewise. */
  motions: Motions | null;
  sky: THREE.Texture;
  env: THREE.Texture;
}

let pending: Promise<Assets> | undefined;

/** Load everything once, reporting 0..1 progress. Needs the renderer to pick a GPU texture format. */
export function loadAssets(gl: THREE.WebGLRenderer, onProgress: (p: number) => void): Promise<Assets> {
  return (pending ??= load(gl, onProgress).catch((e) => { pending = undefined; throw e; }));
}

async function load(gl: THREE.WebGLRenderer, onProgress: (p: number) => void): Promise<Assets> {
  const ktx2 = new KTX2Loader().setTranscoderPath(`${BASE}/decoders/`).setWorkerLimit(2).detectSupport(gl);
  const draco = new DRACOLoader().setDecoderPath(`${BASE}/decoders/`).setWorkerLimit(2);
  const gltf = new GLTFLoader().setKTX2Loader(ktx2).setDRACOLoader(draco);
  const names = [...TEXTURES.flatMap((t) => [`${t}_diff`, `${t}_nor`, `${t}_arm`]), ...ARMOUR] as TextureName[];
  const total = names.length + MODELS.length + 7;
  let done = 0;
  const tick = <T,>(v: T) => { onProgress(++done / total); return v; };

  const tex = {} as Assets['tex'], models = {} as Assets['models'];
  const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
  const [warrior, heads, sky, hdr, armoury, champion, motions] = await Promise.all([
    gltf.loadAsync(`${BASE}/assets/story/warrior.glb`).then(tick), gltf.loadAsync(`${BASE}/assets/story/heads.glb`).then(tick),
    new THREE.TextureLoader().loadAsync(`${BASE}/assets/sky/sky.webp`).then(tick),
    new HDRLoader().loadAsync(`${BASE}/assets/sky/ibl.hdr`).then(tick),
    loadArmoury((u) => gltf.loadAsync(u), (u) => ktx2.loadAsync(u)).then(tick),
    loadChampion((u) => gltf.loadAsync(u), (u) => ktx2.loadAsync(u)).then(tick),
    loadMotions().then(tick),
    ...names.map(async (n) => {
      const t = await ktx2.loadAsync(`${BASE}/assets/tex/${n}.ktx2`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = aniso;
      tex[n] = tick(t);
    }),
    ...MODELS.map(async (n) => { models[n] = tick((await gltf.loadAsync(`${BASE}/assets/models/${n}.glb`)).scene); }),
  ]);
  await simplifierReady();
  ktx2.dispose();
  draco.dispose();
  sky.colorSpace = THREE.SRGBColorSpace;
  sky.wrapS = THREE.RepeatWrapping;
  const pmrem = new THREE.PMREMGenerator(gl);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const env = pmrem.fromEquirectangular(hdr).texture;
  hdr.dispose();
  pmrem.dispose();
  return { tex, models, armoury, champion, motions, people: { warrior: warrior.scene, heads: new Map(heads.scene.children.map((o) => [o.name, o as THREE.Mesh])) }, sky, env };
}
