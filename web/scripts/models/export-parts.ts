/** Step 1 of `npm run assets:models`: writes the shapes Blender will detail and bake. */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BIND, BONES, fighterPieces } from './fighter-parts';
import { weaponShapes } from './weapon-parts';

const out = path.resolve(import.meta.dirname, '../../.asset-cache/models');
mkdirSync(out, { recursive: true });
const pieces = fighterPieces();
writeFileSync(path.join(out, 'parts.json'), JSON.stringify({ bones: BONES, bind: BIND, pieces, weapons: weaponShapes() }));
console.log(`${pieces.length} pieces`);
