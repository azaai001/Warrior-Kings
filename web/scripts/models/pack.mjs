/**
 * Last step of `npm run assets:models`: Blender's output + scanned heads -> Draco GLBs and KTX2 atlases.
 * Nodes are named `<group>|<surface>`; fighters.glb carries joints and weights as plain attributes because the
 * game drives its own 16-bone skeleton.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { draco, prune, simplifyPrimitive, weld } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';
import { toKtx2 } from '../lib.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..'), CACHE = path.join(ROOT, '.asset-cache'), WORK = path.join(CACHE, 'models'), OUT = path.join(ROOT, 'public/assets');
const RIFLE = path.join(CACHE, 'bolt_action_rifle_7_62_2k/textures/bolt_action_rifle_7_62');
/** Microsoft Rocketbox people (MIT). Only the head mesh is used. */
const HEADS = { faceA: 'Delivery_Male_01', faceB: 'Male_Adult_12', faceC: 'Police_Male_07' };
const HEAD_DIR = process.env.ROCKETBOX_DIR ?? path.join(CACHE, 'rocketbox');
const EYES = [0, 1.676, 0.08], HEAD_BONE = 3;

await Promise.all([MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule(), 'meshopt.decoder': MeshoptDecoder,
});
const json = async (f) => JSON.parse(await readFile(path.join(WORK, f), 'utf8'));

async function head(group, file) {
  const doc = await io.read(path.join(HEAD_DIR, `${file}.mid.glb`)), nodes = doc.getRoot().listNodes();
  const node = nodes.find((n) => n.getMesh()?.listPrimitives().some((p) => /head/.test(p.getMaterial()?.getName() ?? ''))), prim = node.getMesh().listPrimitives().find((p) => /head/.test(p.getMaterial().getName()));
  const skin = node.getSkin(), joints = skin.listJoints(), ibm = skin.getInverseBindMatrices();
  const m = joints.map((j, i) => new THREE.Matrix4().fromArray(j.getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(ibm.getElement(i, []))));
  const eyes = nodes.filter((n) => /eye$/i.test(n.getName())).map((n) => new THREE.Vector3(...n.getWorldTranslation()));
  const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), T = prim.getAttribute('TEXCOORD_0'), J = prim.getAttribute('JOINTS_0'), WW = prim.getAttribute('WEIGHTS_0'), idx = prim.getIndices().getArray();
  const pos = [], nor = [];
  for (let i = 0; i < P.getCount(); i++) {
    const p = new THREE.Vector3(...P.getElement(i, [])), n = new THREE.Vector3(...N.getElement(i, [])), p2 = new THREE.Vector3(), n2 = new THREE.Vector3(), j = J.getElement(i, []), w = WW.getElement(i, []);
    for (let k = 0; k < 4; k++) if (w[k] > 0) { p2.addScaledVector(p.clone().applyMatrix4(m[j[k]]), w[k]); n2.addScaledVector(n.clone().transformDirection(m[j[k]]), w[k]); }
    pos.push(p2); nor.push(n2.normalize());
  }
  const eye = eyes.length ? eyes.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(eyes.length) : new THREE.Vector3(0, 1.66, 0.09);
  const box = new THREE.Box3().setFromPoints(pos);
  console.log(group, 'eyes', eyes.length, eye.toArray().map((v) => +v.toFixed(3)), 'box', box.min.toArray().map((v) => +v.toFixed(3)), box.max.toArray().map((v) => +v.toFixed(3)));
  const r = { group, surface: group, pos: [], nor: [], uv: [], ao: [], joints: [], weights: [] };
  // A touch smaller than the scan so it sits inside the helm, and nothing kept above the brow band.
  const fit = (i) => pos[i].clone().sub(eye).multiplyScalar(0.94).add(new THREE.Vector3(...EYES)), CROWN = 1.722;
  const kept = []; for (let i = 0; i < idx.length; i += 3) if ([0, 1, 2].every((k) => fit(idx[i + k]).y < CROWN)) kept.push(idx[i], idx[i + 1], idx[i + 2]);
  for (const i of kept) { r.pos.push(...fit(i).toArray()); r.nor.push(...nor[i].toArray()); r.uv.push(...T.getElement(i, [])); r.ao.push(1); r.joints.push(HEAD_BONE, 0, 0, 0); r.weights.push(1, 0, 0, 0); }
  const mat = prim.getMaterial();
  return { part: r, color: mat.getBaseColorTexture().getImage(), normal: mat.getNormalTexture().getImage() };
}

/** Triangle budget per group; everything also gets a far version. */
const KEEP = { skirt: 0.4, mantle: 0.7 }, FAR = 0.3;

async function write(name, parts, lods = false) {
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene();
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
  for (const p of parts) {
    const prim = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(p.pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(p.nor))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(p.uv)));
    if (p.joints?.length) prim.setAttribute('JOINTS_0', acc('VEC4', new Uint8Array(p.joints))).setAttribute('WEIGHTS_0', acc('VEC4', new Float32Array(p.weights))).setAttribute('_AO', acc('SCALAR', new Float32Array(p.ao)));
    scene.addChild(doc.createNode(`${p.group}|${p.surface}`).setMesh(doc.createMesh().addPrimitive(prim)));
  }
  await doc.transform(weld());
  if (lods) for (const node of scene.listChildren()) {
    const prim = node.getMesh().listPrimitives()[0], group = node.getName().split('|')[0];
    const cut = (ratio, error) => simplifyPrimitive(prim.clone(), { simplifier: MeshoptSimplifier, ratio, error, lockBorder: false });
    scene.addChild(doc.createNode(`${node.getName()}_lod`).setMesh(doc.createMesh().addPrimitive(cut(FAR * (KEEP[group] ?? 1), 0.02))));
    if (KEEP[group]) node.getMesh().removePrimitive(prim).addPrimitive(cut(KEEP[group], 0.01));
  }
  await doc.transform(prune({ keepAttributes: true }), draco({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 13, quantizeGeneric: 10 }));
  await io.write(`${OUT}/models/${name}.glb`, doc);
  console.log(name, ((await stat(`${OUT}/models/${name}.glb`)).size / 1024).toFixed(0), 'KB');
}

/** Two layers of surcoat: the panels flared to clear the knees, and a turned under-layer closing the gaps between them. */
function layered(p) {
  if (p.group !== 'skirt') return p;
  const out = { ...p, pos: [], nor: [], uv: [...p.uv, ...p.uv], ao: [...p.ao, ...p.ao], joints: [], weights: [] };
  for (const [turn, k] of [[0, 1], [0.8, 0.955]]) for (let i = 0; i < p.pos.length; i += 3) {
    const [x, y, z] = p.pos.slice(i, i + 3), t = Math.min(1, Math.max(0, (1.055 - y) / 0.6)), rx = 0.172 + 0.108 * t ** 0.7, rz = 0.134 + 0.113 * t ** 0.7;
    const a = Math.atan2(x / rx, z / rz) + turn, r = Math.hypot(x / rx, z / rz) * k, X = Math.sin(a) * r * rx * (1 + 0.08 * t), Z = Math.cos(a) * r * rz * (1 + 0.17 * t);
    const [nx, ny, nz] = p.nor.slice(i, i + 3), c = Math.cos(turn), s = Math.sin(turn);
    out.pos.push(X, y, Z); out.nor.push(nx * c + nz * s, ny, nz * c - nx * s);
    const side = Math.max(-1, Math.min(1, X / 0.17)), w = Math.min(0.85, t * 1.2);
    out.joints.push(0, 10, 13, 0); out.weights.push(1 - w, w * (0.5 + side / 2), w * (0.5 - side / 2), 0);
  }
  return out;
}

/** Grade a house's colours: deeper steel, duller cloth. Metalness (the ARM map's blue) says which is which. */
async function graded(house, metal, cloth, saturation) {
  const raw = (f) => sharp(`${WORK}/${f}.png`).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true }), c = await raw(`fighters_${house}`), { data: arm } = await raw('fighters_arm'), d = c.data;
  for (let i = 0; i < d.length; i += 3) {
    const m = arm[i + 2] / 255, g = metal * m + cloth * (1 - m), s = m + saturation * (1 - m), l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, (l + (d[i + k] - l) * s) * g));
  }
  return sharp(d, { raw: { width: c.info.width, height: c.info.height, channels: 3 } }).png().toBuffer();
}

for (const f of Object.values(HEADS)) if (!existsSync(path.join(HEAD_DIR, `${f}.mid.glb`))) throw new Error(`Missing ${f}.mid.glb in ${HEAD_DIR}: unzip rocketbox-threejs-mid.zip there (see README).`);
const heads = await Promise.all(Object.entries(HEADS).map(([g, f]) => head(g, f)));
await mkdir(`${OUT}/tex`, { recursive: true });
await write('fighters', [...(await json('fighters.json')).map(layered), ...heads.map((h) => h.part)], true);
await write('weapons', [...(await json('weapons.json')).map((p) => ({ ...p, joints: [], surface: 'forged' })), ...(await json('guns.json'))]);

if (!process.argv.includes('--meshes')) {
  const tex = [
    ['fighters_nor', `${WORK}/fighters_nor.png`, 1024, 'normal'], ['fighters_arm', `${WORK}/fighters_arm.png`, 1024, 'data'], ['fighters_varrow', await graded('varrow', 0.72, 0.8, 0.62), 1024, 'color'], ['fighters_ashmark', await graded('ashmark', 0.92, 0.72, 0.72), 1024, 'color'],
    ['forged_nor', `${WORK}/weapons_nor.png`, 1024, 'normal'], ['forged_arm', `${WORK}/weapons_arm.png`, 1024, 'data'], ['forged_diff', `${WORK}/weapons_diff.png`, 1024, 'color'],
    ['rifle_nor', `${RIFLE}_nor_gl_2k.jpg`, 1024, 'normal'], ['rifle_arm', `${RIFLE}_arm_2k.jpg`, 1024, 'data'], ['rifle_diff', `${RIFLE}_diff_2k.jpg`, 1024, 'color'],
    ['kit_nor', `${RIFLE}_accesories_nor_gl_2k.jpg`, 512, 'normal'], ['kit_arm', `${RIFLE}_accesories_arm_2k.jpg`, 512, 'data'], ['kit_diff', `${RIFLE}_accesories_diff_2k.jpg`, 1024, 'color'],
    ...heads.flatMap((h) => [[`${h.part.group}_diff`, Buffer.from(h.color), 512, 'color'], [`${h.part.group}_nor`, Buffer.from(h.normal), 512, 'normal']]),
  ];
  const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
  if (only) tex.splice(0, tex.length, ...tex.filter((t) => only.includes(t[0])));
  await Promise.all([0, 1].map(async () => { for (let t; (t = tex.shift());) { await toKtx2(t[1], `${OUT}/tex/${t[0]}.ktx2`, t[2], t[3]); console.log(t[0], ((await stat(`${OUT}/tex/${t[0]}.ktx2`)).size / 1024).toFixed(0), 'KB'); } }));
}
