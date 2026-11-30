/**
 * The dig minigame (C4): a timing bar. A cursor bounces back and forth along
 * the bar without ever stopping. Press while it's inside the target zone: a
 * hit. Pressing outside it, or letting the cursor pass through it, is a
 * miss. Either way the next step starts at once: a smaller zone appears
 * ahead of the cursor and the cursor speeds up. Rarer items take more steps;
 * each miss damages the item and too many break it.
 *
 * Pure: no Phaser, so everything here is tested in dig.test.ts. DigScene
 * calls advance() every frame and press() on Space, and draws the result.
 *
 * Positions and widths are fractions of the bar: 0 is the left end, 1 the
 * right end.
 */
import {
  DIG_CONDITION_AFTER_MISSES,
  DIG_FIRST_SPEED,
  DIG_FIRST_TARGET_WIDTH,
  DIG_MIN_REACTION_DISTANCE,
  DIG_SPEED_GROWTH,
  DIG_STEPS,
  DIG_TARGET_SHRINK,
} from '../data/balance';
import type { Rarity } from '../types/items';
import type { Rng } from './rng';
import type { GameState } from './state';

/**
 * The player's dig gear. Upgrades (C9) will change these in digTools(), so
 * scenes ask that function instead of assuming 1.
 */
export interface DigTools {
  /** Multiplies every target's width: 1.2 = 20% bigger targets. */
  targetWidthMultiplier: number;
  /** Multiplies every step's cursor speed: 0.9 = 10% slower. */
  speedMultiplier: number;
}

/** How hard one step is. */
export interface DigStep {
  targetWidth: number;
  /** Cursor speed in bar widths per second. */
  speed: number;
}

export type DigStatus = 'digging' | 'found' | 'broken' | 'abandoned';

export interface Dig {
  steps: DigStep[];
  /** Index of the step being played. */
  current: number;
  /** Left edge of the current target zone. */
  targetStart: number;
  /** Cursor position, 0–1. */
  cursor: number;
  /** 1 = moving right, -1 = moving left. */
  direction: 1 | -1;
  /** True while the cursor is inside the current target (to notice it passing through). */
  inTarget: boolean;
  misses: number;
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

/** advance() moves the cursor in slices no longer than this, so it can't skip a target. */
const MAX_SLICE = 0.005;

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- used once C9 adds upgrades
export function digTools(_state: Readonly<GameState>): DigTools {
  return { targetWidthMultiplier: 1, speedMultiplier: 1 };
}

/** A fresh dig: the cursor starts at the left end moving right. */
export function createDig(rarity: Rarity, tools: DigTools, rng: Rng): Dig {
  const steps: DigStep[] = [];
  for (let i = 0; i < DIG_STEPS[rarity]; i++) {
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
    direction: 1,
    inTarget: false,
    misses: 0,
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
 * How far the cursor still travels (in bar widths, bouncing off the ends)
 * before it enters the zone [start, end]. 0 when it's already inside.
 */
export function travelTo(
  cursor: number,
  direction: 1 | -1,
  start: number,
  end: number,
): number {
  if (cursor >= start && cursor <= end) return 0;
  if (direction === 1) {
    return cursor < start ? start - cursor : 1 - cursor + (1 - end);
  }
  return cursor > end ? cursor - end : cursor + start;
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
    const travel = travelTo(dig.cursor, dig.direction, start, start + width);
    if (travel >= DIG_MIN_REACTION_DISTANCE) break;
  }
  dig.targetStart = start;
  dig.inTarget = false;
}

/** Ends the current step and starts the next one at once. */
function endStep(dig: Dig, outcome: StepOutcome, rng: Rng): void {
  if (outcome === 'miss') {
    dig.misses++;
    if (dig.misses >= MISSES_TO_BREAK) {
      dig.condition = 0;
      dig.status = 'broken';
      return;
    }
    dig.condition = DIG_CONDITION_AFTER_MISSES[dig.misses];
  }
  dig.current++;
  if (dig.current >= dig.steps.length) {
    dig.status = 'found';
    return;
  }
  placeTarget(dig, rng);
}

/**
 * Moves the cursor by `ms` of time, bouncing off the ends of the bar.
 * Returns 'miss' when the cursor passed all the way through the target
 * without a press (the next step has then already started), else null.
 */
export function advance(dig: Dig, ms: number, rng: Rng): 'miss' | null {
  let left = (currentStep(dig)?.speed ?? 0) * (ms / 1000);
  while (left > 0 && dig.status === 'digging') {
    const slice = Math.min(left, MAX_SLICE);
    left -= slice;
    dig.cursor += slice * dig.direction;
    if (dig.cursor > 1) {
      dig.cursor = 2 - dig.cursor;
      dig.direction = -1;
    } else if (dig.cursor < 0) {
      dig.cursor = -dig.cursor;
      dig.direction = 1;
    }
    const on = isOnTarget(dig);
    if (dig.inTarget && !on) {
      endStep(dig, 'miss', rng);
      return 'miss';
    }
    dig.inTarget = on;
  }
  return null;
}

/** Space or click: a hit if the cursor is inside the target. The next step starts at once. */
export function press(dig: Dig, rng: Rng): StepOutcome | null {
  if (dig.status !== 'digging') return null;
  const outcome: StepOutcome = isOnTarget(dig) ? 'hit' : 'miss';
  endStep(dig, outcome, rng);
  return outcome;
}

/** Give up: nothing found. */
export function abandon(dig: Dig): void {
  if (dig.status === 'digging') dig.status = 'abandoned';
}

/**
 * The result handed back to the run. A dig closed before it finished
 * (abandoned, or the run's time ran out) counts as abandoned.
 */
export function digResult(dig: Dig): DigResult {
  const finished = dig.status === 'found' || dig.status === 'broken';
  return { condition: dig.condition, abandoned: !finished };
}
