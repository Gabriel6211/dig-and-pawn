/** The five rarities, from most to least common. Every item has exactly one. */
export const RARITIES = [
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
] as const;
export type Rarity = (typeof RARITIES)[number];

/** What an item is mostly made of. Later used by the detector's target ID. */
export type Material = 'iron' | 'copper' | 'silver' | 'gold' | 'other';

/** What an item *is*: one entry in the content data. Never changes at runtime. */
export interface ItemDef {
  id: string;
  name: string;
  description: string;
  rarity: Rarity;
  /** Value in dollars before rarity, condition and player modifiers. */
  baseValue: number;
  material: Material;
  /** Shallowest and deepest this item can be buried, in cm. */
  depthRange: readonly [min: number, max: number];
  /** How easily a tool damages it during a dig: 0 (sturdy) to 1 (very fragile). */
  fragility: number;
  /**
   * How many presses the dig takes (P13). Each item has its own, inside its
   * rarity's band (DIG_STEPS_RANGE in balance.ts). The bands overlap on purpose,
   * so counting steps doesn't give the tier away.
   */
  digSteps: number;
  /** Locations that can drop this item. */
  locationIds: readonly string[];
  /** Texture key for the item's icon. */
  sprite: string;
  /** Low-value trash (bottle caps, pull tabs). Rolled by the location's junk ratio. Always common. */
  junk?: boolean;
  /** Collection set this item belongs to (P6, src/data/collections.ts). */
  setId?: string;
}

/** One item the player actually *found*. Saved in the game state. */
export interface ItemInstance {
  /** Unique per found item, so two identical rings can be told apart. */
  uid: string;
  /** Which ItemDef this is. */
  defId: string;
  /** 0 (broken) to 100 (mint), set by the dig. */
  condition: number;
  /** Id of the location it was dug up at. */
  foundAt: string;
  /** In-game day it was found on. */
  foundDay: number;
  /** True once an expert has appraised it (E5): its exact value is shown. */
  appraised?: boolean;
}
