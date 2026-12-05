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

/** Sand puffed up by every dig hit. */
export const DIG_HIT_DIRT = 8;
/** Gold coins that jump from a shelf when a customer buys. */
export const SALE_COINS = 8;
/** How long the HUD's money takes to count to its new amount. */
export const MONEY_COUNT_MS = 500;
