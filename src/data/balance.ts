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

// --- Detector (C2) ---------------------------------------------------------

/** How far from a target the starting detector picks it up, in game pixels (6 tiles). */
export const DETECTOR_BASE_RADIUS_PX = 96;

/** The deepest the starting detector can sense, in cm. Deeper targets give no signal. */
export const DETECTOR_BASE_DEPTH_CM = 30;

/**
 * How much depth weakens the signal. A target at the surface peaks at full strength; one at
 * the detector's max depth peaks at 1 − 0.75 = 25%. A weak peak is harder to pinpoint: the
 * beeps change less with each step.
 */
export const DETECTOR_DEPTH_FALLOFF = 0.75;

/** You can dig when standing this close to the strongest target, in game pixels. */
export const DIG_RANGE_PX = 12;

/**
 * Targets are buried between these depths (cm), more often near the shallow end: about 70%
 * are within the starting detector's 30 cm, so depth upgrades reveal the rest.
 */
export const TARGET_DEPTH_CM: readonly [min: number, max: number] = [2, 60];

/**
 * Targets are at least this far apart (8 tiles). It's more than the detector's radius, so
 * standing on one target you never hear another, and finds spread over the whole beach.
 */
export const TARGET_MIN_SPACING_PX = 128;

/** Targets stay this far from the map's edges (2 tiles), so none hug the border. */
export const TARGET_EDGE_MARGIN_PX = 32;
