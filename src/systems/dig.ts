/**
 * The dig minigame (C4): a timing dial (A12). A cursor goes round and round
 * the dial, always the same way, without ever stopping. Press while it's
 * inside the target zone: a hit. Pressing outside it is a miss. Letting the
 * cursor pass through it costs nothing: it comes round for another try. Either way the next step
 * starts at once: a smaller zone appears
 * ahead of the cursor and the cursor speeds up. Each item has its own number
 * of steps (P13); each miss damages the item and too many break it.
 *
 * Pure: no Phaser, so everything here is tested in dig.test.ts. DigScene
 * calls advance() every frame and press() on Space, and draws the result.
 *
 * Positions and widths are fractions of a lap: 0 is the top of the dial,
 * 0.25 the right, and 1 is back at the top (the cursor wraps to 0).
 */
import {
  DIG_CONDITION_AFTER_MISSES,
  DIG_FIRST_SPEED,
  DIG_FIRST_TARGET_WIDTH,
  DIG_MIN_REACTION_DISTANCE,
  DIG_MIN_STEPS,
  DIG_PRESS_GRACE_MS,
  DIG_SPEED_GROWTH,
  DIG_TARGET_SHRINK,
  DIG_TIER_REVEAL,
} from '../data/balance';
import { RARITIES, type Rarity } from '../types/items';
import type { Rng } from './rng';
import type { GameState } from './state';
import { getModifiers } from './upgrades';

/**
 * The player's dig gear. Upgrades (C9) change these in digTools(), so
 * scenes ask that function instead of assuming 1.
 */
export interface DigTools {
  /** Multiplies every target's width: 1.2 = 20% bigger targets. */
  targetWidthMultiplier: number;
  /** Multiplies every step's cursor speed: 0.9 = 10% slower. */
  speedMultiplier: number;
  /** Steps taken off every dig (Steady Spade, P13); never below DIG_MIN_STEPS. */
  stepCut: number;
}

/** How hard one step is. */
export interface DigStep {
  targetWidth: number;
  /** Cursor speed in laps per second. */
  speed: number;
}

export type DigStatus = 'digging' | 'found' | 'broken' | 'abandoned';

export interface Dig {
  steps: DigStep[];
  /** Index of the step being played. */
  current: number;
  /** Left edge of the current target zone. */
  targetStart: number;
  /** Cursor position, 0 (inclusive) to 1 (exclusive). */
  cursor: number;
  /** How long the current step has run, in ms (the grace window never reaches past it). */
  stepMs: number;
  misses: number;
  /** The condition never drops below this; above 0 it can't break (R2's first find). */
  minCondition: number;
  /** 100 = mint. Drops with each miss; 0 = broken. */
  condition: number;
  status: DigStatus;
}

/** What the run gets back when the dig closes. */
export interface DigResult {
  /** 0–100; 0 means the item broke and is lost. */
  condition: number;
  abandoned: boolean;
}

/** How a step ended. */
export type StepOutcome = 'hit' | 'miss';

/** How many misses break the item: one more than DIG_CONDITION_AFTER_MISSES lists. */
export const MISSES_TO_BREAK = DIG_CONDITION_AFTER_MISSES.length;

/**
 * The player's dig gear: Better Shovel (C9) makes every target zone wider.
 * The ground (P4) sets the cursor speed: the location's `groundHardness`
 * (1 = beach sand, 1.3 = 30% faster, so harder to hit).
 */
export function digTools(
  state: Readonly<GameState>,
  groundHardness = 1,
): DigTools {
  const modifiers = getModifiers(state);
  return {
    targetWidthMultiplier: 1 + modifiers.shovelAccuracy,
    speedMultiplier: groundHardness,
    stepCut: modifiers.digStepCut,
  };
}

/**
 * How many steps a dig takes: the item's own count (`digSteps`, P13) less
 * the Steady Spade cut, but never below DIG_MIN_STEPS (an item that already
 * has fewer keeps its own count).
 */
export function digStepCount(itemSteps: number, stepCut: number): number {
  return Math.max(Math.min(DIG_MIN_STEPS, itemSteps), itemSteps - stepCut);
}

/**
 * What the dig shows about the buried item's tier (P13): nothing until the
 * player owns Trained Eye; level 1 says only whether it is rare or better
 * ('valuable') or not ('ordinary'); level 2 names the exact tier.
 */
export type TierCue =
  | { kind: 'none' }
  | { kind: 'hint'; valuable: boolean }
  | { kind: 'exact'; rarity: Rarity };

export function tierCue(revealLevel: number, rarity: Rarity): TierCue {
  if (revealLevel >= DIG_TIER_REVEAL.exact) return { kind: 'exact', rarity };
  if (revealLevel >= DIG_TIER_REVEAL.hint) {
    return {
      kind: 'hint',
      valuable: RARITIES.indexOf(rarity) >= RARITIES.indexOf('rare'),
    };
  }
  return { kind: 'none' };
}

/**
 * A fresh dig for an item that takes `itemSteps` steps (its `digSteps`):
 * the cursor starts at the top.
 */
export function createDig(
  itemSteps: number,
  tools: DigTools,
  rng: Rng,
  minCondition = 0,
): Dig {
  const steps: DigStep[] = [];
  const count = digStepCount(itemSteps, tools.stepCut);
  for (let i = 0; i < count; i++) {
    steps.push({
      targetWidth: Math.min(
        0.5,
        DIG_FIRST_TARGET_WIDTH *
          DIG_TARGET_SHRINK ** i *
          tools.targetWidthMultiplier,
      ),
      speed: DIG_FIRST_SPEED * DIG_SPEED_GROWTH ** i * tools.speedMultiplier,
    });
  }
  const dig: Dig = {
    steps,
    current: 0,
    targetStart: 0,
    cursor: 0,
    stepMs: 0,
    misses: 0,
    minCondition,
    condition: 100,
    status: 'digging',
  };
  placeTarget(dig, rng);
  return dig;
}

/** The step being played, or null once the dig is over. */
export function currentStep(dig: Dig): DigStep | null {
  return dig.status === 'digging' ? dig.steps[dig.current] : null;
}

/** True when the cursor is inside the current target zone. */
export function isOnTarget(dig: Dig): boolean {
  const step = currentStep(dig);
  if (!step) return false;
  return (
    dig.cursor >= dig.targetStart &&
    dig.cursor <= dig.targetStart + step.targetWidth
  );
}

/**
 * True when the cursor was inside the current target zone at any moment in
 * the last `ms` (never further back than the start of the step): the stretch
 * of dial it swept in that time, wrapping back past the top, overlaps it.
 */
export function wasOnTarget(dig: Dig, ms: number): boolean {
  const step = currentStep(dig);
  if (!step) return false;
  const start = dig.targetStart;
  const end = start + step.targetWidth;
  const swept = step.speed * (Math.min(ms, dig.stepMs) / 1000);
  if (swept >= 1) return true;
  const overlaps = (from: number, to: number) => from <= end && to >= start;
  const from = dig.cursor - swept;
  if (from >= 0) return overlaps(from, dig.cursor);
  return overlaps(from + 1, 1) || overlaps(0, dig.cursor);
}

/**
 * How far the cursor still travels (in laps) before it enters the zone
 * [start, end]. 0 when it's already inside.
 */
export function travelTo(cursor: number, start: number, end: number): number {
  if (cursor >= start && cursor <= end) return 0;
  return (start - cursor + 1) % 1;
}

/**
 * Puts the current step's target somewhere the cursor reaches only after
 * DIG_MIN_REACTION_DISTANCE of travel, so there's time to react.
 */
function placeTarget(dig: Dig, rng: Rng): void {
  const width = dig.steps[dig.current].targetWidth;
  let start = 0;
  for (let attempt = 0; attempt < 50; attempt++) {
    start = rng.float() * (1 - width);
    const travel = travelTo(dig.cursor, start, start + width);
    if (travel >= DIG_MIN_REACTION_DISTANCE) break;
  }
  dig.targetStart = start;
}

/** Ends the current step and starts the next one at once. */
function endStep(dig: Dig, outcome: StepOutcome, rng: Rng): void {
  if (outcome === 'miss') {
    dig.misses++;
    if (dig.misses >= MISSES_TO_BREAK && dig.minCondition <= 0) {
      dig.condition = 0;
      dig.status = 'broken';
      return;
    }
    dig.condition = Math.max(
      dig.minCondition,
      DIG_CONDITION_AFTER_MISSES[dig.misses] ?? 0,
    );
  }
  dig.current++;
  dig.stepMs = 0;
  if (dig.current >= dig.steps.length) {
    dig.status = 'found';
    return;
  }
  placeTarget(dig, rng);
}

/**
 * Moves the cursor by `ms` of time, round the dial and past the top back to
 * 0. Only a press ends a step: a cursor passing through the target just
 * comes round for another try.
 */
export function advance(dig: Dig, ms: number): void {
  dig.stepMs += ms;
  const travel = (currentStep(dig)?.speed ?? 0) * (ms / 1000);
  dig.cursor = (dig.cursor + travel) % 1;
}

/**
 * Space or click: a hit if the cursor is inside the target, or was within the
 * last DIG_PRESS_GRACE_MS (see balance.ts). The next step starts at once.
 */
export function press(dig: Dig, rng: Rng): StepOutcome | null {
  if (dig.status !== 'digging') return null;
  const outcome: StepOutcome = wasOnTarget(dig, DIG_PRESS_GRACE_MS)
    ? 'hit'
    : 'miss';
  endStep(dig, outcome, rng);
  return outcome;
}

/** Give up: nothing found. */
export function abandon(dig: Dig): void {
  if (dig.status === 'digging') dig.status = 'abandoned';
}

/**
 * The result handed back to the run. A dig closed before it finished counts
 * as abandoned.
 */
export function digResult(dig: Dig): DigResult {
  const finished = dig.status === 'found' || dig.status === 'broken';
  return { condition: dig.condition, abandoned: !finished };
}
