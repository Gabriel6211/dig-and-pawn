import { describe, expect, it } from 'vitest';
import { DETECTORS } from '../data/detectors';
import {
  DIG_RANGE_PX,
  TARGET_ID_MIN_SIGNAL,
  TARGET_DEPTH_CM,
  TARGET_EDGE_MARGIN_PX,
  TARGET_MIN_SPACING_PX,
} from '../data/balance';
import { ITEMS } from '../data/items';
import { LOCATIONS } from '../data/locations';
import {
  beepIntervalMs,
  beepPitchHz,
  detectorStats,
  readDetector,
  rollDepth,
  signalStrength,
  spawnTargets,
  targetIdGuess,
  type SpawnArea,
  type Target,
} from './detector';
import { createRng } from './rng';
import { createNewGame } from './state';

const beach = LOCATIONS[0];
const detector = {
  radiusPx: 100,
  maxDepthCm: 30,
  discrimination: false,
  targetId: false,
};
const starter = DETECTORS[0];
const area: SpawnArea = {
  width: 1920,
  height: 1080,
  blocked: [{ x: 0, y: 900, width: 1920, height: 180 }],
  keepClear: { x: 960, y: 540 },
  keepClearRadius: 120,
};

const target = (x: number, y: number, depthCm: number, id = 0): Target => ({
  id,
  x,
  y,
  depthCm,
  item: ITEMS[0],
});

describe('detectorStats', () => {
  it("starts with the starter detector's radius and depth, no features", () => {
    expect(detectorStats(createNewGame())).toEqual({
      radiusPx: starter.radiusPx,
      maxDepthCm: starter.maxDepthCm,
      discrimination: false,
      targetId: false,
    });
  });

  it('uses the equipped model, with Deeper Coil on top', () => {
    const state = createNewGame();
    state.ownedDetectorIds.push('deep');
    state.equippedDetectorId = 'deep';
    state.purchasedUpgradeIds = ['coil-1'];
    expect(detectorStats(state)).toEqual({
      radiusPx: 144,
      maxDepthCm: 60,
      discrimination: false,
      targetId: true,
    });
  });
});

describe('spawnTargets', () => {
  const targets = spawnTargets(beach, area, {}, createRng(42));

  it("spawns the location's target count", () => {
    expect(targets).toHaveLength(beach.targetCount);
  });

  it('is the same for the same seed', () => {
    expect(spawnTargets(beach, area, {}, createRng(42))).toEqual(targets);
  });

  it('keeps out of blocked areas and away from the start', () => {
    for (const t of targets) {
      expect(t.y).toBeLessThan(900);
      expect(Math.hypot(t.x - 960, t.y - 540)).toBeGreaterThanOrEqual(120);
    }
  });

  it('keeps targets apart and away from the edges, for many seeds', () => {
    for (let seed = 0; seed < 200; seed++) {
      const spawned = spawnTargets(beach, area, {}, createRng(seed));
      expect(spawned).toHaveLength(beach.targetCount);
      for (const t of spawned) {
        expect(t.x).toBeGreaterThanOrEqual(TARGET_EDGE_MARGIN_PX);
        expect(t.x).toBeLessThanOrEqual(area.width - TARGET_EDGE_MARGIN_PX);
        expect(t.y).toBeGreaterThanOrEqual(TARGET_EDGE_MARGIN_PX);
      }
      for (const a of spawned) {
        for (const b of spawned) {
          if (a === b) continue;
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(
            TARGET_MIN_SPACING_PX,
          );
        }
      }
    }
  });

  it('keeps targets further apart than the detector radius', () => {
    for (const model of DETECTORS) {
      expect(TARGET_MIN_SPACING_PX).toBeGreaterThan(model.radiusPx);
    }
    for (const a of targets) {
      for (const b of targets) {
        if (a === b) continue;
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(
          TARGET_MIN_SPACING_PX,
        );
      }
    }
  });

  it('gives each target a Beach item', () => {
    for (const t of targets) {
      expect(beach.lootTable.itemIds).toContain(t.item.id);
    }
  });

  it('returns fewer targets instead of hanging when there is no room', () => {
    // Room for only a few targets 128 px apart.
    const small = { ...area, blocked: [], width: 320, height: 320 };
    const spawned = spawnTargets(beach, small, {}, createRng(1));
    expect(spawned.length).toBeGreaterThan(0);
    expect(spawned.length).toBeLessThan(beach.targetCount);
    // Smaller than the edge margins: no room at all.
    const tiny = { ...area, width: 60, height: 60, keepClearRadius: 0 };
    expect(spawnTargets(beach, tiny, {}, createRng(1))).toEqual([]);
  });
});

describe('rollDepth', () => {
  it('stays in range and is mostly shallow', () => {
    const rng = createRng(7);
    const depths = Array.from({ length: 10_000 }, () => rollDepth(rng));
    expect(Math.min(...depths)).toBeGreaterThanOrEqual(TARGET_DEPTH_CM[0]);
    expect(Math.max(...depths)).toBeLessThanOrEqual(TARGET_DEPTH_CM[1]);
    const reachable = depths.filter((d) => d <= starter.maxDepthCm);
    // About 70% within the starting detector's reach, so upgrades matter.
    expect(reachable.length / depths.length).toBeGreaterThan(0.6);
    expect(reachable.length / depths.length).toBeLessThan(0.8);
  });
});

describe('signalStrength', () => {
  it('is 1 right on top of a surface target', () => {
    expect(signalStrength(0, 0, detector)).toBe(1);
  });

  it('falls with distance and is 0 at the radius', () => {
    expect(signalStrength(50, 0, detector)).toBeCloseTo(0.5);
    expect(signalStrength(100, 0, detector)).toBe(0);
    expect(signalStrength(150, 0, detector)).toBe(0);
  });

  it('is weaker for deeper targets: a lower peak is harder to pinpoint', () => {
    const shallow = signalStrength(0, 5, detector);
    const deep = signalStrength(0, 30, detector);
    expect(deep).toBeCloseTo(0.25);
    expect(deep).toBeLessThan(shallow);
    // Walking 20 px towards a deep target changes the signal much less.
    const shallowStep =
      signalStrength(0, 5, detector) - signalStrength(20, 5, detector);
    const deepStep =
      signalStrength(0, 30, detector) - signalStrength(20, 30, detector);
    expect(deepStep).toBeLessThan(shallowStep / 2);
  });

  it('is 0 for targets deeper than max depth', () => {
    expect(signalStrength(0, 31, detector)).toBe(0);
  });

  it('a deeper detector reveals deeper targets', () => {
    const better = { ...detector, maxDepthCm: 40 };
    expect(signalStrength(0, 35, detector)).toBe(0);
    expect(signalStrength(0, 35, better)).toBeGreaterThan(0);
  });
});

describe('readDetector', () => {
  it('reads nothing with no target in range', () => {
    const reading = readDetector(
      { x: 0, y: 0 },
      [target(500, 500, 5)],
      detector,
    );
    expect(reading).toEqual({ strength: 0, target: null, canDig: false });
  });

  it('follows the strongest target, not the nearest', () => {
    const near = target(10, 0, 30, 1); // close but deep
    const far = target(40, 0, 2, 2); // further but shallow
    const reading = readDetector({ x: 0, y: 0 }, [near, far], detector);
    expect(reading.target?.id).toBe(2);
  });

  it(`allows digging within ${DIG_RANGE_PX} px`, () => {
    const t = target(100, 100, 20);
    const at = (x: number) => readDetector({ x, y: 100 }, [t], detector);
    expect(at(100 + DIG_RANGE_PX).canDig).toBe(true);
    expect(at(101 + DIG_RANGE_PX).canDig).toBe(false);
  });

  it('never offers to dig a target the detector cannot sense', () => {
    const reading = readDetector({ x: 0, y: 0 }, [target(0, 0, 50)], detector);
    expect(reading.canDig).toBe(false);
  });
});

describe('beeps', () => {
  it('get faster and higher as the signal grows', () => {
    expect(beepIntervalMs(0)).toBe(1000);
    expect(beepIntervalMs(1)).toBe(100);
    expect(beepIntervalMs(0.8)).toBeLessThan(beepIntervalMs(0.3));
    expect(beepPitchHz(0)).toBe(300);
    expect(beepPitchHz(1)).toBe(1200);
    expect(beepPitchHz(0.8)).toBeGreaterThan(beepPitchHz(0.3));
  });
});

describe('discrimination', () => {
  const junk = ITEMS.find((item) => item.junk)!;
  const ring = ITEMS.find((item) => !item.junk)!;
  const junkTarget: Target = { id: 1, x: 0, y: 0, depthCm: 5, item: junk };
  const ringTarget: Target = { id: 2, x: 60, y: 0, depthCm: 5, item: ring };

  it('hears junk without it', () => {
    const reading = readDetector({ x: 0, y: 0 }, [junkTarget], detector);
    expect(reading.target).toBe(junkTarget);
    expect(reading.canDig).toBe(true);
  });

  it('gives junk no signal with it, but still hears good targets', () => {
    const disc = { ...detector, discrimination: true };
    expect(readDetector({ x: 0, y: 0 }, [junkTarget], disc)).toEqual({
      strength: 0,
      target: null,
      canDig: false,
    });
    // Standing on the junk, the ring 60 px away is what beeps.
    const reading = readDetector(
      { x: 0, y: 0 },
      [junkTarget, ringTarget],
      disc,
    );
    expect(reading.target).toBe(ringTarget);
  });
});

describe('targetIdGuess', () => {
  const gold = ITEMS.find((item) => item.material === 'gold')!;
  const reading = (strength: number) => ({
    strength,
    target: { id: 0, x: 0, y: 0, depthCm: 5, item: gold },
    canDig: false,
  });
  const withId = { targetId: true };

  it('says nothing without target ID or without a target', () => {
    expect(targetIdGuess(reading(1), { targetId: false })).toBeNull();
    expect(
      targetIdGuess({ strength: 0, target: null, canDig: false }, withId),
    ).toBeNull();
  });

  it('is unsure while the signal is weak, then names the metal', () => {
    expect(targetIdGuess(reading(TARGET_ID_MIN_SIGNAL - 0.01), withId)).toBe(
      '?',
    );
    expect(targetIdGuess(reading(TARGET_ID_MIN_SIGNAL), withId)).toBe('gold');
  });
});
