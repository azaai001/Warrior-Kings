/**
 * npm run assets:m4 - fits the bought M4 and scope to the game: scripts/models/m4_animations.zip and lowpoly10xscope.zip -> public/assets/models/armoury_m4.glb.
 * They may be used in the game but not given away, and this repository is public: neither the packs nor the results (armoury*) are committed. Without them
 * the M4 is drawn as the game's own repeater, and the scope as its own spyglass.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { draco, weld } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';
import { toKtx2 } from '../lib.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..'), HERE = path.join(ROOT, 'scripts/models'), WORK = path.join(ROOT, '.asset-cache/m4'), OUT = path.join(ROOT, 'public/assets/models/armoury_m4.glb'), TEX = path.join(ROOT, 'public/assets/tex');
for (const [dir, like] of [['m4', /^m4_animations.*\.zip$/i], ['scope', /^lowpoly10xscope.*\.zip$/i]]) {
  if (existsSync(path.join(WORK, dir))) continue;
  const zip = readdirSync(HERE).find((f) => like.test(f)); if (!zip) throw new Error(`No ${dir} pack in scripts/models: download it from your library and put the zip there.`);
  mkdirSync(path.join(WORK, dir), { recursive: true }); const r = spawnSync('unzip', ['-qo', path.join(HERE, zip), '-d', path.join(WORK, dir)], { encoding: 'utf8' }); if (r.error || r.status) throw r.error ?? new Error(r.stderr);
}
const M4 = path.join(WORK, 'm4/M4 Animations'), SCOPE = path.join(WORK, 'scope');
const run = spawnSync(process.env.BLENDER_BIN ?? 'blender', ['-b', '--factory-startup', '--python-exit-code', '1', '-P', path.join(HERE, 'm4.py'), '--', `${M4}/M4.fbx`, `${SCOPE}/Model/lowpoly10xscope.fbx`, WORK], { cwd: WORK, encoding: 'utf8', maxBuffer: 1e8 });
if (run.error?.code === 'ENOENT') throw new Error('Install Blender 4.5, or set BLENDER_BIN to its executable, then run npm run assets:m4 again.');
if (run.error || run.status) throw run.error ?? new Error(run.stdout + run.stderr);
console.log(run.stdout.split('\n').filter((l) => l.startsWith('PART')).join('\n'));

const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(), acc = (type, a) => doc.createAccessor().setType(type).setArray(new Float32Array(a)).setBuffer(buf);
for (const p of JSON.parse(readFileSync(`${WORK}/m4.json`, 'utf8'))) scene.addChild(doc.createNode(`${p.group}|${p.surface}`).setMesh(doc.createMesh().addPrimitive(doc.createPrimitive().setAttribute('POSITION', acc('VEC3', p.pos)).setAttribute('NORMAL', acc('VEC3', p.nor)).setAttribute('TEXCOORD_0', acc('VEC2', p.uv)))));
await doc.transform(weld(), draco({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }));
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule() }).write(OUT, doc);
console.log('armoury_m4', ((await stat(OUT)).size / 1024).toFixed(0), 'KB');
if (process.env.ONLY === 'shapes') process.exit(0);

const grey = (file, size) => sharp(file).resize(size, size, { fit: 'fill' }).removeAlpha().toColourspace('b-w').raw().toBuffer();
/** Occlusion, roughness and metal in one picture. */
const pack = async (n, size, f) => { const px = Buffer.alloc(size * size * 3); for (let i = 0; i < size * size; i++) f(i).forEach((v, k) => { px[i * 3 + k] = Math.max(0, Math.min(255, v)); }); const to = `${WORK}/${n}_arm.png`; await sharp(px, { raw: { width: size, height: size, channels: 3 } }).png().toFile(to); return to; };
const paint = await grey(`${M4}/M4_D.png`, 1024), rough = await grey(`${SCOPE}/Textures/PBR/lowpoly10xscope_Roughness.png`, 512), metal = await grey(`${SCOPE}/Textures/PBR/lowpoly10xscope_Metallic.png`, 512), shade = await grey(`${SCOPE}/Textures/Sketchfab/lowpoly10xscope_AO.jpg`, 512);
// The M4 has colour and normals only: worn, paler places are smoother and show more metal. Its black is lifted a little, or it is a hole in the sunlight.
await sharp(`${M4}/M4_D.png`).removeAlpha().linear(1.5, 6).png().toFile(`${WORK}/m4_diff.png`);
// The scope's normals are for DirectX: green is turned round to match the rest. They have 16 bits a channel, so they are brought down to 8 first.
const bumps = await sharp(`${SCOPE}/Textures/PBR/lowpoly10xscope_Normal.png`).toColourspace('srgb').removeAlpha().raw({ depth: 'uchar' }).toBuffer({ resolveWithObject: true }); for (let i = 1; i < bumps.data.length; i += 3) bumps.data[i] = 255 - bumps.data[i];
await sharp(bumps.data, { raw: { width: bumps.info.width, height: bumps.info.height, channels: 3 } }).png().toFile(`${WORK}/scope_nor.png`);
const jobs = [
  ['m4_diff', `${WORK}/m4_diff.png`, 2048, 'color'], ['m4_nor', `${M4}/M4_N.png`, 1024, 'normal'], ['m4_arm', await pack('m4', 1024, (i) => [255, 150 - paint[i] * 0.7, 90 + paint[i] * 1.2]), 1024, 'data'],
  ['optic_diff', `${SCOPE}/Textures/PBR/lowpoly10xscope_BaseColor.png`, 1024, 'color'], ['optic_nor', `${WORK}/scope_nor.png`, 512, 'normal'], ['optic_arm', await pack('scope', 512, (i) => [shade[i], rough[i], metal[i]]), 512, 'data'],
];
for (const [n, from, size, kind] of jobs) { const to = `${TEX}/armoury_${n}.ktx2`; await toKtx2(from, to, size, kind); console.log(path.basename(to), ((await stat(to)).size / 1024).toFixed(0), 'KB'); }
