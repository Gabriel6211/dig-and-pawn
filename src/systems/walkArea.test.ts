import { describe, expect, it } from 'vitest';
import {
  DIG_RANGE_PX,
  TARGET_SOLID_PADDING_PX,
  TARGET_START_CLEAR_PX,
} from '../data/balance';
import { DETECTORS } from '../data/detectors';
import { LOCATIONS } from '../data/locations';
import { HUD_BAND_HEIGHT } from '../ui/hud';
import {
  detectorStats,
  readDetector,
  spawnTargets,
  type Point,
  type Rect,
} from './detector';
import { addFirstFind } from './onboarding';
import { createRng } from './rng';
import { createNewGame } from './state';
import {
  readRunMap,
  spawnAreaFor,
  type RunMap,
  type TiledMap,
} from './tiledMap';
import {
  clipSpawnArea,
  feetBox,
  feetRange,
  intersect,
  PLAYER_SHAPE,
  walkBounds,
} from './walkArea';

/** The same gap RunScene keeps at the screen edges. */
const EDGE_GAP = 8;

const inside = (r: Rect, p: Point) =>
  p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;

describe('walkBounds', () => {
  const bounds = walkBounds(1000, 800, 64, 8);

  it('keeps the whole character below the top band', () => {
    // The highest the feet can stand, then the head is above that.
    const range = feetRange(bounds);
    expect(range.y - PLAYER_SHAPE.height).toBe(64 + 8);
  });

  it('keeps the character off the side and bottom edges', () => {
    const range = feetRange(bounds);
    expect(range.x - PLAYER_SHAPE.halfWidth).toBe(8);
    expect(1000 - (range.x + range.width) - PLAYER_SHAPE.halfWidth).toBe(8);
    expect(800 - (range.y + range.height)).toBe(8);
  });
});

describe('clipSpawnArea', () => {
  const spawn = {
    areas: [
      { x: 0, y: 0, width: 100, height: 100 },
      { x: 500, y: 500, width: 50, height: 50 },
    ],
    blocked: [],
    keepClear: { x: 0, y: 0 },
    keepClearRadius: 0,
  };

  it('cuts areas to the range and drops the ones outside it', () => {
    const range = { x: 50, y: 20, width: 200, height: 200 };
    expect(clipSpawnArea(spawn, range).areas).toEqual([
      { x: 50, y: 20, width: 50, height: 80 },
    ]);
  });

  it('intersect is null when rectangles only touch', () => {
    expect(
      intersect(
        { x: 0, y: 0, width: 10, height: 10 },
        { x: 10, y: 0, width: 10, height: 10 },
      ),
    ).toBeNull();
  });
});

// The real maps, read at test time by Vite as text.
const maps = import.meta.glob<string>('../../public/assets/maps/*.tmj', {
  eager: true,
  query: '?raw',
  import: 'default',
});

/** Grid step for the walk search, in pixels. */
const STEP = 8;

/**
 * Every spot (on an 8 px grid) the player can walk to from the start: inside
 * the walk bounds, feet not overlapping anything solid, reached step by step.
 * Catches targets in pockets fenced off by rocks, trenches or water, too.
 */
function reachableSpots(map: RunMap, range: Rect): Point[] {
  const columns = Math.floor(range.width / STEP) + 1;
  const rows = Math.floor(range.height / STEP) + 1;
  const spot = (c: number, r: number): Point => ({
    x: range.x + c * STEP,
    y: range.y + r * STEP,
  });
  const free = (c: number, r: number) =>
    !map.collision.some((wall) => intersect(feetBox(spot(c, r)), wall));

  const c0 = Math.round((map.playerStart.x - range.x) / STEP);
  const r0 = Math.round((map.playerStart.y - range.y) / STEP);
  const seen = new Uint8Array(columns * rows);
  const queue = [[c0, r0]];
  seen[r0 * columns + c0] = 1;
  const found: Point[] = [];
  while (queue.length > 0) {
    const [c, r] = queue.pop()!;
    found.push(spot(c, r));
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= columns || nr >= rows) continue;
      if (seen[nr * columns + nc] || !free(nc, nr)) continue;
      seen[nr * columns + nc] = 1;
      queue.push([nc, nr]);
    }
  }
  return found;
}

describe.each(LOCATIONS)(
  'on the $id map, every buried target can be dug',
  (location) => {
    const map = readRunMap(
      JSON.parse(
        maps[`../../public/assets/maps/${location.id}.tmj`] ?? '{}',
      ) as TiledMap,
    );
    const range = feetRange(
      walkBounds(map.width, map.height, HUD_BAND_HEIGHT, EDGE_GAP),
    );
    const area = clipSpawnArea(
      spawnAreaFor(map, TARGET_SOLID_PADDING_PX, TARGET_START_CLEAR_PX),
      range,
    );

    it('starts the player inside the walk bounds', () => {
      expect(inside(range, map.playerStart)).toBe(true);
    });

    it('buries targets only where the player can walk, within dig range', () => {
      const spots = reachableSpots(map, range);
      for (let seed = 0; seed < 50; seed++) {
        const targets = spawnTargets(
          location,
          area,
          {},
          DETECTORS[0],
          createRng(seed),
        );
        expect(targets).toHaveLength(location.targetCount);
        for (const t of targets) {
          expect(inside(range, t), `seed ${seed}: off the walk area`).toBe(
            true,
          );
          const diggable = spots.some(
            (s) => Math.hypot(s.x - t.x, s.y - t.y) <= DIG_RANGE_PX,
          );
          expect(diggable, `seed ${seed}: can't reach ${t.x},${t.y}`).toBe(
            true,
          );
        }
      }
    });

    // R2: "Something is buried here!" must be true with the first detector.
    it('buries the first find where the starting detector can dig it', () => {
      const spots = reachableSpots(map, range);
      const detector = detectorStats(createNewGame());
      for (let seed = 0; seed < 300; seed++) {
        const rng = createRng(seed);
        const { targets, find } = addFirstFind(
          spawnTargets(location, area, {}, detector, rng),
          location,
          area,
          rng,
        );
        if (!find) throw new Error(`seed ${seed}: no spot`);
        expect(find.depthCm).toBeLessThanOrEqual(detector.maxDepthCm);
        const heard = readDetector(map.playerStart, targets, detector);
        expect(heard.target, `seed ${seed}: silent at the start`).toBe(find);
        const diggable = spots.some((spot) => {
          if (Math.hypot(spot.x - find.x, spot.y - find.y) > DIG_RANGE_PX) {
            return false;
          }
          const { target, canDig } = readDetector(spot, targets, detector);
          return canDig && target === find;
        });
        expect(diggable, `seed ${seed}: can't dig it`).toBe(true);
      }
    });
  },
);
