/** Weapon tables. Shared by client prediction and the server, so a client cannot change its own damage. */
export type WeaponId = 'repeater' | 'carbine' | 'marksman' | 'longrifle' | 'musket' | 'bow' | 'ada' | 'revolver' | 'sawnoff';
export type AttachmentId = 'none' | 'brassSight' | 'longGlass' | 'rifledBarrel' | 'muffler' | 'drumMagazine' | 'quickPouch';
export type AttachmentSlot = 'optic' | 'barrel' | 'magazine';

export interface WeaponDef {
  name: string;
  blurb: string;
  type: 'auto' | 'single' | 'bow' | 'melee';
  level: number;
  /** Of one pellet, for a gun that throws several. */
  damage: number;
  pellets?: number;
  headshot: number;
  /** Full damage up to [0], falling to `minDamage` at [1]. Metres. */
  falloff: readonly [number, number];
  minDamage: number;
  /** Seconds between shots. The game runs 60 ticks a second, so 0.08 becomes 5 ticks: 720 rounds a minute. */
  interval: number;
  magazine: number;
  reserve: number;
  reload: number;
  draw: number;
  /** Cone half-angles in radians: from the hip, aimed; `bloom` is added per recent shot. */
  hip: number;
  aimed: number;
  bloom: number;
  /** View kick per shot in radians: vertical, horizontal. */
  kick: readonly [number, number];
  zoom: number;
  adsTime: number;
  mobility: number;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  repeater: { name: 'AK-47', blurb: 'Automatic assault rifle. Shakes if you hold it down, but holds its aim.', type: 'auto', level: 1, damage: 26, headshot: 1.6, falloff: [16, 38], minDamage: 17, interval: 0.08, magazine: 30, reserve: 120, reload: 1.6, draw: 0.45, hip: 0.04, aimed: 0.0035, bloom: 0.003, kick: [0.0065, 0.003], zoom: 1.6, adsTime: 0.2, mobility: 0.95 },
  carbine: { name: 'M4', blurb: 'Light automatic rifle. Hits softer than the AK-47, but straighter and further.', type: 'auto', level: 3, damage: 22, headshot: 1.6, falloff: [22, 48], minDamage: 16, interval: 0.075, magazine: 30, reserve: 120, reload: 1.8, draw: 0.4, hip: 0.036, aimed: 0.0026, bloom: 0.0026, kick: [0.0055, 0.0024], zoom: 1.6, adsTime: 0.19, mobility: 0.98 },
  marksman: { name: 'Marksman Rifle', blurb: 'One round for each pull of the trigger, straight and far, through a glass sight of its own.', type: 'single', level: 6, damage: 40, headshot: 1.8, falloff: [34, 64], minDamage: 30, interval: 0.2, magazine: 15, reserve: 75, reload: 1.9, draw: 0.45, hip: 0.05, aimed: 0.0014, bloom: 0.0035, kick: [0.015, 0.004], zoom: 1.9, adsTime: 0.23, mobility: 0.95 },
  longrifle: { name: 'Marcher Longrifle', blurb: 'Old bolt rifle. Slow, exact, and cruel to the head.', type: 'single', level: 1, damage: 72, headshot: 2, falloff: [45, 80], minDamage: 60, interval: 1.05, magazine: 5, reserve: 30, reload: 2.1, draw: 0.6, hip: 0.07, aimed: 0.0006, bloom: 0, kick: [0.03, 0.006], zoom: 1.9, adsTime: 0.3, mobility: 0.92 },
  bow: { name: 'Yew Warbow', blurb: 'Hold to draw, release to loose. Silent, and arrows drop.', type: 'bow', level: 3, damage: 100, headshot: 1.7, falloff: [100, 101], minDamage: 100, interval: 0.45, magazine: 1, reserve: 24, reload: 0.55, draw: 0.4, hip: 0.012, aimed: 0.001, bloom: 0, kick: [0.008, 0.002], zoom: 1.4, adsTime: 0.18, mobility: 1 },
  musket: { name: 'Pump Shotgun', blurb: 'One heavy blast, then load again. The heaviest shot in the outpost.', type: 'single', level: 5, damage: 120, headshot: 1.5, falloff: [18, 45], minDamage: 65, interval: 0.4, magazine: 1, reserve: 20, reload: 2.5, draw: 0.6, hip: 0.05, aimed: 0.005, bloom: 0, kick: [0.05, 0.012], zoom: 1.3, adsTime: 0.28, mobility: 0.95 },
  revolver: { name: 'Revolver', blurb: 'Six heavy rounds, quick to draw and light to carry. Weak at long range.', type: 'single', level: 2, damage: 62, headshot: 1.8, falloff: [14, 34], minDamage: 36, interval: 0.28, magazine: 6, reserve: 36, reload: 2, draw: 0.24, hip: 0.032, aimed: 0.004, bloom: 0.004, kick: [0.026, 0.006], zoom: 1.3, adsTime: 0.13, mobility: 1.04 },
  sawnoff: { name: 'Sawn-off Shotgun', blurb: 'Two barrels of shot. Deadly within arm’s reach, useless across the yard.', type: 'single', level: 4, damage: 17, pellets: 9, headshot: 1.25, falloff: [4, 11], minDamage: 5, interval: 0.35, magazine: 2, reserve: 24, reload: 2, draw: 0.35, hip: 0.085, aimed: 0.06, bloom: 0, kick: [0.045, 0.012], zoom: 1.15, adsTime: 0.18, mobility: 1 },
  ada: { name: 'Ada', blurb: 'Broad Yoruba war blade. Fire to slash, aim to cleave.', type: 'melee', level: 1, damage: 55, headshot: 1.25, falloff: [2.4, 2.41], minDamage: 55, interval: 0.52, magazine: 0, reserve: 0, reload: 0, draw: 0.28, hip: 0, aimed: 0, bloom: 0, kick: [0, 0], zoom: 1, adsTime: 0.2, mobility: 1.08 },
};
/** What a shot below the hips does, against one to the body. */
export const LEGS = 0.8;
/** What somebody was struck down with. */
export type Cause = WeaponId | 'grenade';
export const causeName = (c: Cause) => (c === 'grenade' ? 'Grenade' : WEAPONS[c].name);
export const CLEAVE = { damage: 115, interval: 1.05, hitAt: 0.42, reach: 2.6 };
export const SLASH_HIT_AT = 0.16;
export const MELEE_ARC = 0.75;
export const BOW = { drawTime: 0.75, minSpeed: 18, maxSpeed: 58, gravity: 9.8, minScale: 0.3 };

type Mods = Partial<Record<'hip' | 'aimed' | 'kick' | 'zoom' | 'adsTime' | 'reload' | 'magazine' | 'range' | 'mobility', number>>;
export interface AttachmentDef { name: string; slot: AttachmentSlot; level: number; fits: readonly WeaponId[]; mods: Mods; note: string; quiet?: boolean }

export const ATTACHMENTS: Record<Exclude<AttachmentId, 'none'>, AttachmentDef> = {
  brassSight: { name: 'Brass Ring Sight', slot: 'optic', level: 2, fits: ['repeater', 'carbine', 'longrifle', 'musket'], mods: { zoom: 1.2 }, note: 'Clearer aim, more zoom' },
  longGlass: { name: 'Myrish-cut Long Glass', slot: 'optic', level: 6, fits: ['longrifle', 'carbine'], mods: { zoom: 2, adsTime: 1.25 }, note: 'High zoom, slower to raise' },
  rifledBarrel: { name: 'Rifled Barrel', slot: 'barrel', level: 4, fits: ['repeater', 'carbine', 'marksman', 'musket', 'revolver'], mods: { range: 1.4, aimed: 0.7, mobility: 0.97 }, note: '+40% range, slightly heavier' },
  muffler: { name: 'Leather Muffler', slot: 'barrel', level: 7, fits: ['repeater', 'carbine', 'marksman', 'longrifle'], mods: { range: 0.8, kick: 0.9 }, note: 'No muzzle flash, quieter, less range', quiet: true },
  drumMagazine: { name: 'Drum Magazine', slot: 'magazine', level: 8, fits: ['repeater'], mods: { magazine: 1.5, reload: 1.3, mobility: 0.96 }, note: '45 rounds, slower reload' },
  quickPouch: { name: 'Quick-draw Pouch', slot: 'magazine', level: 3, fits: ['repeater', 'carbine', 'marksman', 'longrifle', 'musket', 'revolver', 'sawnoff'], mods: { reload: 0.78 }, note: '22% faster reload' },
};
ATTACHMENTS.longGlass.name = 'Rifle Scope';

export interface GunLoadout { id: WeaponId; optic: AttachmentId; barrel: AttachmentId; magazine: AttachmentId }
export interface Loadout { primary: GunLoadout; secondary: GunLoadout }
export const gun = (id: WeaponId): GunLoadout => ({ id, optic: 'none', barrel: 'none', magazine: 'none' });
export const defaultLoadout = (): Loadout => ({ primary: gun('repeater'), secondary: gun('ada') });

/** Drops anything unknown, locked or incompatible. The server runs this on whatever a client sends. */
export function sanitizeLoadout(raw: unknown, level: number): Loadout {
  const fallback = defaultLoadout();
  const one = (v: unknown, or: GunLoadout): GunLoadout => {
    const g = v as Partial<GunLoadout> | null | undefined;
    if (!g || typeof g.id !== 'string' || !Object.hasOwn(WEAPONS, g.id) || WEAPONS[g.id].level > level) return or;
    const pick = (slot: AttachmentSlot): AttachmentId => {
      const a = g[slot];
      if (!a || a === 'none' || !Object.hasOwn(ATTACHMENTS, a)) return 'none';
      const d = ATTACHMENTS[a];
      return d.slot === slot && d.level <= level && d.fits.includes(g.id!) ? a : 'none';
    };
    return { id: g.id, optic: pick('optic'), barrel: pick('barrel'), magazine: pick('magazine') };
  };
  const l = raw as Partial<Loadout> | null | undefined;
  const primary = one(l?.primary, fallback.primary);
  const secondary = one(l?.secondary, fallback.secondary);
  return primary.id === secondary.id ? { primary, secondary: gun(primary.id === 'ada' ? 'repeater' : 'ada') } : { primary, secondary };
}

const cache = new Map<string, WeaponDef & { quiet: boolean }>();
/** Weapon stats with attachments applied. */
export function stats(g: GunLoadout): WeaponDef & { quiet: boolean } {
  const key = `${g.id}|${g.optic}|${g.barrel}|${g.magazine}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const w = { ...WEAPONS[g.id], quiet: g.id === 'bow' || g.id === 'ada' };
  for (const id of [g.optic, g.barrel, g.magazine]) {
    if (id === 'none') continue;
    const { mods: m, quiet } = ATTACHMENTS[id];
    w.hip *= m.hip ?? 1; w.aimed *= m.aimed ?? 1; w.zoom *= m.zoom ?? 1; w.adsTime *= m.adsTime ?? 1; w.reload *= m.reload ?? 1; w.mobility *= m.mobility ?? 1;
    w.magazine = Math.round(w.magazine * (m.magazine ?? 1));
    w.kick = [w.kick[0] * (m.kick ?? 1), w.kick[1] * (m.kick ?? 1)];
    w.falloff = [w.falloff[0] * (m.range ?? 1), w.falloff[1] * (m.range ?? 1)];
    w.quiet ||= !!quiet;
  }
  cache.set(key, w);
  return w;
}

export function damageAt(w: WeaponDef, distance: number, head: boolean) {
  const [a, b] = w.falloff, k = Math.max(0, Math.min(1, (distance - a) / (b - a)));
  return (w.damage + (w.minDamage - w.damage) * k) * (head ? w.headshot : 1);
}
