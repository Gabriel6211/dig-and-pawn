import type { Rarity } from '../types/items';

/**
 * "Juice" (A10): how strongly the dig's "Found!" moment celebrates each
 * rarity. Rarer finds get more of everything, so a legendary feels like an
 * event. Starting values: tune freely (a test checks rarer never gets less).
 *
 * - `sparkles`: particles in the rarity colour bursting from the item.
 * - `shakeMs` / `shakeIntensity`: camera shake (fraction of the screen).
 * - `flashMs`: a quick screen flash in the rarity colour (0 = none).
 * - `freezeMs`: "hit-stop", a short pause before the reveal that makes it
 *   land harder.
 * - `banner`: big text that scales in above the bar ('' = none).
 * - `resultMs`: how long "Found!" stays before the dig closes.
 */
export interface FindJuice {
  sparkles: number;
  shakeMs: number;
  shakeIntensity: number;
  flashMs: number;
  freezeMs: number;
  banner: string;
  resultMs: number;
}

export const FIND_JUICE: Readonly<Record<Rarity, FindJuice>> = {
  common: {
    sparkles: 6,
    shakeMs: 0,
    shakeIntensity: 0,
    flashMs: 0,
    freezeMs: 0,
    banner: '',
    resultMs: 1200,
  },
  uncommon: {
    sparkles: 10,
    shakeMs: 0,
    shakeIntensity: 0,
    flashMs: 0,
    freezeMs: 0,
    banner: '',
    resultMs: 1200,
  },
  rare: {
    sparkles: 16,
    shakeMs: 100,
    shakeIntensity: 0.003,
    flashMs: 0,
    freezeMs: 0,
    banner: 'Rare!',
    resultMs: 1400,
  },
  epic: {
    sparkles: 28,
    shakeMs: 200,
    shakeIntensity: 0.006,
    flashMs: 150,
    freezeMs: 150,
    banner: 'EPIC!',
    resultMs: 1800,
  },
  legendary: {
    sparkles: 60,
    shakeMs: 450,
    shakeIntensity: 0.012,
    flashMs: 300,
    freezeMs: 400,
    banner: 'LEGENDARY!',
    resultMs: 2800,
  },
};

/**
 * Each press of Space in the dig (DIGTIER): the rarer the buried item, the
 * harder every strike lands. The owner wanted the effect on the player's own
 * presses, not as background ambience (a heartbeat and dark edges were tried
 * and dropped).
 *
 * - `dirt`: sand puffed up from the needle on a hit.
 * - `shakeMs` / `shakeIntensity`: camera shake on every press, hit or miss.
 */
export interface DigPressJuice {
  dirt: number;
  shakeMs: number;
  shakeIntensity: number;
}

/**
 * Presses while the tier is hidden (P13: no Trained Eye 2) all land the same,
 * or the shake would give the tier away. Trained Eye 2 brings back
 * DIG_PRESS_JUICE by rarity.
 */
export const DIG_PRESS_HIDDEN: DigPressJuice = {
  dirt: 10,
  shakeMs: 100,
  shakeIntensity: 0.005,
};

export const DIG_PRESS_JUICE: Readonly<Record<Rarity, DigPressJuice>> = {
  common: { dirt: 8, shakeMs: 80, shakeIntensity: 0.003 },
  uncommon: { dirt: 10, shakeMs: 100, shakeIntensity: 0.005 },
  rare: { dirt: 14, shakeMs: 120, shakeIntensity: 0.007 },
  epic: { dirt: 18, shakeMs: 140, shakeIntensity: 0.009 },
  legendary: { dirt: 26, shakeMs: 170, shakeIntensity: 0.012 },
};

/**
 * Each press in a dig lands harder than the one before (owner's ask): the
 * shake grows by this share per press (0.25 = the 5th press shakes twice as
 * hard as the 1st), and the strike sound gets louder, from the first volume
 * to full, and this many cents lower per press (heavier).
 */
export const STRIKE_SHAKE_GROWTH = 0.25;
export const STRIKE_FIRST_VOLUME = 0.55;
export const STRIKE_DETUNE_STEP = -90;
/** Gold coins that jump from a shelf when a customer buys. */
export const SALE_COINS = 8;
/** How long the HUD's money takes to count to its new amount. */
export const MONEY_COUNT_MS = 500;
