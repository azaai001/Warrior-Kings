import { isTouch } from '@/lib/mobile';
import { create } from 'zustand';
import type { MapId } from '../sim/level';
import type { ModeId, Phase, Team } from '../sim/modes';
import type { RosterRow } from '../sim/snapshot';
import { defaultLoadout, sanitizeLoadout, type Loadout } from '../sim/weapons';
import { levelFor } from '../sim/progression';

export type Quality = 'low' | 'medium' | 'high';
export interface Settings { quality: Quality; volume: number; /** Spoken lines, on top of the main volume. */ voice: number; /** The theme, on top of the main volume. */ music: number; /** Show the way to the next goal. */ guide: boolean; /** Over the shoulder, or through the fighter's own eyes. */ view: 'third' | 'first'; sensitivity: number; /** How fast a finger turns the view. */ touchLook: number; fov: number; brightness: number; invertY: boolean; name: string }
export interface Career { xp: number; kills: number; deaths: number; wins: number; matches: number; headshots: number }

export interface Hud {
  hp: number; /** What is left of it, in percent. */ armour: number; alive: boolean; respawn: number; shield: boolean;
  mag: number; /** Grenades left. */ bombs: number; /** Rounds in a full magazine. */ size: number; reserve: number; /** Seconds until the reload is done. */ wait: number; blocked: boolean; weapon: string; other: string; melee: boolean; canReload: boolean; reloading: number; charge: number; spread: number; ads: number; scoped: boolean;
  phase: Phase; timer: number; scores: [number, number]; round: number; myTeam: Team; attackers: Team; keg: string | null;
  points: { id: string; owner: Team; progress: number; by: Team }[];
  /** Low cover: right in front, or hiding behind it. */
  cover: 'near' | 'hidden' | null; ducked: boolean;
  /** The enemy under the sights, and who struck the last fatal blow. */
  foe: string | null; killer: string | null;
  use: number; can: 'plant' | 'defuse' | null; me: number; ping: number;
}
export interface FeedRow { key: number; by: string; to: string; weapon: string; head: boolean; byTeam: Team; toTeam: Team; mine: boolean }
export interface Banner { key: number; title: string; sub?: string }

interface State {
  screen: 'menu' | 'joining' | 'playing';
  menuOpen: boolean; scoreboard: boolean;
  loaded: number; ready: boolean; error: string | null;
  mode: ModeId; online: boolean;
  /** Where to fight. Online matches are always at the outpost. */
  map: MapId;
  /** The code of the match among friends being played. */
  code: string | null;
  hud: Hud | null; roster: RosterRow[]; feed: FeedRow[]; banner: Banner | null;
  settings: Settings; career: Career; loadout: Loadout;
  account: string | null;
  /** The quality the player asked for, while a slow computer is given a lower one. */
  asked: Quality | null;
  set: (p: Partial<State>) => void;
  patchHud: (h: Hud) => void;
}

const KEY = 'warrior-kings:v1';
// Phones start on low graphics; the setting can be raised.
const defaults = {
  settings: { quality: isTouch() ? 'low' : 'medium', volume: 0.7, voice: 1, music: 0.6, guide: true, view: 'third', sensitivity: 1, touchLook: 1, fov: 78, brightness: 1, invertY: false, name: '' } as Settings,
  career: { xp: 0, kills: 0, deaths: 0, wins: 0, matches: 0, headshots: 0 } as Career,
  loadout: defaultLoadout(),
};
function restore(): typeof defaults {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const career = { ...defaults.career, ...raw.career };
    // Older versions saved a quality that the game had lowered by itself. Ask such players' computers again, once.
    if (!raw.v && raw.settings && !isTouch()) raw.settings.quality = raw.settings.quality === 'high' ? 'high' : 'medium';
    // Fingers used to share the mouse's setting: keep what a player had chosen.
    if (raw.settings) raw.settings.touchLook ??= raw.settings.sensitivity ?? 1;
    return { settings: { ...defaults.settings, ...raw.settings }, career, loadout: sanitizeLoadout(raw.loadout, levelFor(career.xp)) };
  } catch { return defaults; }
}

export const useGame = create<State>((set, get) => ({
  screen: 'menu', menuOpen: false, scoreboard: false, loaded: 0, ready: false, error: null, mode: 'tdm', map: 'outpost', online: false, code: null,
  hud: null, roster: [], feed: [], banner: null, account: null, asked: null,
  ...(typeof window === 'undefined' ? defaults : restore()),
  set: (p) => set(p.settings && !p.asked && p.settings.quality !== get().settings.quality ? { ...p, asked: null } : p),
  // The frame loop calls this constantly; only publish when something visible changed.
  patchHud: (h) => { if (JSON.stringify(h) !== JSON.stringify(get().hud)) set({ hud: h }); },
}));

/** Guest progress lives in this browser. Signed-in progress is owned by the server and never uploaded from here. */
export function persist() {
  const { settings: now, asked, career, loadout, account } = useGame.getState(), settings = { ...now, quality: asked ?? now.quality };
  let kept = career;
  if (account) try { kept = JSON.parse(localStorage.getItem(KEY) ?? '{}').career ?? defaults.career; } catch { kept = defaults.career; }
  try { localStorage.setItem(KEY, JSON.stringify({ v: 2, settings, career: kept, loadout })); } catch { /* storage blocked: play on without saving */ }
}
