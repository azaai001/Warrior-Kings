/** Cosmetics only. Masks, damage, health, ammo and weapon stats are never sold. */

export const SLOTS = ['armor', 'ada', 'eben', 'paint', 'banner', 'allies'] as const;
export type Slot = (typeof SLOTS)[number];
export type Currency = 'cowries' | 'manillas';

export interface Look {
  /** Colour washed over the metal. Null everywhere means as the game already draws it. */
  armor: string | null;
  /** How metallic the armour's finish is, 0 to 1. */
  metal: number;
  ada: string | null;
  eben: string | null;
  paint: { color: string; mark: 'brow' | 'stripe' | 'eyes' } | null;
  /** Field and sign. */
  banner: [string, string] | null;
  allies: string | null;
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
  armor: null, metal: 0.55, ada: null, eben: null, paint: null, banner: null, allies: null,
};

export const DEFAULTS: Record<Slot, string> = {
  armor: 'armor-iron', ada: 'ada-iron', eben: 'eben-ivory', paint: 'paint-none', banner: 'banner-none', allies: 'allies-plain',
};

export const ITEMS: Item[] = [
  { id: 'armor-iron', slot: 'armor', name: 'Iron plate', blurb: 'The dark plate the warrior already wears.', currency: 'cowries', price: 0, look: {} },
  { id: 'armor-bronze', slot: 'armor', name: 'Palace bronze', blurb: 'Warmed bronze, like a plaque from the palace wall.', currency: 'cowries', price: 80, look: { armor: '#b87333', metal: 0.82 } },
  { id: 'armor-coral', slot: 'armor', name: 'Coral red', blurb: 'Plate washed in the red of palace coral.', currency: 'cowries', price: 140, look: { armor: '#a33a28', metal: 0.45 } },
  { id: 'armor-night', slot: 'armor', name: 'Night brass', blurb: 'Brass left to darken.', currency: 'manillas', price: 2, look: { armor: '#3d3428', metal: 0.9 } },
  { id: 'armor-ivory', slot: 'armor', name: 'Ivory wash', blurb: 'A pale ceremonial finish.', currency: 'manillas', price: 3, look: { armor: '#e8dcc0', metal: 0.35 } },

  { id: 'ada-iron', slot: 'ada', name: 'Iron ada', blurb: 'The broad dark blade.', currency: 'cowries', price: 0, look: {} },
  { id: 'ada-brass', slot: 'ada', name: 'Brass ada', blurb: 'The blade washed in brass.', currency: 'cowries', price: 70, look: { ada: '#c4a05a' } },
  { id: 'ada-coral', slot: 'ada', name: 'Coral ada', blurb: 'The blade washed in coral red.', currency: 'cowries', price: 110, look: { ada: '#c45a3a' } },
  { id: 'ada-bronze', slot: 'ada', name: 'Cast bronze ada', blurb: 'A ceremonial bronze blade. It strikes no harder.', currency: 'manillas', price: 2, look: { ada: '#8e5628' } },

  { id: 'eben-ivory', slot: 'eben', name: 'Ivory eben', blurb: 'The pale ceremonial blade.', currency: 'cowries', price: 0, look: {} },
  { id: 'eben-bronze', slot: 'eben', name: 'Bronze eben', blurb: 'The leaf blade in cast bronze.', currency: 'cowries', price: 75, look: { eben: '#8e5628' } },
  { id: 'eben-coral', slot: 'eben', name: 'Coral eben', blurb: 'The leaf blade in coral red.', currency: 'cowries', price: 120, look: { eben: '#d06040' } },
  { id: 'eben-gold', slot: 'eben', name: 'Guild gold eben', blurb: 'A gold wash from the casters’ guild.', currency: 'manillas', price: 2, look: { eben: '#e0a63a' } },

  { id: 'paint-none', slot: 'paint', name: 'Bare face', blurb: 'No war paint.', currency: 'cowries', price: 0, look: {} },
  { id: 'paint-white', slot: 'paint', name: 'White clay', blurb: 'A pale band across the brow.', currency: 'cowries', price: 40, look: { paint: { color: '#f0e6d0', mark: 'brow' } } },
  { id: 'paint-coral', slot: 'paint', name: 'Coral stripe', blurb: 'Two coral lines from brow to jaw.', currency: 'cowries', price: 90, look: { paint: { color: '#d23a22', mark: 'stripe' } } },
  { id: 'paint-night', slot: 'paint', name: 'Night marks', blurb: 'Dark marks under the eyes.', currency: 'manillas', price: 1, look: { paint: { color: '#120a08', mark: 'eyes' } } },

  { id: 'banner-none', slot: 'banner', name: 'No banner', blurb: 'Nothing on the back.', currency: 'cowries', price: 0, look: {} },
  { id: 'banner-benin', slot: 'banner', name: 'Kingdom flag', blurb: 'The red field of Benin.', currency: 'cowries', price: 60, look: { banner: ['#c8321e', '#f6ead2'] } },
  { id: 'banner-palace', slot: 'banner', name: 'Palace gold', blurb: 'A gold field for the palace guard.', currency: 'cowries', price: 130, look: { banner: ['#c4a05a', '#3a2418'] } },
  { id: 'banner-river', slot: 'banner', name: 'River cloth', blurb: 'Blue and ivory from the waterside.', currency: 'manillas', price: 2, look: { banner: ['#1f4a6e', '#e8dcc0'] } },

  { id: 'allies-plain', slot: 'allies', name: 'City levy', blurb: 'The warriors as they already look.', currency: 'cowries', price: 0, look: {} },
  { id: 'allies-bronze', slot: 'allies', name: 'Bronze company', blurb: 'Allied warriors in bronze-washed plate.', currency: 'cowries', price: 100, look: { allies: '#c4a070' } },
  { id: 'allies-coral', slot: 'allies', name: 'Coral company', blurb: 'Allied warriors in coral-red plate.', currency: 'cowries', price: 150, look: { allies: '#d08070' } },
  { id: 'allies-night', slot: 'allies', name: 'Night company', blurb: 'Dark plate for the forest fighters.', currency: 'manillas', price: 2, look: { allies: '#6a6058' } },
];

export const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i])) as Record<string, Item>;
export const SLOT_LABEL: Record<Slot, string> = { armor: 'Armour finish', ada: 'Ada blade', eben: 'Eben blade', paint: 'War paint', banner: 'Banner', allies: 'Allied warriors' };

/** Where a piece can be seen. The arena's fighter wears a closed helm, has no eben and leads no Benin warriors. */
export const SLOT_SEEN: Record<Slot, string> = { armor: 'Worn in the story and the arena', ada: 'Carried in the story and the arena', eben: 'Carried in the story', paint: 'Worn in the story, under any mask', banner: 'Worn on the back in the story and the arena', allies: 'Seen in the story' };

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
