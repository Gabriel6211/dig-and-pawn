import type { Rarity } from '../types/items';

// Every balance number lives here, so tuning the game means editing this file.
// All values are starting points, not final.

/**
 * Multiplies an item's base value by its rarity:
 * value = baseValue × RARITY_MULTIPLIER[rarity] × condition curve × player modifiers.
 */
export const RARITY_MULTIPLIER: Record<Rarity, number> = {
  common: 1,
  uncommon: 2,
  rare: 5,
  epic: 12,
  legendary: 30,
};

/**
 * How much deeper targets shift loot towards better rarities (C3). Each rarity's weight is
 * multiplied by 1 + DEPTH_RARITY_SHIFT × depthCm × rank, where rank is 0 for common up to
 * 4 for legendary. At 0.06, a 30 cm target makes rare 4.6× and legendary 8.2× as likely as
 * at the surface; common is never boosted.
 */
export const DEPTH_RARITY_SHIFT = 0.06;

/**
 * Junk sits near the surface (C3). The location's junk chance fades linearly with depth and
 * reaches 0 at this depth: at 40, a 10 cm target is 75% as likely to be junk as one at the
 * surface, a 30 cm target 25%.
 */
export const JUNK_FADE_DEPTH_CM = 40;
