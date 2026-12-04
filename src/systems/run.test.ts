import { describe, expect, it } from 'vitest';
import { formatTime, moveDirection, runDurationMs, timeIsUp } from './run';
import { createNewGame } from './state';

describe('runDurationMs', () => {
  it('is 60 s for a new game', () => {
    expect(runDurationMs(createNewGame())).toBe(60_000);
  });

  it("uses the equipped detector's battery plus Fresh Batteries", () => {
    const state = createNewGame();
    state.ownedDetectorIds.push('pro');
    state.equippedDetectorId = 'pro';
    expect(runDurationMs(state)).toBe(90_000);
    state.purchasedUpgradeIds = ['battery-1'];
    expect(runDurationMs(state)).toBe(105_000);
  });
});

describe('timeIsUp', () => {
  it('ends the run when the time runs out', () => {
    expect(timeIsUp(1, false)).toBe(false);
    expect(timeIsUp(0, false)).toBe(true);
    expect(timeIsUp(-5, false)).toBe(true);
  });

  it('waits for a dig that is still going', () => {
    expect(timeIsUp(0, true)).toBe(false);
    expect(timeIsUp(-60_000, true)).toBe(false);
  });
});

describe('formatTime', () => {
  it('shows minutes and two-digit seconds', () => {
    expect(formatTime(60_000)).toBe('1:00');
    expect(formatTime(75_000)).toBe('1:15');
    expect(formatTime(9_000)).toBe('0:09');
  });

  it('rounds up, so 0:00 only shows when time is up', () => {
    expect(formatTime(59_001)).toBe('1:00');
    expect(formatTime(1)).toBe('0:01');
    expect(formatTime(0)).toBe('0:00');
  });

  it('never shows negative time', () => {
    expect(formatTime(-500)).toBe('0:00');
  });
});

describe('moveDirection', () => {
  it('is zero with no keys, or with opposite keys held', () => {
    expect(moveDirection(false, false, false, false)).toEqual({ x: 0, y: 0 });
    expect(moveDirection(true, true, true, true)).toEqual({ x: 0, y: 0 });
  });

  it('points straight along one axis', () => {
    expect(moveDirection(true, false, false, false)).toEqual({ x: -1, y: 0 });
    expect(moveDirection(false, false, false, true)).toEqual({ x: 0, y: 1 });
  });

  it('has length 1 on diagonals, so they are not faster', () => {
    const d = moveDirection(false, true, true, false);
    expect(d.x).toBeGreaterThan(0);
    expect(d.y).toBeLessThan(0);
    expect(Math.hypot(d.x, d.y)).toBeCloseTo(1);
  });
});
