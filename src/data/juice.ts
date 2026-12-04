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
 * Pressure while digging (DIGTIER): the rarer the buried item, the more the
 * dig weighs on you, before you know if you'll get it. Starting values: tune
 * freely (a test checks rarer never gets less).
 *
 * - `heartbeatMs`: time between heartbeats while the needle runs (0 = none).
 * - `vignette`: how dark the screen's edges get, 0–1 at the very edge.
 * - `openShakeMs` / `openShakeIntensity`: a camera jolt as the dig opens.
 * - `hitShakeMs` / `hitShakeIntensity`: a small punch on every hit.
 * - `musicLevel`: the location music's volume while digging (1 = unchanged).
 * - `auraMs`: one breath of the glow behind the "?" (shorter = more urgent).
 */
export interface DigPressure {
  heartbeatMs: number;
  vignette: number;
  openShakeMs: number;
  openShakeIntensity: number;
  hitShakeMs: number;
  hitShakeIntensity: number;
  musicLevel: number;
  auraMs: number;
}

export const DIG_PRESSURE: Readonly<Record<Rarity, DigPressure>> = {
  common: {
    heartbeatMs: 0,
    vignette: 0,
    openShakeMs: 0,
    openShakeIntensity: 0,
    hitShakeMs: 0,
    hitShakeIntensity: 0,
    musicLevel: 1,
    auraMs: 1600,
  },
  uncommon: {
    heartbeatMs: 1000,
    vignette: 0.2,
    openShakeMs: 0,
    openShakeIntensity: 0,
    hitShakeMs: 0,
    hitShakeIntensity: 0,
    musicLevel: 0.85,
    auraMs: 1300,
  },
  rare: {
    heartbeatMs: 820,
    vignette: 0.35,
    openShakeMs: 120,
    openShakeIntensity: 0.002,
    hitShakeMs: 60,
    hitShakeIntensity: 0.0015,
    musicLevel: 0.65,
    auraMs: 1050,
  },
  epic: {
    heartbeatMs: 660,
    vignette: 0.5,
    openShakeMs: 220,
    openShakeIntensity: 0.004,
    hitShakeMs: 80,
    hitShakeIntensity: 0.0025,
    musicLevel: 0.45,
    auraMs: 850,
  },
  legendary: {
    heartbeatMs: 520,
    vignette: 0.65,
    openShakeMs: 400,
    openShakeIntensity: 0.007,
    hitShakeMs: 100,
    hitShakeIntensity: 0.004,
    musicLevel: 0.3,
    auraMs: 650,
  },
};

/**
 * One more miss would break the item: the heartbeat speeds up by this much
 * (0.6 = 40% shorter gaps) and the screen's edges turn red. A common item
 * gets a heartbeat then too, every DANGER_HEARTBEAT_MS.
 */
export const DANGER_HEARTBEAT_FACTOR = 0.6;
export const DANGER_HEARTBEAT_MS = 700;
/** How dark the red edges get in danger, at least. */
export const DANGER_VIGNETTE = 0.45;

/** Sand puffed up by every dig hit. */
export const DIG_HIT_DIRT = 8;
/** Gold coins that jump from a shelf when a customer buys. */
export const SALE_COINS = 8;
/** How long the HUD's money takes to count to its new amount. */
export const MONEY_COUNT_MS = 500;
