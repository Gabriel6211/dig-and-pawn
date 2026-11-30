import { describe, expect, it } from 'vitest';
import {
  DIG_FIRST_SPEED,
  DIG_FIRST_TARGET_WIDTH,
  DIG_STEP_PAUSE_MS,
  DIG_TARGET_MIN_START,
} from '../data/balance';
import { RARITIES, type Rarity } from '../types/items';
import {
  abandon,
  createDig,
  currentStep,
  cursorPosition,
  digResult,
  digTools,
  isOnTarget,
  MISSES_TO_BREAK,
  resolveStep,
  type Dig,
  type DigStep,
} from './dig';
import { createRng } from './rng';
import { createNewGame } from './state';

const tools = { targetWidthMultiplier: 1, speedMultiplier: 1 };
const newDig = (rarity: Rarity = 'common', seed = 1) =>
  createDig(rarity, tools, createRng(seed));

/** The middle of the current step's target: a perfect press. */
const centre = (dig: Dig) => {
  const step = currentStep(dig) as DigStep;
  return step.targetStart + step.targetWidth / 2;
};

describe('steps', () => {
  it('has 3 steps for common and one more per rarity', () => {
    expect(RARITIES.map((r) => newDig(r).steps.length)).toEqual([
      3, 4, 5, 6, 7,
    ]);
  });

  it('makes each step smaller and faster than the last', () => {
    const { steps } = newDig('legendary');
    expect(steps[0].targetWidth).toBeCloseTo(DIG_FIRST_TARGET_WIDTH);
    expect(steps[0].speed).toBeCloseTo(DIG_FIRST_SPEED);
    for (let i = 1; i < steps.length; i++) {
      expect(steps[i].targetWidth).toBeLessThan(steps[i - 1].targetWidth);
      expect(steps[i].speed).toBeGreaterThan(steps[i - 1].speed);
    }
  });

  it('keeps every target inside the bar and away from the left end', () => {
    for (let seed = 0; seed < 200; seed++) {
      for (const step of newDig('legendary', seed).steps) {
        expect(step.targetStart).toBeGreaterThanOrEqual(DIG_TARGET_MIN_START);
        expect(step.targetStart + step.targetWidth).toBeLessThanOrEqual(1);
      }
    }
  });

  it('is the same for the same seed', () => {
    expect(newDig('rare', 7)).toEqual(newDig('rare', 7));
  });

  it('gets its gear from digTools, which upgrades can change', () => {
    expect(digTools(createNewGame())).toEqual(tools);
    const easy = createDig(
      'common',
      { targetWidthMultiplier: 1.5, speedMultiplier: 0.5 },
      createRng(1),
    );
    expect(easy.steps[0].targetWidth).toBeCloseTo(DIG_FIRST_TARGET_WIDTH * 1.5);
    expect(easy.steps[0].speed).toBeCloseTo(DIG_FIRST_SPEED * 0.5);
  });
});

describe('cursor', () => {
  it('moves at the step speed from the left end', () => {
    const step = { targetStart: 0.5, targetWidth: 0.2, speed: 0.5 };
    expect(cursorPosition(step, 0)).toBe(0);
    expect(cursorPosition(step, 1000)).toBe(0.5);
    expect(cursorPosition(step, 2000)).toBe(1);
  });

  it('is on target only inside the zone', () => {
    const step = { targetStart: 0.5, targetWidth: 0.2, speed: 0.5 };
    expect(isOnTarget(step, 0.49)).toBe(false);
    expect(isOnTarget(step, 0.5)).toBe(true);
    expect(isOnTarget(step, 0.7)).toBe(true);
    expect(isOnTarget(step, 0.71)).toBe(false);
  });
});

describe('hits and misses', () => {
  it('finds the item at 100 when every step is a hit', () => {
    const dig = newDig('common');
    for (let i = 0; i < 3; i++)
      expect(resolveStep(dig, centre(dig))).toBe(true);
    expect(dig.status).toBe('found');
    expect(digResult(dig)).toEqual({ condition: 100, abandoned: false });
  });

  it('damages the item on one miss, more on two', () => {
    const one = newDig('common');
    resolveStep(one, 0); // pressed at the left end: miss
    resolveStep(one, centre(one));
    resolveStep(one, centre(one));
    expect(digResult(one)).toEqual({ condition: 65, abandoned: false });

    const two = newDig('common');
    resolveStep(two, null); // cursor ran off the end: miss
    resolveStep(two, 0);
    resolveStep(two, centre(two));
    expect(digResult(two)).toEqual({ condition: 30, abandoned: false });
  });

  it('breaks the item on the third miss, at once', () => {
    expect(MISSES_TO_BREAK).toBe(3);
    const dig = newDig('legendary');
    resolveStep(dig, 0);
    resolveStep(dig, 0);
    expect(dig.status).toBe('digging');
    resolveStep(dig, 0);
    expect(dig.status).toBe('broken');
    expect(currentStep(dig)).toBeNull();
    expect(digResult(dig)).toEqual({ condition: 0, abandoned: false });
  });

  it('ignores presses after the dig is over', () => {
    const dig = newDig('common');
    for (let i = 0; i < 3; i++) resolveStep(dig, centre(dig));
    expect(resolveStep(dig, 0)).toBe(false);
    expect(dig.misses).toBe(0);
  });
});

describe('abandoning', () => {
  it('gives up the dig', () => {
    const dig = newDig('rare');
    resolveStep(dig, centre(dig));
    abandon(dig);
    expect(dig.status).toBe('abandoned');
    expect(digResult(dig).abandoned).toBe(true);
  });

  it('counts a dig closed before it finished as abandoned', () => {
    expect(digResult(newDig()).abandoned).toBe(true);
  });
});

describe('timing (simulated player)', () => {
  /** Seconds for a player who presses at the centre of every target. */
  function perfectSeconds(rarity: Rarity): number {
    let total = 0;
    const n = 200;
    for (let seed = 0; seed < n; seed++) {
      const dig = newDig(rarity, seed);
      for (const step of dig.steps) {
        const at = step.targetStart + step.targetWidth / 2;
        total += (at / step.speed) * 1000 + DIG_STEP_PAUSE_MS;
        resolveStep(dig, at);
      }
    }
    return total / n / 1000;
  }

  it('a dig takes roughly 4-10 s, longer for rarer items', () => {
    const times = RARITIES.map(perfectSeconds);
    console.info(times.map((t, i) => `${RARITIES[i]} ${t.toFixed(1)} s`));
    expect(times[0]).toBeGreaterThanOrEqual(3.5);
    expect(times[4]).toBeLessThanOrEqual(12);
    for (let i = 1; i < times.length; i++) {
      expect(times[i]).toBeGreaterThan(times[i - 1]);
    }
  });
});
