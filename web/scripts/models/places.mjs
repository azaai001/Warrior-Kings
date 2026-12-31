/**
 * npm run assets:places - builds the two bot maps' models from the Fab packs: scripts/models/*.zip -> public/assets/models/place_*.glb.
 * "Slum Alley" (f05) and "Medieval Castle" (f16) by Atlas Kits, "Military Free" and "Free Realistic Rocks", under the Fab standard licence: they may be used in the
 * game but not given away, and this repository is public. Neither the packs nor the results are committed. Without them the maps are not offered.
 * Two hides from "Animal Rug Pack - Free Version" become small pictures for the floors of the story (story/render/hides.ts).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { draco, prune, weld } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '../..'), HERE = path.join(ROOT, 'scripts/models'), WORK = path.join(ROOT, '.asset-cache/places'), PACKS = path.join(WORK, 'packs');
for (const [dir, like] of [['f05', /^f05.*\.zip$/i], ['f16', /^f16.*\.zip$/i], ['military', /^military_free.*\.zip$/i], ['rocks', /^free-realistic-rocks.*\.zip$/i], ['rugs', /^animal_rug.*\.zip$/i]]) {
  if (existsSync(path.join(PACKS, dir))) continue;
  const zip = readdirSync(HERE).find((f) => like.test(f)); if (!zip) throw new Error(`No ${dir} pack in scripts/models: download it from your Fab library and put the zip there.`);
  mkdirSync(path.join(PACKS, dir), { recursive: true }); const r = spawnSync('unzip', ['-qo', path.join(HERE, zip), '-d', path.join(PACKS, dir)], { encoding: 'utf8' }); if (r.error || r.status) throw r.error ?? new Error(r.stderr);
}
const run = spawnSync(process.env.BLENDER_BIN ?? 'blender', ['-b', '--factory-startup', '--python-exit-code', '1', '-P', path.join(HERE, 'places.py'), '--', PACKS, WORK], { cwd: WORK, encoding: 'utf8', maxBuffer: 1e8 });
if (run.error?.code === 'ENOENT') throw new Error('Install Blender 4.5, or set BLENDER_BIN to its executable, then run npm run assets:places again.');
if (run.error || run.status) throw run.error ?? new Error(run.stdout + run.stderr);
console.log(run.stdout.split('\n').filter((l) => /^(SIZE|NOCOLOUR)/.test(l)).join('\n'));

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule() });
for (const name of ['town', 'castle']) {
  const doc = await io.read(path.join(WORK, `place_${name}.glb`)), out = path.join(ROOT, `public/assets/models/place_${name}.glb`);
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) { const c = p.getAttribute('COLOR_0'), a = c.getArray(), top = a instanceof Float32Array ? 1 : a instanceof Uint16Array ? 65535 : 255; c.setArray(Uint8Array.from(a, (v) => Math.round((v / top) * 255))).setNormalized(true); p.setMaterial(null); }
  await doc.transform(weld(), prune({ keepAttributes: true }), draco({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8 }));
  await io.write(out, doc); console.log(path.basename(out), ((await stat(out)).size / 1024).toFixed(0), 'KB');
}
// The hides' outlines are in their alpha, which our KTX2 settings drop: small WebP pictures keep it.
for (const [name, file] of [['cow', 'CowRug'], ['deer', 'DeerRug3']]) {
  const src = path.join(PACKS, 'rugs/Animal Rug Pack - Free Version/Textures', file, `T_${file}_Color.png`), out = path.join(ROOT, `public/assets/tex/hide_${name}.webp`);
  await sharp(src, { limitInputPixels: false }).resize(512, 512, { fit: 'fill' }).webp({ quality: 80, alphaQuality: 85 }).toFile(out); console.log(path.basename(out), ((await stat(out)).size / 1024).toFixed(0), 'KB');
}
