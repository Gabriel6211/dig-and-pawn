import { describe, expect, it } from 'vitest';
import {
  DIG_FIRST_SPEED,
  DIG_FIRST_TARGET_WIDTH,
  DIG_MIN_REACTION_DISTANCE,
} from '../data/balance';
import { RARITIES, type Rarity } from '../types/items';
import {
  abandon,
  advance,
  createDig,
  currentStep,
  digResult,
  digTools,
  isOnTarget,
  MISSES_TO_BREAK,
  press,
  travelTo,
  type Dig,
} from './dig';
import { createRng, type Rng } from './rng';
import { createNewGame } from './state';

const tools = { targetWidthMultiplier: 1, speedMultiplier: 1 };
const newDig = (rarity: Rarity = 'common', seed = 1) =>
  createDig(rarity, tools, createRng(seed));

/** Moves the cursor in 10 ms frames until it's inside the target. Returns ms taken. */
function waitForTarget(dig: Dig, rng: Rng): number {
  let ms = 0;
  while (!isOnTarget(dig)) {
    advance(dig, 10, rng);
    ms += 10;
    if (ms > 20_000) throw new Error('never reached the target');
  }
  return ms;
}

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
  it('moves at the step speed and bounces off the ends', () => {
    const rng = createRng(1);
    const dig = newDig();
    dig.targetStart = 0.9; // out of the way
    advance(dig, 1000, rng);
    expect(dig.cursor).toBeCloseTo(DIG_FIRST_SPEED);
    expect(dig.direction).toBe(1);
    dig.targetStart = 0; // out of the way again
    dig.cursor = 0.9;
    advance(dig, (0.2 / DIG_FIRST_SPEED) * 1000, rng); // 0.2 of travel: to the end and 0.1 back
    expect(dig.cursor).toBeCloseTo(0.9);
    expect(dig.direction).toBe(-1);
  });

  it('measures travel to a zone, bouncing off the ends', () => {
    expect(travelTo(0.2, 1, 0.5, 0.6)).toBeCloseTo(0.3);
    expect(travelTo(0.7, 1, 0.5, 0.6)).toBeCloseTo(0.3 + 0.4); // bounce, back to 0.6
    expect(travelTo(0.7, -1, 0.2, 0.3)).toBeCloseTo(0.4);
    expect(travelTo(0.1, -1, 0.2, 0.3)).toBeCloseTo(0.1 + 0.2);
    expect(travelTo(0.55, 1, 0.5, 0.6)).toBe(0);
  });

  it('always places a new target far enough ahead to react', () => {
    for (let seed = 0; seed < 200; seed++) {
      const rng = createRng(seed);
      const dig = createDig('legendary', tools, rng);
      while (dig.status === 'digging') {
        const width = currentStep(dig)!.targetWidth;
        const travel = travelTo(
          dig.cursor,
          dig.direction,
          dig.targetStart,
          dig.targetStart + width,
        );
        expect(travel).toBeGreaterThanOrEqual(DIG_MIN_REACTION_DISTANCE);
        expect(dig.targetStart + width).toBeLessThanOrEqual(1);
        waitForTarget(dig, rng);
        press(dig, rng);
      }
    }
  });
});

describe('hits and misses', () => {
  it('finds the item at 100 when every press is on target', () => {
    const rng = createRng(3);
    const dig = createDig('common', tools, rng);
    for (let i = 0; i < 3; i++) {
      waitForTarget(dig, rng);
      expect(press(dig, rng)).toBe('hit');
    }
    expect(dig.status).toBe('found');
    expect(digResult(dig)).toEqual({ condition: 100, abandoned: false });
  });

  it('starts the next step at once, without moving the cursor back', () => {
    const rng = createRng(3);
    const dig = createDig('common', tools, rng);
    waitForTarget(dig, rng);
    const at = dig.cursor;
    press(dig, rng);
    expect(dig.current).toBe(1);
    expect(dig.cursor).toBe(at);
  });

  it('a press off target is a miss: 65, then 30', () => {
    const rng = createRng(3);
    const dig = createDig('common', tools, rng);
    expect(press(dig, rng)).toBe('miss'); // the target is never under the cursor at first
    expect(dig.condition).toBe(65);
    expect(press(dig, rng)).toBe('miss');
    expect(dig.condition).toBe(30);
    waitForTarget(dig, rng);
    press(dig, rng);
    expect(digResult(dig)).toEqual({ condition: 30, abandoned: false });
  });

  it('letting the cursor pass through the target is a miss', () => {
    const rng = createRng(3);
    const dig = createDig('common', tools, rng);
    let outcome: 'miss' | null = null;
    for (let ms = 0; ms < 10_000 && !outcome; ms += 10) {
      outcome = advance(dig, 10, rng);
    }
    expect(outcome).toBe('miss');
    expect(dig.current).toBe(1);
    expect(dig.condition).toBe(65);
  });

  it('breaks the item on the third miss, at once', () => {
    expect(MISSES_TO_BREAK).toBe(3);
    const rng = createRng(3);
    const dig = createDig('legendary', tools, rng);
    press(dig, rng);
    press(dig, rng);
    expect(dig.status).toBe('digging');
    press(dig, rng);
    expect(dig.status).toBe('broken');
    expect(digResult(dig)).toEqual({ condition: 0, abandoned: false });
    expect(press(dig, rng)).toBeNull();
  });
});

describe('abandoning', () => {
  it('gives up the dig', () => {
    const dig = newDig('rare');
    abandon(dig);
    expect(dig.status).toBe('abandoned');
    expect(digResult(dig).abandoned).toBe(true);
  });

  it('counts a dig closed before it finished as abandoned', () => {
    expect(digResult(newDig()).abandoned).toBe(true);
  });
});

describe('timing (simulated player)', () => {
  /** Seconds for a player who presses as soon as the cursor reaches the target. */
  function seconds(rarity: Rarity): number {
    let total = 0;
    const n = 200;
    for (let seed = 0; seed < n; seed++) {
      const rng = createRng(seed);
      const dig = createDig(rarity, tools, rng);
      while (dig.status === 'digging') {
        total += waitForTarget(dig, rng);
        press(dig, rng);
      }
    }
    return total / n / 1000;
  }

  it('a dig takes a few seconds, longer for rarer items', () => {
    const times = RARITIES.map(seconds);
    console.info(times.map((t, i) => `${RARITIES[i]} ${t.toFixed(1)} s`));
    expect(times[0]).toBeGreaterThanOrEqual(2.5);
    expect(times[4]).toBeLessThanOrEqual(12);
    for (let i = 1; i < times.length; i++) {
      expect(times[i]).toBeGreaterThan(times[i - 1]);
    }
  });
});
