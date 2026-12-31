/**
 * npm run assets:moves - the acted motions: falls, cheers, grief, and how people stand about. Writes public/assets/models/moves.bin.
 * Reads combat_essentials*.zip and animation_pack_basic*.unitypackage from scripts/models. The game may use them but not share the files, and this repository is public, so
 * neither the packs nor the result is committed. Without the file everyone moves as the code alone bends them.
 *
 * The file: the length of a header, the header, then for every frame sixteen turns (x y z w) and how far the hips have gone (x z, to 4 m), as 16-bit numbers.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..'), HERE = path.join(ROOT, 'scripts/models'), WORK = path.join(ROOT, '.asset-cache/moves');
const pack = (like) => { const f = readdirSync(HERE).find((n) => like.test(n)); if (!f) throw new Error(`No pack like ${like} in scripts/models.`); return path.join(HERE, f); };
const packs = [pack(/^combat_essentials.*\.zip$/i), pack(/^animation_pack_basic.*\.unitypackage$/i)], raw = path.join(WORK, 'moves.json'); mkdirSync(WORK, { recursive: true });
const run = spawnSync(process.env.BLENDER_BIN ?? 'blender', ['-b', '--factory-startup', '--python-exit-code', '1', '-P', path.join(HERE, 'moves.py'), '--', ...packs, raw], { cwd: WORK, encoding: 'utf8', maxBuffer: 1e8 });
if (run.error?.code === 'ENOENT') throw new Error('Install Blender 4.5, or set BLENDER_BIN to its executable, then run npm run assets:moves again.');
if (run.error || run.status) throw run.error ?? new Error(run.stdout + run.stderr);

const head = {}, body = []; let from = 0;
for (const [name, { fps, frames }] of Object.entries(JSON.parse(readFileSync(raw, 'utf8')))) {
  head[name] = { fps, from, frames: frames.length }; from += frames.length;
  for (const f of frames) f.forEach((v, i) => body.push(Math.round(Math.max(-1, Math.min(1, i < 64 ? v : v / 4)) * 32767)));
}
let text = JSON.stringify(head); while ((4 + text.length) % 2) text += ' ';
const size = Buffer.alloc(4); size.writeUInt32LE(text.length); const file = Buffer.concat([size, Buffer.from(text), Buffer.from(Int16Array.from(body).buffer)]);
writeFileSync(path.join(ROOT, 'public/assets/models/moves.bin'), file); console.log(`moves.bin ${(file.length / 1024).toFixed(0)} KB:`, Object.entries(head).map(([n, h]) => `${n} ${(h.frames / h.fps).toFixed(1)}s`).join(', '));
