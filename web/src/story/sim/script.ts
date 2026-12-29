import { FOLK_ROLES, linesFor, type Mood } from './town';
import { World, type Chapter, type Line } from './world';

/** Everything a chapter says aloud, as [voice, words]: narration and goals are read by `narrator`. */
export function spoken(c: Chapter): Line[] {
  const out: Line[] = [];
  for (const b of c.beats) {
    if (b.type === 'tell') out.push(...b.text.map((t): Line => ['narrator', t]));
    if ('task' in b && b.task) out.push(['narrator', aloud(b.task)]);
    if (b.type === 'say' || b.type === 'talk') out.push(...b.lines);
    if (b.type === 'find') out.push(...b.items.flatMap((i) => i.say ?? []));
    if (b.type === 'choose') out.push(b.prompt, ...b.options.flatMap((o) => o.reply));
  }
  return out;
}
/** What people in the street may say. Women at the stalls have their own voice. */
export function street(c: Chapter): Line[] {
  const w = new World(c), out: Line[] = []; if (!w.town) return out;
  for (const name of new Set([c.hero.name, ...(c.id === 'return' ? ['Oba Ewuare'] : [])])) {
    w.hero.name = name;
    for (const mood of ['bustle', 'tense', 'alarm', 'home'] as Mood[]) for (const role of FOLK_ROLES) for (const support of [false, true]) for (const l of linesFor(w, { role, support }, mood)) { out.push(l); if (WOMEN.has(l[0])) out.push([`${l[0]}-f`, l[1]]); }
  }
  return out;
}
const WOMEN = new Set(['trader', 'shopper']);
/** The voice for a line, given the look of the person saying it. */
export const voiceFor = (who: string, look?: string) => (look === 'buyer' && WOMEN.has(who) ? `${who}-f` : who);
/** Key hints such as "(H)" are for reading, not for saying. */
export const aloud = (task: string) => task.replace(/\s*\([A-Z]\)/g, '');

/** File name of a recorded line: FNV-1a over voice and words, so an edited line can never play an old recording. */
export function clip(who: string, text: string) {
  let h = 0xcbf29ce484222325n; for (const b of new TextEncoder().encode(`${who}|${text}`)) h = ((h ^ BigInt(b)) * 0x100000001b3n) & 0xffffffffffffffffn;
  return h.toString(16).padStart(16, '0');
}
