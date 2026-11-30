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

// --- Dig minigame (C4) -----------------------------------------------------
// A timing bar: a cursor bounces back and forth along the bar without stopping. Press Space
// while it's inside the target zone; then the next, smaller zone appears ahead of it and the
// cursor speeds up. Positions and widths are fractions of the bar (0 = left end, 1 = right).

/** Steps per dig by the item's rarity: 3 for common, one more per rarity. */
export const DIG_STEPS: Record<Rarity, number> = {
  common: 3,
  uncommon: 4,
  rare: 5,
  epic: 6,
  legendary: 7,
};

/** The first step's target zone, as a fraction of the bar (0.2 = a fifth of it). */
export const DIG_FIRST_TARGET_WIDTH = 0.2;

/** Each step's target is this times the last one: 0.85 makes it 15% smaller. */
export const DIG_TARGET_SHRINK = 0.85;

/** The first step's cursor speed, in bar widths per second (0.7 crosses in 1.4 s). */
export const DIG_FIRST_SPEED = 0.7;

/** Each step's cursor is this times faster than the last: 1.15 = 15% faster. */
export const DIG_SPEED_GROWTH = 1.15;

/**
 * A new target appears at least this far ahead of the cursor (in bar widths of travel,
 * counting bounces), so there's always time to react.
 */
export const DIG_MIN_REACTION_DISTANCE = 0.25;

/**
 * The item's condition after this many misses: 0 misses = 100, 1 = 65, 2 = 30. One more miss
 * than the list covers (3) breaks the item and it's lost.
 */
export const DIG_CONDITION_AFTER_MISSES: readonly number[] = [100, 65, 30];

// --- Value (C5) -------------------------------------------------------------
// value = baseValue × RARITY_MULTIPLIER[rarity] × conditionCurve(condition) × player modifiers.
// See src/systems/value.ts.

/** The condition labels the player sees, from best to worst. */
export const CONDITION_LABELS = [
  'Mint',
  'Good',
  'Worn',
  'Damaged',
  'Broken',
] as const;
export type ConditionLabel = (typeof CONDITION_LABELS)[number];

/**
 * The lowest condition (0–100) for each label. Anything below Damaged's minimum (so 0) is
 * Broken. With the C4 dig, a clean dig (100) is Mint, 1 miss (65) Worn, 2 misses (30) Damaged.
 */
export const CONDITION_LABEL_MIN: Record<
  Exclude<ConditionLabel, 'Broken'>,
  number
> = {
  Mint: 95,
  Good: 75,
  Worn: 45,
  Damaged: 1,
};

/**
 * Shape of the condition curve: value factor = (condition / 100) ^ CONDITION_CURVE_EXPONENT.
 * Above 1, damage costs more than a straight line would: at 1.5, condition 65 keeps 52% of the
 * value and 30 keeps 16%, so a clean dig pays off.
 */
export const CONDITION_CURVE_EXPONENT = 1.5;

/**
 * The least an item keeps of its value, however damaged: a broken item still sells as scrap
 * for 5% of its mint value.
 */
export const SCRAP_VALUE_FACTOR = 0.05;

/** No item is ever worth less than this many dollars. */
export const MIN_ITEM_VALUE = 1;

// --- Shop (C8) --------------------------------------------------------------

/**
 * What the dealer pays for an instant sale, as a fraction of the item's estimated value:
 * 0.4 = 40%. Low on purpose: it's the safe baseline that display shelves (E1–E2) and
 * haggling (E4) should beat. The dealer always pays at least MIN_ITEM_VALUE.
 */
export const DEALER_CUT = 0.4;
