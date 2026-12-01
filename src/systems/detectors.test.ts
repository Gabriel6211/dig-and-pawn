import { describe, expect, it } from 'vitest';
import { DETECTORS, STARTING_DETECTOR_ID } from '../data/detectors';
import {
  buyDetector,
  detectorBuyProblem,
  equipDetector,
  equippedDetector,
  readDetectors,
} from './detectors';
import { createNewGame } from './state';

describe('detector data', () => {
  it('has 3–5 models with unique ids, the free starter first', () => {
    expect(DETECTORS.length).toBeGreaterThanOrEqual(3);
    expect(DETECTORS.length).toBeLessThanOrEqual(5);
    expect(new Set(DETECTORS.map((d) => d.id)).size).toBe(DETECTORS.length);
    expect(DETECTORS[0].id).toBe(STARTING_DETECTOR_ID);
    expect(DETECTORS[0].cost).toBe(0);
  });

  it('costs more for each model and has sane stats', () => {
    DETECTORS.forEach((d, i) => {
      if (i > 0) expect(d.cost).toBeGreaterThan(DETECTORS[i - 1].cost);
      expect(d.radiusPx).toBeGreaterThan(0);
      expect(d.maxDepthCm).toBeGreaterThan(0);
      expect(d.runSeconds).toBeGreaterThan(0);
    });
  });
});

describe('a new game', () => {
  it('owns and equips the starter', () => {
    const state = createNewGame();
    expect(state.ownedDetectorIds).toEqual([STARTING_DETECTOR_ID]);
    expect(equippedDetector(state).id).toBe(STARTING_DETECTOR_ID);
  });
});

describe('buyDetector', () => {
  it('takes the money, adds it and equips it', () => {
    const cost = DETECTORS.find((d) => d.id === 'deep')!.cost;
    const state = { ...createNewGame(), money: cost + 100 };
    expect(buyDetector(state, 'deep')).toBeNull();
    expect(state.money).toBe(100);
    expect(state.ownedDetectorIds).toContain('deep');
    expect(state.equippedDetectorId).toBe('deep');
  });

  it('says why it cannot, and changes nothing', () => {
    const state = { ...createNewGame(), money: 100 };
    expect(buyDetector(state, 'deep')).toBe('not-enough-money');
    expect(detectorBuyProblem(state, 'rusty')).toBe('owned');
    expect(detectorBuyProblem(state, 'nope')).toBe('unknown');
    expect(state.money).toBe(100);
    expect(state.ownedDetectorIds).toEqual([STARTING_DETECTOR_ID]);
  });
});

describe('equipDetector', () => {
  it('equips an owned detector only', () => {
    const state = createNewGame();
    expect(equipDetector(state, 'pro')).toBe(false);
    expect(state.equippedDetectorId).toBe(STARTING_DETECTOR_ID);
    state.ownedDetectorIds.push('pro');
    expect(equipDetector(state, 'pro')).toBe(true);
    expect(equippedDetector(state).id).toBe('pro');
  });

  it('falls back to the starter for an unknown equipped id', () => {
    const state = { ...createNewGame(), equippedDetectorId: 'gone' };
    expect(equippedDetector(state).id).toBe(STARTING_DETECTOR_ID);
  });
});

describe('readDetectors', () => {
  it('always owns the starter and keeps known models once', () => {
    expect(readDetectors(['wide', 'wide', 'x'], 'wide')).toEqual({
      ownedDetectorIds: ['rusty', 'wide'],
      equippedDetectorId: 'wide',
    });
  });
});
