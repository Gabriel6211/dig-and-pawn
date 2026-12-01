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

// Radius, max depth and run time come from the equipped model (src/data/detectors.ts, P2).

/**
 * How much depth weakens the signal. A target at the surface peaks at full strength; one at
 * the detector's max depth peaks at 1 − 0.75 = 25%. A weak peak is harder to pinpoint: the
 * beeps change less with each step.
 */
export const DETECTOR_DEPTH_FALLOFF = 0.75;

/**
 * Target ID (P2) names the metal only once the signal is at least this strong (0–1). Far or
 * deep targets stay a mystery until you're close; a target at max depth (25% peak) never shows.
 */
export const TARGET_ID_MIN_SIGNAL = 0.35;

/** You can dig when standing this close to the strongest target, in game pixels. */
export const DIG_RANGE_PX = 24;

/**
 * Targets are buried between these depths (cm), more often near the shallow end: about 70%
 * are within the starting detector's 30 cm, so depth upgrades reveal the rest.
 */
export const TARGET_DEPTH_CM: readonly [min: number, max: number] = [2, 60];

/**
 * Targets are at least this far apart (8 tiles). It's more than the detector's radius, so
 * standing on one target you never hear another, and finds spread over the whole beach.
 */
export const TARGET_MIN_SPACING_PX = 256;

/**
 * Spawn areas keep this far from the map's edges (2 tiles), so no target hugs
 * the border. A rule for map makers: tiledMap.test.ts checks every map.
 */
export const TARGET_EDGE_MARGIN_PX = 64;

/** No target is buried this close to where the player starts, so the first beep isn't free. */
export const TARGET_START_CLEAR_PX = 240;

/** Targets stay this far from anything solid (rocks, the sea), so you can stand on them. */
export const TARGET_SOLID_PADDING_PX = 20;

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
 * What the dealer pays for an instant sale, as a fraction of the item's estimated value. Each
 * item gets its own fixed cut between these two (picked from its uid), so the offer is a
 * lowball that doesn't give the real value away (a fixed 40% would: offer ÷ 0.4). Low on
 * purpose: it's the "skip the customers" option that shelves should beat. The dealer always
 * pays at least MIN_ITEM_VALUE.
 */
export const DEALER_CUT_MIN = 0.3;
export const DEALER_CUT_MAX = 0.5;

/** How long a shop day lasts, in real milliseconds at normal speed. */
export const SHOP_DAY_MS = 60_000;

/** A new customer walks in every this-many ms (a random gap in this range). ~13 a day. */
export const CUSTOMER_GAP_MS: readonly [min: number, max: number] = [
  3_000, 6_000,
];

/** Fast-forward speed for the shop day. */
export const SHOP_FAST_FORWARD = 3;

/**
 * These rarities go on a shelf already priced at their value, and their card shows it. Rarer
 * items start with no price: working those out is the game.
 */
export const AUTO_PRICED_RARITIES: readonly Rarity[] = ['common', 'uncommon'];

/**
 * How a customer reacts, by price ÷ the item's value (every customer sees the real value, so
 * the same price always gets the same reaction; only buying is a chance). Up to `steal` (80%): "What a steal!";
 * up to `fair` (110%): "Fair price."; up to `pricey` (140%): "Hmm, pricey..."; above: "Way
 * too pricey!". The best price sits just under the fair limit.
 */
export const PRICE_REACTION_MAX = {
  steal: 0.8,
  fair: 1.1,
  pricey: 1.4,
} as const;

// --- Customers (E2) ---------------------------------------------------------

/**
 * The chance a customer buys follows a logistic curve (an S shape) of price ÷ value:
 *
 *   chance = 1 / (1 + e^(STEEPNESS × (ratio − midpoint)))
 *
 * At `midpoint` the chance is 50%; below it, it climbs towards 100%; above it, it falls towards
 * 0. STEEPNESS sets how fast: 12 means ±10% of value around the midpoint moves the chance
 * between about 23% and 77%. Two hard edges keep the reactions honest for every customer: a
 * steal (up to PRICE_REACTION_MAX.steal) always sells and "way too pricey" (above
 * PRICE_REACTION_MAX.pricey) never does.
 */
export const BUY_CURVE_STEEPNESS = 12;

/**
 * The midpoint of an average customer: a price at 115% of value sells half the time, 100%
 * about 86%, 130% about 14%. Customer types move it per rarity (CUSTOMER_TYPES).
 */
export const BUY_CURVE_MIDPOINT = 1.15;

/**
 * Who walks into the shop. `weight`: how often each type comes (odds out of the total).
 * `midpoint`: where their buy curve crosses 50%, by the item's rarity; higher means they pay
 * more for it. `notInto`: rarities they pass on with "Not my thing" (the price may be fine).
 * Everyone sees the real value and reacts the same way (the price notebook stays
 * exact); only the chance to buy differs.
 *
 * - Tourists like cheap souvenirs (common, uncommon) and shy away from big-ticket items.
 * - Collectors chase rare-and-better items and shrug at junk.
 * - Bargain hunters only buy below or right at value.
 */
export const CUSTOMER_TYPES = {
  tourist: {
    weight: 5,
    midpoint: {
      common: 1.25,
      uncommon: 1.25,
      rare: 1.05,
      epic: 0.95,
      legendary: 0.95,
    },
    notInto: ['epic', 'legendary'],
  },
  collector: {
    weight: 2,
    midpoint: {
      common: 0.95,
      uncommon: 1.05,
      rare: 1.3,
      epic: 1.3,
      legendary: 1.3,
    },
    notInto: ['common'],
  },
  bargainHunter: {
    weight: 3,
    midpoint: {
      common: 0.95,
      uncommon: 0.95,
      rare: 0.95,
      epic: 0.95,
      legendary: 0.95,
    },
    notInto: [],
  },
} as const satisfies Record<
  string,
  {
    weight: number;
    midpoint: Record<Rarity, number>;
    notInto: readonly Rarity[];
  }
>;

/** The end-of-day report lists unsold items that were looked at at least this many times. */
export const REPORT_MIN_LOOKS = 2;

/** The highest asking price the price box accepts, in dollars. */
export const MAX_PRICE = 99_999;

/**
 * The Bargain / Fair / High price buttons (E1) for items whose value you can see (common,
 * uncommon), as a fraction of that value. Bargain is the top of "a steal" (always sells), Fair
 * sits safely inside "fair" (sells most of the time), High is "pricey" (sometimes; see
 * BUY_CURVE_MIDPOINT). Rarer items use
 * the price notebook instead (see quickPrices() in systems/pricing.ts).
 */
export const QUICK_PRICE_RATIO = {
  bargain: 0.8,
  fair: 1.05,
  high: 1.3,
} as const;

// --- Appraisal (E5) ---------------------------------------------------------

/**
 * Rare-or-better items show an estimated value range instead of their value. Its width, as a
 * fraction of the real value, before any narrowing: 1 means the range spans 100% of the value
 * (a $60 item might show $35-$95). The real value sits at a fixed, random spot inside it.
 */
export const APPRAISAL_BASE_WIDTH = 1;

/** Each Appraisal upgrade level makes the range this much narrower (0.3 = 30%). */
export const APPRAISAL_LEVEL_NARROWING = 0.3;

/** Each customer sale of that kind of item makes the range this much narrower... */
export const APPRAISAL_SALE_NARROWING = 0.1;
/** ...counting at most this many sales. */
export const APPRAISAL_MAX_SALES = 5;

/** The range never gets narrower than this (0.1 = about ±5%). Expert appraisal shows the exact value. */
export const APPRAISAL_MIN_WIDTH = 0.1;

/**
 * What an expert charges to reveal one item's exact value, by rarity. A flat fee, not a share
 * of the value, so the fee can't be used to work out the value. Common and uncommon already
 * show their value, so they can't be appraised.
 */
export const EXPERT_APPRAISAL_FEE: Record<Rarity, number | null> = {
  common: null,
  uncommon: null,
  rare: 15,
  epic: 50,
  legendary: 150,
};

// --- Haggling (E4) ----------------------------------------------------------

/** Only items of these rarities can start a haggle. */
export const HAGGLE_RARITIES: readonly Rarity[] = ['rare', 'epic', 'legendary'];

/**
 * How each customer type haggles. All prices are fractions of the item's real value.
 *
 * - `chance`: how often a customer looking at a rare-or-better item haggles instead of the
 *   normal buy roll.
 * - `max`: their hidden top price is a random fraction of value in this range.
 * - `opening`: their first offer is this fraction of their max (random in the range).
 * - `patience`: the bar starts full (1) and the client storms out at 0.
 * - `cost`: what a counter above their max takes off patience: `base` every time, plus
 *   `greed` × how far over their max it is (0.2 = 20% over). Greedier counters cost more.
 * - `raise`: when you come down (counter below your last price), they move this share of the
 *   way from their offer to their max.
 *
 * Collectors pay the most but don't sit through greed; tourists jump at a lower price;
 * bargain hunters (the "dealer" of the design) offer little but are very patient.
 */
export const HAGGLE_TYPES = {
  tourist: {
    chance: 0.25,
    max: [0.95, 1.25],
    opening: [0.7, 0.9],
    cost: { base: 0.2, greed: 1.5 },
    raise: 0.7,
  },
  collector: {
    chance: 0.6,
    max: [1.15, 1.45],
    opening: [0.75, 0.85],
    cost: { base: 0.25, greed: 2.5 },
    raise: 0.5,
  },
  bargainHunter: {
    chance: 0.4,
    max: [0.8, 1.0],
    opening: [0.6, 0.75],
    cost: { base: 0.1, greed: 1 },
    raise: 0.3,
  },
} as const satisfies Record<
  keyof typeof CUSTOMER_TYPES,
  {
    chance: number;
    max: readonly [number, number];
    opening: readonly [number, number];
    cost: { base: number; greed: number };
    raise: number;
  }
>;

/** A client who storms out makes their type come this much less often (0.5 = half)... */
export const ANGRY_VISIT_FACTOR = 0.5;
/** ...for this many days after today. */
export const ANGRY_DAYS = 3;

/** The haggle slider goes up to this multiple of the higher of the asking price and the offer. */
export const HAGGLE_SLIDER_TOP = 1.6;
