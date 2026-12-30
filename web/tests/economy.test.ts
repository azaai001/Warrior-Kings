import { describe, expect, it } from 'vitest';
import { ITEMS, lookOf, starterOwned } from '../src/economy/catalog';
import { ARENA, CACHE_COWRIES, CACHES, STORY_KILL_CAP, arenaPayout, challengesMet, killCowries, levelManillas, storyPayout, sumLines } from '../src/economy/earn';
import { buy, credit, emptyWallet, equip, mergeGuest, sanitizeWallet } from '../src/economy/wallet';
import { catalogSafe, validateArenaClaim, validateBuy, validateEquip, validateStoryClaim } from '../src/economy/validate';
import { MANILLA_PAYMENTS, creditManillasFromPayment } from '../src/economy/payments';
import { World } from '../src/story/sim/world';
import { CHAPTERS } from '../src/story/sim/chapters';
import { slide } from '../src/story/sim/place';
import { Match } from '../src/game/sim/match';
import { PHASE } from '../src/game/sim/modes';
import { defaultLoadout } from '../src/game/sim/weapons';

describe('the purse', () => {
  it('starts with the free kit and nothing else', () => {
    const w = emptyWallet();
    expect(w.cowries).toBe(0); expect(w.manillas).toBe(0);
    expect(w.owned).toEqual(starterOwned());
    expect(lookOf(w.equipped).banner).toBeNull();
  });

  it('sells cosmetics only, never power or the masks', () => {
    expect(catalogSafe()).toBe(true);
    expect(ITEMS.every((i) => ['armor', 'ada', 'eben', 'paint', 'banner', 'allies'].includes(i.slot))).toBe(true);
    expect(ITEMS.some((i) => /mask|damage|health|ammo/i.test(i.id + i.name))).toBe(false);
  });

  it('buys, refuses a short purse, and will not sell the same piece twice', () => {
    let w = credit(emptyWallet(), 80, 0);
    const bought = buy(w, 'armor-bronze'); expect(bought.ok).toBe(true); if (bought.ok) w = bought.wallet;
    expect(w.cowries).toBe(0); expect(w.owned).toContain('armor-bronze');
    expect(buy(w, 'armor-bronze').ok).toBe(false);
    expect(buy(w, 'armor-coral').ok).toBe(false);
    expect(buy(credit(emptyWallet(), 0, 2), 'armor-night').ok).toBe(true);
  });

  it('equips only what is owned, and keeps the look', () => {
    let w = credit(emptyWallet(), 80, 0);
    expect(equip(w, 'armor', 'armor-bronze').ok).toBe(false);
    const bought = buy(w, 'armor-bronze'); if (bought.ok) w = bought.wallet;
    const worn = equip(w, 'armor', 'armor-bronze'); expect(worn.ok).toBe(true); if (worn.ok) w = worn.wallet;
    expect(w.equipped.armor).toBe('armor-bronze');
    expect(lookOf(w.equipped).armor).toBe('#b87333'); expect(lookOf(emptyWallet().equipped).armor, 'the first kit is left as drawn').toBeNull();
    expect(equip(w, 'ada', 'armor-bronze').ok).toBe(false);
  });

  it('reads a damaged save without inventing money or items', () => {
    const w = sanitizeWallet({ cowries: -9, manillas: 'nope', owned: ['armor-bronze', 'mask-idia', 3], equipped: { armor: 'armor-ivory' } });
    expect(w.cowries).toBe(0); expect(w.manillas).toBe(0);
    expect(w.owned).toContain('armor-bronze'); expect(w.owned).not.toContain('mask-idia');
    expect(w.equipped.armor).toBe('armor-iron');
  });
});

describe('earning', () => {
  it('pays cowries for story kills and caps a chapter', () => {
    expect(killCowries('rival', false)).toBe(4);
    expect(killCowries('champion', false)).toBe(18);
    expect(killCowries('rival', true)).toBe(2);
    expect(killCowries('champion', false, STORY_KILL_CAP - 5)).toBe(5); expect(killCowries('champion', false, STORY_KILL_CAP)).toBe(0);
    const lines = storyPayout({ chapter: 'return', kills: 40, killCowries: 200, caches: [], challenges: [], falls: 1, finished: true, firstTime: true });
    expect(sumLines(lines).cowries).toBe(STORY_KILL_CAP + 50);
    expect(sumLines(lines).manillas).toBe(2);
  });

  it('pays manillas for a first finish and a challenge, not for a replay', () => {
    const first = storyPayout({ chapter: 'return', kills: 0, killCowries: 0, caches: ['cache-return-market'], challenges: ['return-unfallen'], falls: 0, finished: true, firstTime: true });
    expect(sumLines(first)).toEqual({ cowries: 50 + CACHE_COWRIES, manillas: 3 });
    const again = storyPayout({ chapter: 'return', kills: 0, killCowries: 0, caches: [], challenges: [], falls: 0, finished: true, firstTime: false });
    expect(sumLines(again).manillas).toBe(0);
  });

  it('caps arena pay, and pays almost nothing for a short or idle match', () => {
    expect(sumLines(arenaPayout({ kills: 20, won: true, score: 400, seconds: 20, silent: 0 })).cowries).toBe(0);
    expect(sumLines(arenaPayout({ kills: 0, won: false, score: 10, seconds: 120, silent: 0 })).cowries).toBe(ARENA.afkCowries);
    const full = sumLines(arenaPayout({ kills: 20, won: true, score: 800, seconds: 180, silent: 0 }));
    expect(full.cowries).toBe(ARENA.matchCap);
    expect(ARENA.finish + ARENA.win + ARENA.killCap * ARENA.kill).toBeGreaterThan(ARENA.matchCap);
    expect(sumLines(arenaPayout({ kills: 8, won: true, score: 400, seconds: 180, silent: 0, todayCowries: ARENA.dailyCap })).cowries).toBe(0);
  });

  it('gives a manilla for each new arena level', () => {
    expect(levelManillas(0, 0)).toBe(0);
    expect(levelManillas(0, 10_000)).toBeGreaterThan(0);
  });
});

describe('server-side validation', () => {
  it('rejects unknown buys and forged equips', () => {
    expect(validateBuy(emptyWallet(), 'mask-idia').ok).toBe(false);
    expect(validateBuy(emptyWallet(), 'armor-bronze').ok).toBe(false);
    expect(validateEquip(emptyWallet(), 'armor', 'ada-brass').ok).toBe(false);
  });

  it('will not pay a chapter that was not finished, or a made-up cache', () => {
    expect(validateStoryClaim(emptyWallet(), { chapter: 'return', finished: false, kills: 3 }).ok).toBe(false);
    expect(validateStoryClaim(emptyWallet(), { chapter: 'atlantis', finished: true }).ok).toBe(false);
    const ok = validateStoryClaim(emptyWallet(), { chapter: 'return', finished: true, kills: 99, killCowries: 999, caches: ['cache-return-market', 'not-a-cache', 'cache-taken-yard'], challenges: ['return-unfallen', 'nope'] });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.run.killCowries).toBe(STORY_KILL_CAP);
      expect(ok.caches).toEqual(['cache-return-market']);
      expect(ok.challenges).toEqual(['return-unfallen']);
    }
  });

  it('does not pay first-time manillas twice', () => {
    const once = validateStoryClaim(emptyWallet(), { chapter: 'mother', finished: true, killCowries: 0 });
    expect(once.ok && once.firstTime).toBe(true);
    const wallet = { ...emptyWallet(), chapters: ['mother'] };
    const twice = validateStoryClaim(wallet, { chapter: 'mother', finished: true, killCowries: 0 });
    expect(twice.ok && twice.firstTime).toBe(false);
    if (twice.ok) expect(sumLines(twice.lines).manillas).toBe(0);
  });

  it('caps an arena claim the same way the match server does', () => {
    const r = validateArenaClaim(emptyWallet(), { kills: 99, won: true, score: 9999, seconds: 200, silent: 0 }, '2026-12-30');
    expect(sumLines(r.lines).cowries).toBeLessThanOrEqual(ARENA.matchCap);
  });

  it('merges a guest purse once, with caps', () => {
    const guest = credit(emptyWallet(), 5000, 40);
    const merged = mergeGuest(emptyWallet(), guest);
    expect(merged.cowries).toBe(800); expect(merged.manillas).toBe(12); expect(merged.merged).toBe(true);
    expect(mergeGuest(merged, guest).cowries).toBe(800);
  });
});

describe('payments stay off', () => {
  it('does not credit manillas from a payment', () => {
    expect(MANILLA_PAYMENTS.enabled).toBe(false);
    expect(() => creditManillasFromPayment('pay_1', 'user', 5)).toThrow(/not enabled/);
  });
});

describe('caches sit in the city', () => {
  it('can be walked to from the start of its chapter, clear of every wall', () => {
    for (const c of CACHES) {
      const ch = CHAPTERS.find((q) => q.id === c.chapter)!, w = new World(ch), way = w.paths.route(ch.start[0], ch.start[1], ...c.at, 400), end = way.at(-1)!;
      expect(Math.hypot(end[0] - c.at[0], end[1] - c.at[1]), c.id).toBeLessThan(1.6);
      const p = { x: c.at[0], z: c.at[1] }; slide(w.map, p, 0.4); expect(Math.hypot(p.x - c.at[0], p.z - c.at[1]), `${c.id} is inside something`).toBeLessThan(0.1);
    }
  });

  it('places a cache the hero can reach in the first chapter', () => {
    const w = new World(CHAPTERS[0]);
    expect(w.caches.length).toBeGreaterThan(0);
    expect(CACHES.every((c) => CHAPTERS.some((ch) => ch.id === c.chapter))).toBe(true);
    const cache = w.caches[0];
    for (let i = 0; i < 20 && w.talking; i++) w.step(1 / 60, { strafe: 0, forward: 0, yaw: 0, pitch: 0, sprint: false, attack: false, aim: false, press: ['next'] });
    w.hero.x = cache.at[0]; w.hero.z = cache.at[1];
    w.step(1 / 60, { strafe: 0, forward: 0, yaw: 0, pitch: 0, sprint: false, attack: false, aim: false, press: ['use'] });
    expect(w.found).toContain(cache.id);
  });
});

describe('arena rewards use the same caps', () => {
  it('reads a finished bot match without inventing kills', () => {
    const m = new Match('tdm', 3); const p = m.join('You', defaultLoadout()); m.fillBots();
    m.phase = PHASE.over; p.kills = 3; p.score = 200;
    const lines = arenaPayout({ kills: p.kills, won: true, score: p.score, seconds: 90, silent: p.silent });
    expect(sumLines(lines).cowries).toBe(ARENA.finish + ARENA.win + 6);
  });
});

it('marks optional challenges from a finished run', () => {
  expect(challengesMet({ chapter: 'return', falls: 0, caches: ['cache-return-market', 'cache-return-palace'] })).toEqual(['return-unfallen', 'return-caches']);
  expect(challengesMet({ chapter: 'conference', falls: 0, caches: [], lastFind: 'chair' })).toEqual(['conference-walk']);
});
