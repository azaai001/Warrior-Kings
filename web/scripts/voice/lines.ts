/** Prints every spoken line as JSON: file name, voice, words. */
import { CHAPTERS } from '../../src/story/sim/chapters';
import { clip, spoken, street } from '../../src/story/sim/script';

const all = new Map(CHAPTERS.flatMap((c) => [...spoken(c), ...street(c)]).map(([who, text]) => [clip(who, text), { who, text }]));
process.stdout.write(JSON.stringify([...all].map(([file, l]) => ({ file, ...l })))); 
