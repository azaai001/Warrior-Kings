/** npm run assets:models - runs the whole model pipeline (about 15 minutes on two cores). Pass a texture size to preview, e.g. `-- 512`. */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fetchModel } from '../lib.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..'), HERE = path.join(ROOT, 'scripts/models'), WORK = path.join(ROOT, '.asset-cache/models');
const BLENDER = process.env.BLENDER_BIN ?? 'blender', size = process.argv[2] ?? '2048';
const run = (cmd, args) => { const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit' }); if (r.error || r.status) throw r.error ?? new Error(`${path.basename(cmd)} ${args.at(-1)} failed`); };
const blender = (script, ...args) => run(BLENDER, ['-b', '--python-exit-code', '1', '-P', path.join(HERE, script), '--', ...args]);

const rifle = await fetchModel('bolt_action_rifle_7_62', path.join(ROOT, '.asset-cache'), '2k');
run('npx', ['tsx', path.join(HERE, 'export-parts.ts')]);
blender('guns.py', rifle, WORK);
blender('bake.py', WORK, 'weapons', size);
blender('bake.py', WORK, 'fighters', size);
run('node', [path.join(HERE, 'pack.mjs')]);
