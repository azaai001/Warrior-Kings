/** Cosmetics only. Masks, damage, health, ammo and weapon stats are never sold. */

export const SLOTS = ['armor', 'ada', 'eben', 'paint', 'banner', 'allies'] as const;
export type Slot = (typeof SLOTS)[number];
export type Currency = 'cowries' | 'manillas';

export interface Look {
  armor: string;
  metal: number;
  ada: string;
  eben: string;
  paint: string | null;
  banner: [string, string] | null;
  allies: string;
}

export interface Item {
  id: string;
  slot: Slot;
  name: string;
  blurb: string;
  currency: Currency;
  price: number;
  look: Partial<Look>;
}

export const DEFAULT_LOOK: Look = {
  armor: '#8a8e92', metal: 0.55, ada: '#4a4c50', eben: '#c4a46a', paint: null, banner: null, allies: '#d2cac4',
};

export const DEFAULTS: Record<Slot, string> = {
  armor: 'armor-iron', ada: 'ada-iron', eben: 'eben-ivory', paint: 'paint-none', banner: 'banner-none', allies: 'allies-plain',
};

export const ITEMS: Item[] = [
  { id: 'armor-iron', slot: 'armor', name: 'Iron plate', blurb: 'The dark plate the warrior already wears.', currency: 'cowries', price: 0, look: { armor: '#8a8e92', metal: 0.55 } },
  { id: 'armor-bronze', slot: 'armor', name: 'Palace bronze', blurb: 'Warmed bronze, like a plaque from the palace wall.', currency: 'cowries', price: 80, look: { armor: '#b87333', metal: 0.82 } },
  { id: 'armor-coral', slot: 'armor', name: 'Coral inlay', blurb: 'Red coral set into the breastplate.', currency: 'cowries', price: 140, look: { armor: '#a33a28', metal: 0.45 } },
  { id: 'armor-night', slot: 'armor', name: 'Night brass', blurb: 'Dark brass with a dull gold edge.', currency: 'manillas', price: 2, look: { armor: '#3d3428', metal: 0.9 } },
  { id: 'armor-ivory', slot: 'armor', name: 'Ivory wash', blurb: 'A pale ceremonial finish.', currency: 'manillas', price: 3, look: { armor: '#e8dcc0', metal: 0.35 } },

  { id: 'ada-iron', slot: 'ada', name: 'Iron ada', blurb: 'The broad dark blade.', currency: 'cowries', price: 0, look: { ada: '#4a4c50' } },
  { id: 'ada-brass', slot: 'ada', name: 'Brass-edged ada', blurb: 'A brass lip along the cutting edge.', currency: 'cowries', price: 70, look: { ada: '#c4a05a' } },
  { id: 'ada-coral', slot: 'ada', name: 'Coral-guard ada', blurb: 'A coral wrap at the guard.', currency: 'cowries', price: 110, look: { ada: '#c45a3a' } },
  { id: 'ada-bronze', slot: 'ada', name: 'Cast bronze ada', blurb: 'A ceremonial bronze blade. It strikes no harder.', currency: 'manillas', price: 2, look: { ada: '#8e5628' } },

  { id: 'eben-ivory', slot: 'eben', name: 'Ivory eben', blurb: 'The pale ceremonial blade.', currency: 'cowries', price: 0, look: { eben: '#c4a46a' } },
  { id: 'eben-bronze', slot: 'eben', name: 'Bronze eben', blurb: 'A bronze face on the leaf blade.', currency: 'cowries', price: 75, look: { eben: '#8e5628' } },
  { id: 'eben-coral', slot: 'eben', name: 'Coral-grip eben', blurb: 'Coral bound at the grip.', currency: 'cowries', price: 120, look: { eben: '#d06040' } },
  { id: 'eben-gold', slot: 'eben', name: 'Guild gold eben', blurb: 'A gold wash from the casters’ guild.', currency: 'manillas', price: 2, look: { eben: '#e0a63a' } },

  { id: 'paint-none', slot: 'paint', name: 'Bare face', blurb: 'No war paint.', currency: 'cowries', price: 0, look: { paint: null } },
  { id: 'paint-white', slot: 'paint', name: 'White clay', blurb: 'A pale band across the brow.', currency: 'cowries', price: 40, look: { paint: '#f0e6d0' } },
  { id: 'paint-coral', slot: 'paint', name: 'Coral stripe', blurb: 'A coral line from brow to cheek.', currency: 'cowries', price: 90, look: { paint: '#d23a22' } },
  { id: 'paint-night', slot: 'paint', name: 'Night marks', blurb: 'Dark marks under the eyes.', currency: 'manillas', price: 1, look: { paint: '#2a1810' } },

  { id: 'banner-none', slot: 'banner', name: 'No banner', blurb: 'Fight without a field flag.', currency: 'cowries', price: 0, look: { banner: null } },
  { id: 'banner-benin', slot: 'banner', name: 'Kingdom flag', blurb: 'The red field of Benin.', currency: 'cowries', price: 60, look: { banner: ['#c8321e', '#f6ead2'] } },
  { id: 'banner-palace', slot: 'banner', name: 'Palace gold', blurb: 'A gold field for the palace guard.', currency: 'cowries', price: 130, look: { banner: ['#c4a05a', '#3a2418'] } },
  { id: 'banner-river', slot: 'banner', name: 'River cloth', blurb: 'Blue and ivory from the waterside.', currency: 'manillas', price: 2, look: { banner: ['#1f4a6e', '#e8dcc0'] } },

  { id: 'allies-plain', slot: 'allies', name: 'City levy', blurb: 'The warriors as they already look.', currency: 'cowries', price: 0, look: { allies: '#d2cac4' } },
  { id: 'allies-bronze', slot: 'allies', name: 'Bronze company', blurb: 'Allied warriors in bronze-washed plate.', currency: 'cowries', price: 100, look: { allies: '#c4a070' } },
  { id: 'allies-coral', slot: 'allies', name: 'Coral company', blurb: 'Coral trim on the allied ranks.', currency: 'cowries', price: 150, look: { allies: '#d08070' } },
  { id: 'allies-night', slot: 'allies', name: 'Night company', blurb: 'Dark plate for the forest fighters.', currency: 'manillas', price: 2, look: { allies: '#6a6058' } },
];

export const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i])) as Record<string, Item>;
export const SLOT_LABEL: Record<Slot, string> = { armor: 'Armour finish', ada: 'Ada blade', eben: 'Eben blade', paint: 'War paint', banner: 'Banner', allies: 'Allied warriors' };

export const isSlot = (s: unknown): s is Slot => typeof s === 'string' && (SLOTS as readonly string[]).includes(s);
export const itemOf = (id: unknown) => (typeof id === 'string' ? ITEM[id] : undefined);

export function lookOf(equipped: Partial<Record<Slot, string>>): Look {
  const look = { ...DEFAULT_LOOK };
  for (const slot of SLOTS) {
    const item = itemOf(equipped[slot] ?? DEFAULTS[slot]);
    if (item) Object.assign(look, item.look);
  }
  return look;
}

export function starterOwned() { return SLOTS.map((s) => DEFAULTS[s]); }
export function starterEquipped(): Record<Slot, string> { return { ...DEFAULTS }; }
