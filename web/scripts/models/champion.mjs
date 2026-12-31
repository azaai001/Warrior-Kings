/**
 * npm run assets:champion - fits the gladiator to the arena: public/assets/models/champion.glb and champion_* pictures.
 * Reads the pack from scripts/models: glad*.zip, or the unfinished browser download it first came as, which holds the body and all but a few small pictures.
 * The game may use it but not share the files, and this repository is public, so neither the pack nor the results are committed. Without them every fighter of Benin is
 * the story's warrior.
 */
import { spawnSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { crc32, inflateRawSync } from 'node:zlib';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { draco, weld } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';
import { toKtx2 } from '../lib.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..'), HERE = path.join(ROOT, 'scripts/models'), WORK = path.join(ROOT, '.asset-cache/champion'), PACK = path.join(WORK, 'pack');
/** Unpacks every whole file of a zip, reading from the front, so a download that stopped short still gives what it has. False if it is not this pack. */
function unpack(zip) {
  const size = statSync(zip).size, f = openSync(zip, 'r'), read = (at, n) => { const b = Buffer.alloc(n); return b.subarray(0, readSync(f, b, 0, n, at)); }; let at = 0, body = false;
  try {
    while (at + 30 <= size) {
      const h = read(at, 30); if (h.readUInt32LE(0) !== 0x04034b50 || h.readUInt16LE(6) & 8) break;
      const [crc, n] = [h.readUInt32LE(14), h.readUInt32LE(18)], name = read(at + 30, h.readUInt16LE(26)).toString(), from = at + 30 + h.readUInt16LE(26) + h.readUInt16LE(28);
      if (at === 0 && !/^(source|textures)\//.test(name)) return false; if (from + n > size) { console.warn(`${path.basename(zip)} stops short, in ${name}`); break; }
      const data = h.readUInt16LE(8) ? inflateRawSync(read(from, n)) : read(from, n); if (crc32(data) !== crc) throw new Error(`${name} is damaged: download the pack again.`);
      if (!name.endsWith('/')) writeFileSync(path.join(PACK, path.basename(name)), data); body ||= path.basename(name) === 'Glad.fbx'; at = from + n;
    }
  } finally { closeSync(f); }
  return body;
}
if (!existsSync(path.join(PACK, 'Glad.fbx'))) {
  mkdirSync(PACK, { recursive: true }); const found = readdirSync(HERE).filter((f) => /^glad.*\.zip$/i.test(f) || /\.crdownload$/i.test(f)).sort((a, b) => Number(/\.crdownload$/.test(a)) - Number(/\.crdownload$/.test(b)));
  if (!found.some((f) => unpack(path.join(HERE, f)))) throw new Error('No gladiator pack in scripts/models: download it and put it there as glad.zip.');
}
const run = spawnSync(process.env.BLENDER_BIN ?? 'blender', ['-b', '--factory-startup', '--python-exit-code', '1', '-P', path.join(HERE, 'champion.py'), '--', path.join(PACK, 'Glad.fbx'), WORK], { cwd: WORK, encoding: 'utf8', maxBuffer: 1e8 });
if (run.error?.code === 'ENOENT') throw new Error('Install Blender 4.5, or set BLENDER_BIN to its executable, then run npm run assets:champion again.');
if (run.error || run.status) throw run.error ?? new Error(run.stdout + run.stderr);
console.log(run.stdout.split('\n').filter((l) => /^(PART|SIZE|FRAME)/.test(l)).join('\n'));

const { mesh, frame, pictures } = JSON.parse(readFileSync(`${WORK}/champion.json`, 'utf8')), OUT = path.join(ROOT, 'public/assets/models/champion.glb');
const doc = new Document(), buf = doc.createBuffer(), acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf);
const prim = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(mesh.pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(mesh.nor))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(mesh.uv))).setAttribute('JOINTS_0', acc('VEC4', new Uint8Array(mesh.joints))).setAttribute('WEIGHTS_0', acc('VEC4', new Float32Array(mesh.weights)));
doc.createScene().addChild(doc.createNode('champion').setMesh(doc.createMesh().addPrimitive(prim)).setExtras({ frame }));
await doc.transform(weld(), draco({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 13, quantizeGeneric: 12 }));
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule() }).write(OUT, doc);
console.log('champion', ((await stat(OUT)).size / 1024).toFixed(0), 'KB');
if (process.env.SHAPES) process.exit(0);

/** One picture of a part, or a plain colour where the pack has none. */
const part = (name, kind, size, plain) => { const f = path.join(PACK, `${name}_${kind}.png`); if (!existsSync(f)) console.warn(`no ${name}_${kind}: plain`); return existsSync(f) ? sharp(f, { limitInputPixels: false }).resize(size, size, { fit: 'fill' }).toColourspace('srgb').removeAlpha() : sharp({ create: { width: size, height: size, channels: 3, background: plain } }); };
const grey = (name, kind, size, v) => part(name, kind, size, { r: v, g: v, b: v }).extractChannel(0).raw().toBuffer();
const sheet = async (k, size, f) => { const layers = []; for (const [n, x, y, s] of pictures) { const q = size / 2048; layers.push({ input: await f(n, s * q), left: x * q, top: y * q }); } const to = `${WORK}/${k}.png`; await sharp({ create: { width: size, height: size, channels: 3, background: k === 'nor' ? '#8080ff' : '#404040' } }).composite(layers).png().toFile(to); return to; };
/** The pack's skin is pale clay with veins of gold. The clay becomes the deep brown of the warriors he stands among; the gold stays. */
const SKIN = new Set(['Body', 'Head', 'Mask', 'Arm', 'Leg']), BROWN = [0.56, 0.37, 0.27];
const golden = (r, b) => Math.max(0, Math.min(1, ((r - b) / Math.max(1, r) - 0.3) / 0.15)) * Math.min(1, r / 150);
const colour = async (n, s) => {
  const p = part(n, 'Base_color', s, '#6b5a4a'); if (!SKIN.has(n)) return p.png().toBuffer();
  const px = await p.raw().toBuffer(); for (let i = 0; i < px.length; i += 3) { const [r, , b] = px.subarray(i, i + 3), gold = golden(r, b); for (let k = 0; k < 3; k++) px[i + k] *= BROWN[k] + (1 - BROWN[k]) * gold; }
  return sharp(px, { raw: { width: s, height: s, channels: 3 } }).png().toBuffer();
};
const jobs = [
  ['diff', 2048, 'color', await sheet('diff', 2048, colour)],
  // Its normals are for DirectX: green is turned round to match the rest. They have 16 bits a channel, so they are brought down to 8 first.
  ['nor', 1024, 'normal', await sheet('nor', 1024, async (n, s) => { const px = await part(n, 'Normal_DirectX', s, '#8080ff').raw({ depth: 'uchar' }).toBuffer(); for (let i = 1; i < px.length; i += 3) px[i] = 255 - px[i]; return sharp(px, { raw: { width: s, height: s, channels: 3 } }).png().toBuffer(); })],
  ['arm', 1024, 'data', await sheet('arm', 1024, async (n, s) => { const [a, r, m] = await Promise.all([grey(n, 'Mixed_AO', s, 255), grey(n, 'Roughness', s, 150), grey(n, 'Metallic', s, n === 'bArmor' ? 190 : 0)]), px = Buffer.alloc(s * s * 3); for (let i = 0; i < s * s; i++) { px[i * 3] = a[i]; px[i * 3 + 1] = SKIN.has(n) ? Math.max(r[i], 135) : r[i]; px[i * 3 + 2] = SKIN.has(n) ? 0 : m[i]; } return sharp(px, { raw: { width: s, height: s, channels: 3 } }).png().toBuffer(); })],
];
for (const [k, size, kind, from] of jobs) { const to = path.join(ROOT, `public/assets/tex/champion_${k}.ktx2`); await toKtx2(from, to, size, kind); console.log(path.basename(to), ((await stat(to)).size / 1024).toFixed(0), 'KB'); }
