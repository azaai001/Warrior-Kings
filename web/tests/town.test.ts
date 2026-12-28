import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../src/story/sim/chapters';
import { CITY, slide } from '../src/story/sim/place';
import { isFolk, moodOf } from '../src/story/sim/town';
import { pilot } from '../src/story/sim/pilot';
import { World, still } from '../src/story/sim/world';

const chapter = (id: string) => CHAPTERS.find((c) => c.id === id)!;
const open = (id: string) => {
  const w = new World(chapter(id));
  for (let n = 0; n < 400 && w.talking; n++) w.step(1 / 60, { ...still(w.hero.yaw), press: ['next'] });
  return w;
};
const folk = (w: World) => w.actors.filter(isFolk);
const advance = (w: World, seconds: number, input = still(w.hero.yaw)) => { for (let n = 0; n < seconds * 60; n++) w.step(1 / 60, n === 0 ? input : { ...input, press: [] }); };

describe('daily life in Benin City', () => {
  it('fills the city and leaves the conference room empty', () => {
    const city = open('return'), hall = new World(chapter('conference'));
    expect(folk(city).length).toBeGreaterThanOrEqual(12);
    expect(new Set(folk(city).map((a) => a.look)).size).toBeGreaterThanOrEqual(5);
    expect(hall.town).toBeNull();
    expect(folk(hall)).toHaveLength(0);
  });

  it('keeps carriers walking and citizens clear of walls', () => {
    const w = open('conqueror'), carrier = folk(w).find((a) => a.look === 'porter')!;
    let walked = 0, px = carrier.x, pz = carrier.z;
    for (let n = 0; n < 8 * 60; n++) { w.step(1 / 60, still(w.hero.yaw)); walked += Math.hypot(carrier.x - px, carrier.z - pz); px = carrier.x; pz = carrier.z; }
    expect(walked).toBeGreaterThan(2.5);
    for (const a of folk(w)) {
      const p = { x: a.x, z: a.z }; slide(CITY, p, 0.32);
      expect(Math.hypot(p.x - a.x, p.z - a.z)).toBeLessThan(0.08);
      expect(a.x).toBeGreaterThan(CITY.bounds.x0); expect(a.z).toBeLessThan(CITY.bounds.z1);
    }
  });

  it('keeps a talking pair from freezing in place', () => {
    const w = open('return'), pair = folk(w).find((a) => a.name === 'A citizen')!;
    const yaw = pair.yaw, at = { x: pair.x, z: pair.z };
    advance(w, 4);
    const moved = Math.hypot(pair.x - at.x, pair.z - at.z) > 0.15 || Math.abs(Math.atan2(Math.sin(pair.yaw - yaw), Math.cos(pair.yaw - yaw))) > 0.15 || pair.gesture > 0.1;
    expect(moved).toBe(true);
  });

  it('does not move in a single locked loop', () => {
    const w = open('mother'), porter = folk(w).find((a) => a.name === 'A water carrier')!;
    const samples: number[] = [];
    for (let k = 0; k < 6; k++) { const z = porter.z; advance(w, 1.5); samples.push(Math.abs(porter.z - z)); }
    expect(new Set(samples.map((v) => v.toFixed(2))).size).toBeGreaterThan(2);
  });
});

describe('reactions', () => {
  it('steps aside when the player sprints past', () => {
    const w = open('conqueror'), carrier = folk(w).find((a) => a.name === 'A water carrier')!;
    w.move(carrier.x, carrier.z + 2.4, 0);
    const side = carrier.x;
    for (let n = 0; n < 28; n++) w.step(1 / 60, { ...still(0), forward: 1, sprint: true });
    expect(Math.abs(carrier.x - side)).toBeGreaterThan(0.25);
    expect(Math.hypot(carrier.x - w.hero.x, carrier.z - w.hero.z)).toBeGreaterThan(0.7);
  });

  it('turns toward the player, and shows respect for a mask or the eben', () => {
    const w = open('refusal');
    const elder = folk(w).find((a) => a.look === 'elderfolk')!;
    w.move(elder.x + 1.6, elder.z + 0.4, Math.PI);
    advance(w, 1.2);
    const face = Math.atan2(-(w.hero.x - elder.x), -(w.hero.z - elder.z));
    expect(Math.abs(Math.atan2(Math.sin(elder.yaw - face), Math.cos(elder.yaw - face)))).toBeLessThan(0.7);
    w.gear.mask = 'warrior';
    advance(w, 0.8);
    expect(w.town!.folk.find((f) => f.id === elder.id)!.phase === 'respect' || elder.gesture > 0.2).toBe(true);
  });

  it('answers the war horn and a nearby swing', () => {
    const w = open('invasion');
    w.gear.horn = true;
    const near = folk(w).find((a) => a.look !== 'warrior')!;
    w.move(near.x + 1.5, near.z, -Math.PI / 2);
    w.step(1 / 60, { ...still(-Math.PI / 2), press: ['horn'] });
    expect(w.town!.folk.some((f) => f.support || f.gesture > 0.2)).toBe(true);
    const before = Math.hypot(near.x - w.hero.x, near.z - w.hero.z);
    w.hero.weapon = 'ada'; w.hero.act = 'idle';
    w.step(1 / 60, { ...still(-Math.PI / 2), attack: true });
    advance(w, 0.45);
    expect(Math.hypot(near.x - w.hero.x, near.z - w.hero.z)).toBeGreaterThan(before + 0.15);
  });

  it('matches the chapter: tense talk, then shelter in the invasion', () => {
    const calm = open('return'), tense = open('refusal'), war = open('invasion');
    expect(moodOf(calm)).toBe('bustle');
    expect(moodOf(tense)).toBe('tense');
    expect(moodOf(war)).toBe('alarm');
    const start = folk(war).map((a) => ({ id: a.id, z: a.z }));
    advance(war, 5);
    const moved = folk(war).filter((a) => {
      const s = start.find((q) => q.id === a.id)!;
      return Math.hypot(a.x - (folk(war).find((b) => b.id === a.id)?.x ?? a.x), a.z - s.z) > 0.8 || war.town!.folk.find((f) => f.id === a.id)!.phase === 'flee' || war.town!.folk.find((f) => f.id === a.id)!.phase === 'shelter' || war.town!.folk.find((f) => f.id === a.id)!.phase === 'rally';
    });
    expect(moved.length).toBeGreaterThan(6);
    expect(war.town!.folk.filter((f) => f.phase === 'flee' || f.phase === 'shelter' || f.phase === 'rally').length).toBeGreaterThan(6);
  });
});

describe('street encounters', () => {
  it('lets the player greet a citizen without advancing the chapter', () => {
    const w = open('return'), trader = folk(w).find((a) => a.look === 'marketer')!;
    const beat = w.beat;
    w.move(trader.x, trader.z + 1.3, Math.PI);
    advance(w, 0.3);
    expect(w.prompt?.id.startsWith('folk')).toBe(true);
    w.step(1 / 60, { ...still(Math.PI), press: ['use'] });
    expect(w.lines?.length).toBeGreaterThan(0);
    expect(w.lines![0][1].length).toBeGreaterThan(12);
    for (let n = 0; n < 8 && w.talking; n++) w.step(1 / 60, { ...still(), press: ['next'] });
    expect(w.talking).toBe(false);
    expect(w.beat).toBe(beat);
  });

  it('does not steal an objective prompt or offer talk in a fight', () => {
    const w = open('return');
    for (let n = 0; n < 60 * 80 && w.current?.type !== 'talk'; n++) { w.step(1 / 60, pilot(w, n)); if (w.fallen) w.retry(); }
    expect(w.current?.type).toBe('talk');
    const emotan = w.npc('emotan')!;
    w.move(emotan.x, emotan.z + 1.2, 0);
    w.step(1 / 60, still());
    expect(w.prompt?.id).toBe('emotan');
    const war = open('invasion');
    war.add('redcoat', 'soldierA', war.hero.x, war.hero.z + 3, 'rifle');
    const person = folk(war)[0];
    war.move(person.x, person.z + 1.1, 0);
    war.step(1 / 60, still());
    expect(war.prompt?.id.startsWith('folk') ?? false).toBe(false);
  });

  it('gives way so the player is not pinned', () => {
    const w = open('conqueror'), person = folk(w)[0];
    w.move(person.x, person.z, 0);
    advance(w, 1.2);
    expect(Math.hypot(person.x - w.hero.x, person.z - w.hero.z)).toBeGreaterThan(0.7);
  });

  it('remembers which citizen is speaking, even when names repeat', () => {
    const w = open('return'), elder = folk(w).filter((a) => a.name === 'An elder')[1];
    w.move(elder.x + 0.9, elder.z + 1, 0);
    for (let n = 0; n < 120 && w.prompt?.id !== elder.tag; n++) w.step(1 / 60, still());
    const tag = w.prompt!.id; w.step(1 / 60, { ...still(), press: ['use'] });
    expect(w.speaker?.tag).toBe(tag);
  });
});
