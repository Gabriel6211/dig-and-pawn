/**
 * The dig minigame (C4): a timing bar. Each step a cursor sweeps the bar
 * once from left to right; press while it's inside the target zone. Every
 * step the target is smaller and the cursor faster. Rarer items take more
 * steps, and each miss damages the item; too many misses break it.
 *
 * Pure: no Phaser, so everything here is tested in dig.test.ts. DigScene
 * only moves the cursor, draws it and reports presses.
 *
 * Positions and widths are fractions of the bar: 0 is the left end, 1 the
 * right end.
 */
import {
  DIG_CONDITION_AFTER_MISSES,
  DIG_FIRST_SPEED,
  DIG_FIRST_TARGET_WIDTH,
  DIG_SPEED_GROWTH,
  DIG_STEPS,
  DIG_TARGET_MIN_START,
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

/** One sweep of the cursor. */
export interface DigStep {
  /** Left edge of the target zone. */
  targetStart: number;
  targetWidth: number;
  /** Bar widths per second. */
  speed: number;
}

export type DigStatus = 'digging' | 'found' | 'broken' | 'abandoned';

export interface Dig {
  steps: DigStep[];
  /** Index of the step being played. */
  current: number;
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

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- used once C9 adds upgrades
export function digTools(_state: Readonly<GameState>): DigTools {
  return { targetWidthMultiplier: 1, speedMultiplier: 1 };
}

/** How many misses break the item: one more than DIG_CONDITION_AFTER_MISSES lists. */
export const MISSES_TO_BREAK = DIG_CONDITION_AFTER_MISSES.length;

/**
 * A fresh dig for an item of this rarity. Each step's target sits at a
 * random spot, never closer to the left end than DIG_TARGET_MIN_START.
 */
export function createDig(rarity: Rarity, tools: DigTools, rng: Rng): Dig {
  const steps: DigStep[] = [];
  for (let i = 0; i < DIG_STEPS[rarity]; i++) {
    const targetWidth = Math.min(
      1 - DIG_TARGET_MIN_START,
      DIG_FIRST_TARGET_WIDTH *
        DIG_TARGET_SHRINK ** i *
        tools.targetWidthMultiplier,
    );
    const room = 1 - DIG_TARGET_MIN_START - targetWidth;
    steps.push({
      targetStart: DIG_TARGET_MIN_START + rng.float() * room,
      targetWidth,
      speed: DIG_FIRST_SPEED * DIG_SPEED_GROWTH ** i * tools.speedMultiplier,
    });
  }
  return {
    steps,
    current: 0,
    misses: 0,
    condition: 100,
    status: 'digging',
  };
}

/** The step being played, or null once the dig is over. */
export function currentStep(dig: Dig): DigStep | null {
  return dig.status === 'digging' ? dig.steps[dig.current] : null;
}

/**
 * Where the cursor is after `elapsedMs` of this step: 0 at the left end.
 * Past 1 it has run off the right end, which counts as a miss.
 */
export function cursorPosition(step: DigStep, elapsedMs: number): number {
  return (step.speed * elapsedMs) / 1000;
}

/** True when the cursor at `position` is inside the step's target zone. */
export function isOnTarget(step: DigStep, position: number): boolean {
  return (
    position >= step.targetStart &&
    position <= step.targetStart + step.targetWidth
  );
}

/**
 * Ends the current step: a press at `position`, or null when the cursor ran
 * off the end without one. Returns whether it was a hit. After the last
 * step the item is found; after MISSES_TO_BREAK misses it breaks at once.
 */
export function resolveStep(dig: Dig, position: number | null): boolean {
  const step = currentStep(dig);
  if (!step) return false;
  const hit = position !== null && isOnTarget(step, position);
  if (!hit) {
    dig.misses++;
    if (dig.misses >= MISSES_TO_BREAK) {
      dig.condition = 0;
      dig.status = 'broken';
      return false;
    }
    dig.condition = DIG_CONDITION_AFTER_MISSES[dig.misses];
  }
  dig.current++;
  if (dig.current >= dig.steps.length) dig.status = 'found';
  return hit;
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
