import type { Rarity } from '../types/items';

// Every balance number lives here, so tuning the game means editing this file.
// All values are starting points, not final. Content costs (upgrades, detectors,
// locations) live with their data in src/data. After changing anything here,
// run `npm run sim` to check the pacing targets (E6, PACING_TARGETS in src/systems/simulation.ts).

// --- A new game (F5) ---------------------------------------------------------

/** Money a new game starts with. */
export const STARTING_MONEY = 0;

/** Bag slots a new game starts with (Bigger Bag adds more). */
export const STARTING_BAG_SIZE = 6;

/** Shop shelves a new game starts with (Extra Shelf adds more). */
export const STARTING_DISPLAY_SLOTS = 3;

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
 * Targets the detector can hear are spread out: each takes the best of this many random spots,
 * the one furthest from the others. 1 = plain random, which left long silent stretches.
 */
export const TARGET_SPREAD_TRIES = 15;

/**
 * This many of them are buried near the start instead, in a chain about
 * TARGET_TRAIL_STEP_PX apart, so the first part of a run always has the next
 * beep a few steps away. 6 since RUN-FEEL: with 2, a run spent half its time
 * walking in silence (measured on the real maps, see that PR).
 */
export const TARGET_TRAIL_COUNT = 6;

/** How far apart those are, from the start or from each other, in game pixels (about). */
export const TARGET_TRAIL_STEP_PX = 380;

/**
 * Spawn areas keep this far from the map's edges (2 tiles), so no target hugs
 * the border. A rule for map makers: tiledMap.test.ts checks every map.
 */
export const TARGET_EDGE_MARGIN_PX = 64;

/** No target is buried this close to where the player starts, so the first beep isn't free. */
export const TARGET_START_CLEAR_PX = 240;

/** Targets stay this far from anything solid (rocks, the sea), so you can stand on them. */
export const TARGET_SOLID_PADDING_PX = 20;

// --- The first find (R2) ---------------------------------------------------

/** Until the player brings something home, a run hides a random item of this rarity nearby. */
export const FIRST_FIND_RARITY: Rarity = 'uncommon';

/**
 * How far from the start it's buried: within the starting detector's 192 px, so it beeps
 * straight away. Normal targets keep TARGET_START_CLEAR_PX away.
 */
export const FIRST_FIND_DISTANCE_PX = 150;

/** Digging the first find can't break it or leave it in worse condition than this (Good). */
export const FIRST_FIND_MIN_CONDITION = 75;

// --- Dig minigame (C4) -----------------------------------------------------
// A timing bar: a cursor bounces back and forth along the bar without stopping. Press Space
// while it's inside the target zone; then the next, smaller zone appears ahead of it and the
// cursor speeds up. Positions and widths are fractions of the bar (0 = left end, 1 = right).

/**
 * Steps per dig (P13): each item sets its own (`digSteps` in data/items.ts), inside its
 * rarity's band here. Rarer items take a little longer on average, but each band shares
 * its counts with the next ones, so a 7-step dig could be anything from common to rare and
 * counting steps doesn't tell the tier. The Trained Eye perk shows it (tierCue in systems/dig.ts).
 * A test checks every item sits in its band.
 */
export const DIG_STEPS_RANGE: Record<
  Rarity,
  readonly [min: number, max: number]
> = {
  common: [5, 7],
  uncommon: [6, 8],
  rare: [7, 9],
  epic: [8, 10],
  legendary: [9, 11],
};

/** The Steady Spade perk (P13) takes steps off every dig, but never below this many. */
export const DIG_MIN_STEPS = 3;

/** The first step's target zone, as a fraction of the dial (0.2 = a fifth of it). */
export const DIG_FIRST_TARGET_WIDTH = 0.2;

/**
 * Each step's target is this times the last one: 0.93 makes it 7% smaller. 0.85 until P13
 * made digs longer (up to 11 steps): at 0.85 the 11th zone was a sliver. Tuned with
 * `npm run sim` together with DIG_SPEED_GROWTH and DIG_MIN_REACTION_DISTANCE.
 */
export const DIG_TARGET_SHRINK = 0.93;

/** The first step's cursor speed, in laps of the dial per second (0.7 goes round in 1.4 s). */
export const DIG_FIRST_SPEED = 0.7;

/**
 * Each step's cursor is this times faster than the last: 1.07 = 7% faster (1.15 until P13,
 * see DIG_TARGET_SHRINK). Digs are harder through more steps and less time to aim, not
 * through a last step nobody can hit.
 */
export const DIG_SPEED_GROWTH = 1.07;

/**
 * A new target appears at least this far ahead of the cursor (in laps of travel), so there's
 * always time to react. 0.5 until P13: less time to aim makes digs harder, and keeps the
 * longer digs from eating the whole run.
 */
export const DIG_MIN_REACTION_DISTANCE = 0.4;

/**
 * Grace window for a press, in ms: it's a hit if the cursor was inside the zone at any
 * moment this long before the press was handled (within the current step). The game reads a
 * key a frame after it's pressed and the screen shows each frame a little late, so without
 * it a press that looked on target could land just past the zone's edge.
 */
export const DIG_PRESS_GRACE_MS = 50;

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

// --- Appraisal (E5) and the Price Guide (E11) ---------------------------------

/**
 * No rarity shows its value for free (E11). Each rarity's Price Guide level
 * turns its "Value ???" into a range, as wide as this fraction of the real
 * value: level 1 a rough range (0.8: a $60 item might show $40-$88), level 2
 * a close one, level 3 the exact value. The real value sits at a fixed,
 * random spot inside the range.
 */
export const PRICE_GUIDE_WIDTH: readonly [rough: number, close: number] = [
  0.8, 0.3,
];

/** Each customer sale of that kind of item makes the range this much narrower... */
export const APPRAISAL_SALE_NARROWING = 0.1;
/** ...counting at most this many sales. */
export const APPRAISAL_MAX_SALES = 5;

/** The range never gets narrower than this (0.1 = about ±5%). Expert appraisal shows the exact value. */
export const APPRAISAL_MIN_WIDTH = 0.1;

/**
 * What an expert charges to reveal one item's exact value, by rarity. A flat fee, not a share
 * of the value, so the fee can't be used to work out the value. Null: never appraised.
 */
export const EXPERT_APPRAISAL_FEE: Record<Rarity, number | null> = {
  common: 3,
  uncommon: 6,
  rare: 15,
  epic: 50,
  legendary: 150,
};

// --- Locations (E6) ----------------------------------------------------------

/**
 * What unlocking a location of each tier costs (P4): 1 Beach, 2 Old Battlefield, 3 Ancient
 * Ruins. Each location's `unlockCost` reads this table. Set with the pacing
 * simulation (`npm run sim`): tier 2 after about 15–20 minutes of play, then the Ruins take
 * 1.5–3x as long to reach as the Battlefield (PACING_TARGETS.locationGrowth in simulation.ts).
 */
export const TIER_UNLOCK_COSTS: Readonly<Record<number, number>> = {
  1: 0,
  2: 250,
  3: 7000,
};

// --- Tips (E7) --------------------------------------------------------------

/**
 * A happy customer sometimes adds a tip when they buy. Only at or under this price ÷ value: the
 * top of "Fair price." (PRICE_REACTION_MAX.fair), so the Fair button (105%) can still tip but a
 * "pricey" sale never does.
 */
export const TIP_MAX_RATIO = 1.1;

/** The chance of a tip at TIP_MAX_RATIO, before the customer type's multiplier... */
export const TIP_CHANCE_AT_FAIR = 0.05;
/** ...rising in a straight line to this at a steal (PRICE_REACTION_MAX.steal) or cheaper. */
export const TIP_CHANCE_AT_STEAL = 0.35;

/** A tip is a random share of the price in this range (0.05 = 5%), rounded, at least $1. */
export const TIP_PERCENT = { min: 0.05, max: 0.2 } as const;

/**
 * How much more (or less) often each customer type tips. Tourists are generous, bargain hunters
 * almost never tip. The final chance is capped at 100%.
 */
export const TIP_TYPE_MULTIPLIER = {
  tourist: 1.5,
  collector: 1,
  bargainHunter: 0.3,
} as const satisfies Record<keyof typeof CUSTOMER_TYPES, number>;

/**
 * The starting tip-chance multiplier. The Friendly shop perk (E9, SHOP_PERK_EFFECTS) multiplies
 * it through TipModifiers.chanceMultiplier in systems/tips.ts.
 */
export const TIP_CHANCE_MULTIPLIER = 1;

// --- Daily events (P8) --------------------------------------------------------

/** How often a day has an event. Every event is good, so more = a faster game. */
export const EVENT_CHANCE = 0.5;
/** Days on the shop's calendar, today included: two weeks. */
export const CALENDAR_DAYS = 14;
/** Low tide: this many more targets at tidal locations (the Beach). */
export const LOW_TIDE_TARGETS = 6;
/** After the rain: multiplies the ground's hardness (0.85 = the dig cursor is 15% slower). */
export const RAIN_GROUND = 0.85;
/** Festival day: about this many more customers (a usual day has about 13)... */
export const FESTIVAL_CUSTOMERS = 6;
/** ...and tourists are this many times as likely. */
export const FESTIVAL_TOURISTS = 2;
/**
 * Lucky ground: each rarity step multiplies its odds by this once more (uncommon x1.15,
 * rare x1.32... against common).
 */
export const LUCKY_GROUND_RARITY = 1.15;

// --- Daily shop goals and shop perks (E9) -------------------------------------

/**
 * Each shop day has one goal (systems/shopGoals.ts) that a plain "always Fair" player rarely
 * reaches, so Bargain or High is sometimes the better price. A goal reached adds a point to
 * its shop perk, a bonus that lasts forever. Tuned with npm run sim: a player who follows the
 * goals must clearly out-earn one who always prices at Fair (FAIR_PLAYER in simulation.ts).
 */

/** Points a perk needs for level 1, 2, 3. Points past the last level count for nothing. */
export const SHOP_PERK_LEVELS: readonly number[] = [1, 3, 6];

/** What each level of a perk adds, on top of the levels before it. */
export const SHOP_PERK_EFFECTS = {
  /** Bargain goals: word gets round, more customers (Bright Lights gives +2 a level). */
  wordOfMouth: { stat: 'customersPerDay', add: 2 },
  /** Tip goals: customers tip more often. */
  friendlyShop: { stat: 'tipChance', multiply: 1.5 },
  /** Pricey goals: customers pay more (Velvet Displays gives 5% a level). */
  goodName: { stat: 'priceTolerance', add: 0.08 },
  /** Collector goals: more collectors walk in (the Glass Cabinet doubles them). */
  collectors: { stat: 'collectorWeight', multiply: 1.5 },
} as const;

/**
 * "Earn $N today": N is this many times what customers feel the best shelves-full of your
 * stock is worth, so pricing everything at Fair (105%) isn't enough on its own.
 */
export const GOAL_EARN_RATIO = 1.2;

/** "Sell N as a steal" asks for this many (fewer if you have fewer items). */
export const GOAL_STEALS = 2;

/**
 * "Get N tips" asks for 3 with at least this many items in stock, else 2: a tip at Fair is rare
 * (TIP_CHANCE_AT_FAIR), so one tip could come without trying.
 */
export const GOAL_MORE_TIPS_STOCK = 5;
