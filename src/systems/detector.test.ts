import { describe, expect, it } from 'vitest';
import { DETECTORS } from '../data/detectors';
import {
  DIG_RANGE_PX,
  TARGET_ID_MIN_SIGNAL,
  TARGET_DEPTH_CM,
  TARGET_MIN_SPACING_PX,
  TARGET_TRAIL_STEP_PX,
} from '../data/balance';
import { ITEMS } from '../data/items';
import { LOCATIONS } from '../data/locations';
import {
  beepIntervalMs,
  canHear,
  beepPitchHz,
  detectorStats,
  readDetector,
  rollDepths,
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
// Two spawn areas side by side, the sea along the bottom of the right one.
const areas = [
  { x: 64, y: 64, width: 1000, height: 952 },
  { x: 1064, y: 64, width: 1592, height: 952 },
];
const area: SpawnArea = {
  areas,
  blocked: [{ x: 0, y: 900, width: 2720, height: 180 }],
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
  const targets = spawnTargets(beach, area, {}, detector, createRng(42));

  it("spawns the location's target count", () => {
    expect(targets).toHaveLength(beach.targetCount);
  });

  it('is the same for the same seed', () => {
    expect(spawnTargets(beach, area, {}, detector, createRng(42))).toEqual(
      targets,
    );
  });

  it('keeps out of blocked areas and away from the start', () => {
    for (const t of targets) {
      expect(t.y).toBeLessThan(900);
      expect(Math.hypot(t.x - 960, t.y - 540)).toBeGreaterThanOrEqual(120);
    }
  });

  it('keeps targets apart and inside the spawn areas, for many seeds', () => {
    const insideAnArea = (t: Target) =>
      areas.some(
        (r) =>
          t.x >= r.x &&
          t.x < r.x + r.width &&
          t.y >= r.y &&
          t.y < r.y + r.height,
      );
    for (let seed = 0; seed < 200; seed++) {
      const spawned = spawnTargets(beach, area, {}, detector, createRng(seed));
      expect(spawned).toHaveLength(beach.targetCount);
      for (const t of spawned) expect(insideAnArea(t)).toBe(true);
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

  it('spreads what the detector hears: far fewer big gaps than at random', () => {
    // From many points of the area, how far is the nearest target you'd hear?
    const farthestGap = (spawned: readonly Target[]) => {
      const heard = spawned.filter((t) => canHear(t, starter));
      let gap = 0;
      for (let x = 100; x < 2600; x += 100) {
        for (let y = 100; y < 880; y += 100) {
          const near = Math.min(
            ...heard.map((t) => Math.hypot(t.x - x, t.y - y)),
          );
          gap = Math.max(gap, near);
        }
      }
      return gap;
    };
    // A detector that hears nothing buries every target at random.
    const deaf = { maxDepthCm: 0, discrimination: false };
    let spread = 0;
    let random = 0;
    for (let seed = 0; seed < 100; seed++) {
      spread += farthestGap(
        spawnTargets(beach, area, {}, starter, createRng(seed)),
      );
      random += farthestGap(
        spawnTargets(beach, area, {}, deaf, createRng(seed)),
      );
    }
    expect(spread).toBeLessThan(random * 0.9);
  });

  it('buries a target it can hear near the start, for every detector', () => {
    for (const model of DETECTORS) {
      for (let seed = 0; seed < 100; seed++) {
        const near = spawnTargets(beach, area, {}, model, createRng(seed)).some(
          (t) =>
            canHear(t, model) &&
            Math.hypot(t.x - 960, t.y - 540) < TARGET_TRAIL_STEP_PX + 60,
        );
        expect(near, `${model.id} seed ${seed}`).toBe(true);
      }
    }
  });

  it('gives each target a Beach item', () => {
    for (const t of targets) {
      expect(beach.lootTable.itemIds).toContain(t.item.id);
    }
  });

  it('returns fewer targets instead of hanging when there is no room', () => {
    // Room for only a few targets TARGET_MIN_SPACING_PX apart.
    const small: SpawnArea = {
      ...area,
      areas: [{ x: 0, y: 0, width: 400, height: 400 }],
      blocked: [],
      keepClearRadius: 0,
    };
    const spawned = spawnTargets(beach, small, {}, detector, createRng(1));
    expect(spawned.length).toBeGreaterThan(0);
    expect(spawned.length).toBeLessThan(beach.targetCount);
    // No spawn areas, or one that's fully blocked: no room at all.
    expect(
      spawnTargets(beach, { ...small, areas: [] }, {}, detector, createRng(1)),
    ).toEqual([]);
    const covered: SpawnArea = { ...small, blocked: small.areas };
    expect(spawnTargets(beach, covered, {}, detector, createRng(1))).toEqual(
      [],
    );
  });

  it('never buries a target outside the spawn areas, even next to them', () => {
    // A thin strip: every target must land inside it.
    const strip: SpawnArea = {
      areas: [{ x: 100, y: 500, width: 3000, height: 10 }],
      blocked: [],
      keepClear: { x: 0, y: 0 },
      keepClearRadius: 0,
    };
    for (const t of spawnTargets(beach, strip, {}, detector, createRng(3))) {
      expect(t.y).toBeGreaterThanOrEqual(500);
      expect(t.y).toBeLessThan(510);
    }
  });
});

describe('rollDepths', () => {
  it('stays in range and is mostly shallow', () => {
    const rng = createRng(7);
    const depths = rollDepths(10_000, rng);
    expect(Math.min(...depths)).toBeGreaterThanOrEqual(TARGET_DEPTH_CM[0]);
    expect(Math.max(...depths)).toBeLessThanOrEqual(TARGET_DEPTH_CM[1]);
    const reachable = depths.filter((d) => d <= starter.maxDepthCm);
    // About 70% within the starting detector's reach, so upgrades matter.
    expect(reachable.length / depths.length).toBeGreaterThan(0.6);
    expect(reachable.length / depths.length).toBeLessThan(0.8);
  });

  it('gives every run the same share of reachable targets', () => {
    const share = Math.sqrt(
      (starter.maxDepthCm + 0.5 - TARGET_DEPTH_CM[0]) /
        (TARGET_DEPTH_CM[1] - TARGET_DEPTH_CM[0]),
    );
    for (const { targetCount } of LOCATIONS) {
      for (let seed = 0; seed < 500; seed++) {
        const depths = rollDepths(targetCount, createRng(seed));
        expect(depths).toHaveLength(targetCount);
        const reachable = depths.filter((d) => d <= starter.maxDepthCm).length;
        // Within one target of the average: never a dud run.
        expect(Math.abs(reachable - share * targetCount)).toBeLessThan(1);
      }
    }
  });

  it('shuffles: the first target is not always the shallowest', () => {
    const shallowFirst = Array.from({ length: 200 }, (_, seed) =>
      rollDepths(15, createRng(seed)),
    ).filter((d) => d[0] === Math.min(...d));
    expect(shallowFirst.length).toBeLessThan(60);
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
