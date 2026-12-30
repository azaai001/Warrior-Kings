import { create } from 'zustand';
import type { Choice, Line, Weapon } from './sim/world';
import { settleStory } from '@/economy/actions';
import { useEconomy } from '@/economy/store';
import type { World } from './sim/world';

export interface Hud {
  hp: number; weapon: Weapon; arms: Weapon[]; mag: number; reserve: number; reload: number; task: string; left: number; prompt: string | null; boss: { name: string; hp: number } | null; hold: number;
  mask: 'none' | 'warrior' | 'idia'; horn: boolean; hornRest: number; vanishRest: number; pauseRest: number; vanish: number; pause: number; aiming: boolean; /** A foe is close enough to lock on to. */ near: boolean; lock: boolean; ghost: boolean; fallen: boolean;
  line: Line | null; /** Whose recording to play for `line`. */ voice: string; lineKey: string; choice: Choice[] | null; tell: string | null; marks: number;
}
interface Story {
  screen: 'title' | 'playing' | 'end'; chapter: number; ready: boolean; loaded: number; error: string | null; paused: boolean; locked: boolean;
  hud: Hud | null; toast: { text: string; key: number } | null; card: boolean; done: string[]; run: number;
  set: (p: Partial<Story>) => void; start: (chapter: number) => void; finish: (id: string, world?: World) => void;
}
const KEY = 'warrior-kings:story:v1';
const saved = (): string[] => { try { const d = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(d) ? d.filter((x) => typeof x === 'string') : []; } catch { return []; } };

export const useStory = create<Story>((set, get) => ({
  screen: 'title', chapter: 0, ready: false, loaded: 0, error: null, paused: false, locked: false, hud: null, toast: null, card: false, done: typeof window === 'undefined' ? [] : saved(), run: 0,
  set: (p) => set(p),
  start: (chapter) => set({ screen: 'playing', chapter, hud: null, toast: null, paused: false, run: get().run + 1 }),
  finish: (id, world) => {
    const done = [...new Set([...get().done, id])]; set({ done, screen: 'end', hud: null });
    try { localStorage.setItem(KEY, JSON.stringify(done)); } catch { /* storage blocked: progress lasts for this visit */ }
    if (world) void settleStory({ chapter: id, kills: world.kills, killCowries: world.killCowries, caches: world.found, challenges: [], falls: world.falls, finished: true, lastFind: world.lastFind });
    else useEconomy.getState().set({ summary: null });
  },
}));
