/** Prints every spoken line as JSON: file name, voice, words. */
import { CHAPTERS } from '../../src/story/sim/chapters';
import { HERALD } from '../../src/game/sim/herald';
import { clip } from '../../src/lib/voice';
import { spoken, street } from '../../src/story/sim/script';

const all = new Map([...CHAPTERS.flatMap((c) => [...spoken(c), ...street(c)]), ...HERALD].map(([who, text]) => [clip(who, text), { who, text }]));
process.stdout.write(JSON.stringify([...all].map(([file, l]) => ({ file, ...l })))); 
