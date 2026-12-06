import { describe, expect, it } from 'vitest';
import {
  DIG_FIRST_SPEED,
  DIG_FIRST_TARGET_WIDTH,
  DIG_MIN_REACTION_DISTANCE,
  DIG_PRESS_GRACE_MS,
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
  wasOnTarget,
  type Dig,
} from './dig';
import { createRng } from './rng';
import { createNewGame } from './state';

const tools = { targetWidthMultiplier: 1, speedMultiplier: 1 };
const newDig = (rarity: Rarity = 'common', seed = 1) =>
  createDig(rarity, tools, createRng(seed));

/** Moves the cursor in 10 ms frames until it's inside the target. Returns ms taken. */
function waitForTarget(dig: Dig): number {
  let ms = 0;
  while (!isOnTarget(dig)) {
    advance(dig, 10);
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
    // Harder ground (P4) moves the cursor faster.
    expect(digTools(createNewGame(), 1.3).speedMultiplier).toBe(1.3);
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
  it('moves at the step speed, always the same way round', () => {
    const dig = newDig();
    advance(dig, 1000);
    expect(dig.cursor).toBeCloseTo(DIG_FIRST_SPEED);
    dig.cursor = 0.9;
    advance(dig, (0.2 / DIG_FIRST_SPEED) * 1000); // 0.2 of travel: past the top to 0.1
    expect(dig.cursor).toBeCloseTo(0.1);
  });

  it('measures travel to a zone, round past the top', () => {
    expect(travelTo(0.2, 0.5, 0.6)).toBeCloseTo(0.3);
    expect(travelTo(0.7, 0.5, 0.6)).toBeCloseTo(0.3 + 0.5); // round the top to 0.5
    expect(travelTo(0.55, 0.5, 0.6)).toBe(0);
  });

  it('always places a new target far enough ahead to react', () => {
    for (let seed = 0; seed < 200; seed++) {
      const rng = createRng(seed);
      const dig = createDig('legendary', tools, rng);
      while (dig.status === 'digging') {
        const width = currentStep(dig)!.targetWidth;
        const travel = travelTo(
          dig.cursor,
          dig.targetStart,
          dig.targetStart + width,
        );
        expect(travel).toBeGreaterThanOrEqual(DIG_MIN_REACTION_DISTANCE);
        expect(dig.targetStart + width).toBeLessThanOrEqual(1);
        waitForTarget(dig);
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
      waitForTarget(dig);
      expect(press(dig, rng)).toBe('hit');
    }
    expect(dig.status).toBe('found');
    expect(digResult(dig)).toEqual({
      condition: 100,
      abandoned: false,
      perfect: true,
    });
  });

  it('starts the next step at once, without moving the cursor back', () => {
    const rng = createRng(3);
    const dig = createDig('common', tools, rng);
    waitForTarget(dig);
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
    waitForTarget(dig);
    press(dig, rng);
    expect(digResult(dig)).toEqual({
      condition: 30,
      abandoned: false,
      perfect: false,
    });
  });

  it('letting the cursor pass through the target costs nothing', () => {
    const rng = createRng(3);
    const dig = createDig('common', tools, rng);
    for (let ms = 0; ms < 10_000; ms += 10) advance(dig, 10); // many sweeps over the target
    expect(dig.current).toBe(0);
    expect(dig.misses).toBe(0);
    expect(dig.condition).toBe(100);
    expect(dig.status).toBe('digging');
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
    expect(digResult(dig)).toEqual({
      condition: 0,
      abandoned: false,
      perfect: false,
    });
    expect(press(dig, rng)).toBeNull();
  });
});

describe('grace window', () => {
  /** A common dig with its zone at 0.4–0.6 and the cursor at `cursor`. */
  function digAt(cursor: number, stepMs = 1000): Dig {
    const dig = newDig();
    dig.targetStart = 0.4;
    dig.cursor = cursor;
    dig.stepMs = stepMs;
    return dig;
  }
  // The first step moves DIG_FIRST_SPEED bar widths per second.
  const graceDistance = DIG_FIRST_SPEED * (DIG_PRESS_GRACE_MS / 1000);

  it('counts a press just after the cursor left the zone as a hit', () => {
    const dig = digAt(0.6 + graceDistance * 0.9);
    expect(isOnTarget(dig)).toBe(false);
    expect(press(dig, createRng(1))).toBe('hit');
  });

  it('still misses once the cursor is further past the zone', () => {
    const dig = digAt(0.6 + graceDistance * 1.1);
    expect(press(dig, createRng(1))).toBe('miss');
  });

  it('only looks back, never ahead: a press just before the zone misses', () => {
    const dig = digAt(0.4 - graceDistance * 0.5);
    expect(press(dig, createRng(1))).toBe('miss');
  });

  it('follows the cursor back past the top of the dial', () => {
    // The zone ends at the top; the cursor has just wrapped round to 0.01.
    const dig = digAt(0.01);
    dig.targetStart = 1 - DIG_FIRST_TARGET_WIDTH;
    expect(wasOnTarget(dig, DIG_PRESS_GRACE_MS)).toBe(true);
    // A zone further back than the grace window reaches is a miss.
    dig.targetStart = 0.5;
    expect(wasOnTarget(dig, DIG_PRESS_GRACE_MS)).toBe(false);
  });

  it('never reaches back into the previous step', () => {
    const dig = digAt(0.6 + graceDistance * 0.5, 0);
    expect(press(dig, createRng(1))).toBe('miss');
  });

  it('restarts the step clock on every new step', () => {
    const rng = createRng(3);
    const dig = createDig('common', tools, rng);
    advance(dig, 300);
    expect(dig.stepMs).toBe(300);
    press(dig, rng);
    expect(dig.stepMs).toBe(0);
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
        total += waitForTarget(dig);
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
