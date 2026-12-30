/**
 * npm run assets:guns - fits the bought guns to the game: scripts/models/weapoms*.fbx -> public/assets/models/armoury.glb.
 * The pack ("LOW POLY GUNS" by SNDK STUDIOS BR, Fab standard licence) may be used in the game but not given away, and this
 * repository is public: neither the source nor the results (armoury*) are committed. Without them the game draws its own guns.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { draco, weld } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { toKtx2 } from '../lib.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..'), HERE = path.join(ROOT, 'scripts/models'), WORK = path.join(ROOT, '.asset-cache/models'), OUT = path.join(ROOT, 'public/assets/models/armoury.glb');
const pack = process.argv[2] ?? readdirSync(HERE).filter((f) => /^weapoms.*\.fbx$/i.test(f)).map((f) => path.join(HERE, f))[0];
if (!pack) throw new Error('No weapoms.fbx in scripts/models: download the pack from your Fab library and put it there.');
mkdirSync(WORK, { recursive: true });
const run = spawnSync(process.env.BLENDER_BIN ?? 'blender', ['-b', '--factory-startup', '--python-exit-code', '1', '-P', path.join(HERE, 'armoury.py'), '--', path.resolve(pack), WORK], { cwd: WORK, encoding: 'utf8', maxBuffer: 1e8 });
if (run.error?.code === 'ENOENT') throw new Error('Install Blender 4.5, or set BLENDER_BIN to its executable, then run npm run assets:guns again.');
if (run.error || run.status) throw run.error ?? new Error(run.stdout + run.stderr);
console.log(run.stdout.split('\n').filter((l) => l.startsWith('PART')).join('\n'));

const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(), acc = (type, a) => doc.createAccessor().setType(type).setArray(new Float32Array(a)).setBuffer(buf);
for (const p of JSON.parse(readFileSync(`${WORK}/armoury.json`, 'utf8'))) {
  const prim = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', p.pos)).setAttribute('NORMAL', acc('VEC3', p.nor)).setAttribute('TEXCOORD_0', acc('VEC2', p.uv));
  scene.addChild(doc.createNode(`${p.group}|${p.surface}`).setMesh(doc.createMesh().addPrimitive(prim)));
}
await doc.transform(weld(), draco({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }));
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule() }).write(OUT, doc);
console.log('armoury', ((await stat(OUT)).size / 1024).toFixed(0), 'KB');
const TEX = path.join(ROOT, 'public/assets/tex');
// ONLY=revolver,sawnoff redoes just those pictures; the two small guns need half the size.
for (const [gun, full] of [['ak', 2048], ['shotgun', 2048], ['revolver', 1024], ['sawnoff', 1024]].filter(([g]) => !process.env.ONLY || process.env.ONLY.split(',').includes(g))) await Promise.all([['diff', full, 'color'], ['nor', full, 'normal'], ['arm', full / 2, 'data']].map(async ([k, size, kind]) => { const to = `${TEX}/armoury_${gun}_${k}.ktx2`; await toKtx2(`${WORK}/armoury_${gun}_${k}.png`, to, size, kind); console.log(path.basename(to), ((await stat(to)).size / 1024).toFixed(0), 'KB'); }));
