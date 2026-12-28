/**
 * npm run assets:story - packs the story's characters.
 *   owner's rigged warrior (ada, bow, rifle, arrow, 11 clips) and eben  -> warrior.glb, eben.glb
 *   ten Microsoft Rocketbox heads (MIT)                                 -> heads.glb
 * The supplied textures are colour only, so relief and metalness are derived from them here.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { dedup, draco, prune, resample, weld } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';
import { toKtx2 } from './lib.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), CACHE = path.join(ROOT, '.asset-cache'), OUT = path.join(ROOT, 'public/assets/story'), CONTENT = path.join(ROOT, '../Content/WarriorKings/Source');
const local = path.join(CACHE, 'benin/warrior.glb'), WARRIOR = process.env.WARRIOR_GLB ?? (existsSync(local) ? local : path.join(CONTENT, 'warrior_rigged_weapons.glb'));
await Promise.all([MeshoptDecoder.ready, mkdir(OUT, { recursive: true })]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule(), 'meshopt.decoder': MeshoptDecoder });
const size = async (f) => console.log(path.basename(f), ((await stat(f)).size / 1024).toFixed(0), 'KB');

const raw = async (input, n) => { const { data, info } = await sharp(input).resize(n, n).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true }); return { d: data, n: info.width }; };
const png = (d, n) => sharp(d, { raw: { width: n, height: n, channels: 3 } }).png().toBuffer();
/** Treat brightness as height: the plates' engraved scales then catch the light. */
async function relief(input, n, k) {
  const blur = await raw(await sharp(input).blur(0.8).toBuffer(), n), h = (x, y) => { const o = (((y + n) % n) * n + ((x + n) % n)) * 3; return (blur.d[o] * 0.35 + blur.d[o + 1] * 0.5 + blur.d[o + 2] * 0.15) / 255; };
  const out = Buffer.alloc(n * n * 3);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = (h(x - 1, y) - h(x + 1, y)) * k, b = (h(x, y + 1) - h(x, y - 1)) * k, l = Math.hypot(a, b, 1); out.set([127.5 + (a / l) * 127, 127.5 + (b / l) * 127, 127.5 + 127 / l], (y * n + x) * 3); }
  return png(out, n);
}
/** Grey pixels are metal; coloured ones are skin, cloth or leather. */
async function surface(input, n, metalAll) {
  const { d } = await raw(input, n), out = Buffer.alloc(n * n * 3);
  for (let i = 0; i < n * n; i++) { const r = d[i * 3], g = d[i * 3 + 1], b = d[i * 3 + 2], hi = Math.max(r, g, b), sat = hi ? (hi - Math.min(r, g, b)) / hi : 0, m = metalAll ?? Math.max(0, Math.min(1, (0.42 - sat) * 5)) * Math.min(1, hi / 50); out.set([255, 255 * (0.78 - 0.4 * m - (hi / 255) * 0.12), 235 * m], i * 3); }
  return png(out, n);
}
/** Lift the shadows of a very dark albedo so lighting, not the texture, decides how dark it is. */
const lift = async (input, n, gain, gamma) => { const { d } = await raw(input, n); for (let i = 0; i < d.length; i++) d[i] = Math.min(255, 255 * (d[i] / 255) ** gamma * gain); return png(d, n); };

async function encode(doc, name, buf, n, kind) { const f = path.join(CACHE, `story-${name}.ktx2`); await toKtx2(buf, f, n, kind); const t = doc.createTexture(name).setImage(new Uint8Array(await readFile(f))).setMimeType('image/ktx2'); await rm(f); return t; }

async function warrior() {
  const doc = await io.read(WARRIOR); doc.createExtension(KHRTextureBasisu).setRequired(true);
  for (const m of doc.getRoot().listMaterials()) {
    const n = m.getName(), src = Buffer.from(m.getBaseColorTexture().getImage()), body = n === 'Material_0', s = body ? 512 : 256;
    m.setBaseColorTexture(await encode(doc, `${n}_diff`, await lift(src, s, body ? 1.45 : 1.15, body ? 0.74 : 0.85), s, 'color')).setNormalTexture(await encode(doc, `${n}_nor`, await relief(src, s, body ? 3.2 : 1.6), s, 'normal')).setNormalScale(1);
    m.setMetallicRoughnessTexture(await encode(doc, `${n}_arm`, await surface(src, s, n === 'AdaIronMat' ? 1 : n === 'BowMat' || n === 'ArrowMat' ? 0 : undefined), s, 'data')).setMetallicFactor(1).setRoughnessFactor(1).setDoubleSided(true);
  }
  await doc.transform(dedup(), resample(), weld(), prune(), draco({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeGeneric: 12 }));
  await io.write(`${OUT}/warrior.glb`, doc); await size(`${OUT}/warrior.glb`);
}
async function eben() {
  const doc = await io.read(path.join(CONTENT, 'eben.glb')); doc.createExtension(KHRTextureBasisu).setRequired(true);
  for (const m of doc.getRoot().listMaterials()) { const src = Buffer.from(m.getBaseColorTexture().getImage()); m.setBaseColorTexture(await encode(doc, 'eben_diff', await lift(src, 512, 1.3, 0.85), 512, 'color')).setNormalTexture(await encode(doc, 'eben_nor', await relief(src, 512, 2), 512, 'normal')).setMetallicRoughnessTexture(null).setMetallicFactor(0.75).setRoughnessFactor(0.42).setDoubleSided(true); }
  await doc.transform(dedup(), weld(), prune(), draco()); await io.write(`${OUT}/eben.glb`, doc); await size(`${OUT}/eben.glb`);
}

/** `skin` re-tones a face (multiply), `keep` says whether modelled hair stays. */
const HEADS = {
  idia: { file: 'Business_Female_01', skin: [0.5, 0.4, 0.36], hair: false }, emotan: { file: 'Medical_Female_01', skin: [0.46, 0.37, 0.33], hair: false },
  oba: { file: 'Male_Adult_18', skin: [1.35, 1.2, 1.12], hair: true }, chief: { file: 'Male_Adult_12', skin: [1.1, 1, 0.95], hair: true },
  envoy: { file: 'Male_Adult_13', hair: true }, elder: { file: 'Male_Adult_03', hair: true }, grey: { file: 'Male_Adult_05', hair: true }, soldierA: { file: 'Male_Adult_08', hair: true }, soldierB: { file: 'Male_Adult_16', hair: true }, sailor: { file: 'Male_Adult_19', hair: true },
};
const EYES = new THREE.Vector3(0, 1.712, 0.052);
async function heads() {
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(), acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  for (const [name, h] of Object.entries(HEADS)) {
    const src = await io.read(path.join(CACHE, `rocketbox/${h.file}.mid.glb`)), nodes = src.getRoot().listNodes(), isHead = (p) => /head/.test(p.getMaterial()?.getName() ?? ''), node = nodes.find((n) => n.getMesh()?.listPrimitives().some(isHead)), prim = node.getMesh().listPrimitives().find(isHead);
    const skin = node.getSkin(), ibm = skin.getInverseBindMatrices(), M = skin.listJoints().map((j, i) => new THREE.Matrix4().fromArray(j.getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(ibm.getElement(i, []))));
    const eyes = nodes.filter((n) => /eye$/i.test(n.getName())).map((n) => new THREE.Vector3(...n.getWorldTranslation())), eye = eyes.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(eyes.length);
    const [P, N, T, J, W] = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'].map((k) => prim.getAttribute(k)), pos = [], nor = [], uv = [];
    for (let i = 0; i < P.getCount(); i++) {
      const p = new THREE.Vector3(...P.getElement(i, [])), n = new THREE.Vector3(...N.getElement(i, [])), a = new THREE.Vector3(), b = new THREE.Vector3(), j = J.getElement(i, []), w = W.getElement(i, []);
      for (let k = 0; k < 4; k++) if (w[k] > 0) { a.addScaledVector(p.clone().applyMatrix4(M[j[k]]), w[k]); b.addScaledVector(n.clone().transformDirection(M[j[k]]), w[k]); }
      pos.push(...a.sub(eye).add(EYES).toArray()); nor.push(...b.normalize().toArray()); uv.push(...T.getElement(i, []));
    }
    const all = [...prim.getIndices().getArray()], idx = [];
    for (let i = 0; i < all.length; i += 3) { const t = all.slice(i, i + 3); if (!h.hair && t.every((v) => { const u = uv[v * 2], w = uv[v * 2 + 1] % 1; return w > 0.68 && u > 0.36; })) continue; idx.push(...t); }
    const mat = prim.getMaterial(), n = 512; let { d } = await raw(Buffer.from(mat.getBaseColorTexture().getImage()), n);
    if (h.skin) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (x < n * 0.36 && y > n * 0.6) continue; for (let k = 0; k < 3; k++) { const o = (y * n + x) * 3 + k; d[o] = Math.min(255, d[o] * h.skin[k]); } } // the eye and mouth corner keeps its colour
    const m = doc.createMaterial(name).setBaseColorTexture(await encode(doc, `${name}_diff`, await png(d, n), n, 'color')).setNormalTexture(await encode(doc, `${name}_nor`, Buffer.from(mat.getNormalTexture().getImage()), 256, 'normal')).setMetallicFactor(0).setRoughnessFactor(0.58);
    if (mat.getAlphaMode() !== 'OPAQUE') console.log(name, 'alpha', mat.getAlphaMode());
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh().addPrimitive(doc.createPrimitive().setMaterial(m).setAttribute('POSITION', acc('VEC3', new Float32Array(pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(nor))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(uv))).setIndices(acc('SCALAR', new Uint32Array(idx))))));
    // Bare skin elsewhere on the body is painted to match the cheek.
    const s = [0, 0, 0]; let c = 0; for (let y = 200; y < 235; y++) for (let x = 205; x < 225; x++) { for (let k = 0; k < 3; k++) s[k] += d[(y * n + x) * 3 + k]; c++; } console.log(name, 'skin', '#' + s.map((v) => Math.round(v / c).toString(16).padStart(2, '0')).join(''));
  }
  await doc.transform(prune(), draco({ quantizePosition: 14 })); await io.write(`${OUT}/heads.glb`, doc); await size(`${OUT}/heads.glb`);
}
await Promise.all([warrior().then(eben), heads()]);
