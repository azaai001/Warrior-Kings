/**
 * npm run assets:rifle - fits the marksman rifle to the game: scripts/models/sm_rifle.fbx -> public/assets/models/armoury_dmr.glb and its pictures.
 * Like the other bought guns it may be used in the game but not given away, and this repository is public: neither the file nor the results (armoury*) are
 * committed. Without them the weapon is drawn as the game's own repeater.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { draco, weld } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { toKtx2 } from '../lib.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..'), HERE = path.join(ROOT, 'scripts/models'), WORK = path.join(ROOT, '.asset-cache/rifle'), OUT = path.join(ROOT, 'public/assets/models/armoury_dmr.glb'), SRC = path.join(HERE, 'sm_rifle.fbx');
if (!existsSync(SRC)) throw new Error('No sm_rifle.fbx in scripts/models.');
mkdirSync(WORK, { recursive: true });
const run = spawnSync(process.env.BLENDER_BIN ?? 'blender', ['-b', '--factory-startup', '--python-exit-code', '1', '-P', path.join(HERE, 'rifle.py'), '--', SRC, WORK], { cwd: WORK, encoding: 'utf8', maxBuffer: 1e8 });
if (run.error?.code === 'ENOENT') throw new Error('Install Blender 4.5, or set BLENDER_BIN to its executable, then run npm run assets:rifle again.');
if (run.error || run.status) throw run.error ?? new Error(run.stdout + run.stderr);
console.log(run.stdout.split('\n').filter((l) => l.startsWith('PART')).join('\n'));

const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(), acc = (type, a) => doc.createAccessor().setType(type).setArray(new Float32Array(a)).setBuffer(buf);
for (const p of JSON.parse(readFileSync(`${WORK}/rifle.json`, 'utf8'))) scene.addChild(doc.createNode(`${p.group}|${p.surface}`).setMesh(doc.createMesh().addPrimitive(doc.createPrimitive().setAttribute('POSITION', acc('VEC3', p.pos)).setAttribute('NORMAL', acc('VEC3', p.nor)).setAttribute('TEXCOORD_0', acc('VEC2', p.uv)))));
await doc.transform(weld(), draco({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }));
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule() }).write(OUT, doc);
console.log('armoury_dmr', ((await stat(OUT)).size / 1024).toFixed(0), 'KB');
if (process.env.SHAPES) process.exit(0);
for (const [k, size, kind] of [['diff', 2048, 'color'], ['nor', 1024, 'normal'], ['arm', 1024, 'data']]) { const to = path.join(ROOT, `public/assets/tex/armoury_dmr_${k}.ktx2`); await toKtx2(`${WORK}/${k}.png`, to, size, kind); console.log(path.basename(to), ((await stat(to)).size / 1024).toFixed(0), 'KB'); }
