import { describe, expect, it } from 'vitest';
import {
  TARGET_EDGE_MARGIN_PX,
  TARGET_SOLID_PADDING_PX,
  TARGET_START_CLEAR_PX,
} from '../data/balance';
import { DETECTORS } from '../data/detectors';
import { LOCATIONS } from '../data/locations';
import { MAPS } from '../data/maps';
import { spawnTargets, type Rect } from './detector';
import { locationToday } from './dailyEvents';
import { createRng } from './rng';
import { createNewGame } from './state';
import {
  BACKGROUND_LAYER,
  readRunMap,
  spawnAreaFor,
  type TiledMap,
  type TiledObject,
} from './tiledMap';

// The real map files, read at test time by Vite as text.
const maps = import.meta.glob<string>('../../public/assets/maps/*.tmj', {
  eager: true,
  query: '?raw',
  import: 'default',
});
// The props atlases' frame lists (build.py).
const atlases = import.meta.glob<{ frames: Record<string, unknown> }>(
  '../../public/assets/maps/*-props.json',
  { eager: true, import: 'default' },
);

const rect = (id: number, name: string, x: number, y: number): TiledObject => ({
  id,
  name,
  x,
  y,
  width: 100,
  height: 50,
});

/** A small map with one of everything, for the unit tests. */
const tinyMap = (): TiledMap => ({
  width: 10,
  height: 5,
  tilewidth: 32,
  tileheight: 32,
  layers: [
    {
      name: 'collision',
      type: 'objectgroup',
      objects: [rect(1, 'rock', 0, 0)],
    },
    {
      name: 'spawns',
      type: 'objectgroup',
      objects: [
        rect(2, 'sand', 64, 64),
        {
          ...rect(3, 'player-start', 150, 40),
          point: true,
          width: 0,
          height: 0,
        },
      ],
    },
  ],
});

const inside = (r: Rect, x: number, y: number) =>
  x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height;

describe('readRunMap', () => {
  it('reads the size, collision, spawn areas and start, at 2x', () => {
    expect(readRunMap(tinyMap())).toEqual({
      scale: 2,
      width: 640,
      height: 320,
      collision: [{ x: 0, y: 0, width: 200, height: 100 }],
      spawnAreas: [{ x: 128, y: 128, width: 200, height: 100 }],
      playerStart: { x: 300, y: 80 },
      props: [],
    });
  });

  it('reads props, scaled, sorted ones by their base', () => {
    const map = tinyMap();
    map.layers.push({
      name: 'props',
      type: 'objectgroup',
      objects: [
        {
          ...rect(4, 'umbrella-0', 10, 20),
          properties: [{ name: 'base', type: 'int', value: 70 }],
        },
        {
          ...rect(5, 'palm-0', 30, 0),
          properties: [{ name: 'overhead', type: 'bool', value: true }],
        },
      ],
    });
    expect(readRunMap(map).props).toEqual([
      {
        frame: 'umbrella-0',
        x: 20,
        y: 40,
        width: 200,
        height: 100,
        baseY: 140,
        overhead: false,
      },
      {
        frame: 'palm-0',
        x: 60,
        y: 0,
        width: 200,
        height: 100,
        baseY: 0,
        overhead: true,
      },
    ]);

    map.layers[2].objects = [rect(6, 'boat', 0, 0)];
    expect(() => readRunMap(map)).toThrow(/base/);
  });

  it('says what is missing from a broken map', () => {
    const noStart = tinyMap();
    noStart.layers[1].objects = [rect(2, 'sand', 64, 64)];
    expect(() => readRunMap(noStart)).toThrow(/player-start/);

    const noSpawns = tinyMap();
    noSpawns.layers.pop();
    expect(() => readRunMap(noSpawns)).toThrow(/spawns/);

    const ellipse = tinyMap();
    ellipse.layers[0].objects = [{ ...rect(1, 'rock', 0, 0), ellipse: true }];
    expect(() => readRunMap(ellipse)).toThrow(/must be a rectangle/);
  });
});

describe('spawnAreaFor', () => {
  it('pads every solid rectangle and keeps the start clear', () => {
    const area = spawnAreaFor(readRunMap(tinyMap()), 10, 99);
    expect(area.blocked).toEqual([{ x: -10, y: -10, width: 220, height: 120 }]);
    expect(area.keepClear).toEqual({ x: 300, y: 80 });
    expect(area.keepClearRadius).toBe(99);
  });
});

it('every location has its own map', () => {
  for (const l of LOCATIONS) expect(MAPS[l.id], l.id).toBeDefined();
});

describe.each(LOCATIONS.map((l) => l.id))('the %s map', (id) => {
  const json = maps[`../../public/assets/maps/${id}.tmj`];
  it('exists', () => {
    expect(json, `${id}.tmj is missing`).toBeDefined();
  });
  const tiled = JSON.parse(json ?? '{}') as TiledMap;
  const map = readRunMap(tiled);

  it('is the picture itself, 16:9 and at least 3072 wide', () => {
    expect(tiled.layers.find((l) => l.type === 'imagelayer')).toMatchObject({
      name: BACKGROUND_LAYER,
      image: `${id}.webp`,
    });
    expect(map.width).toBeGreaterThanOrEqual(3072);
    expect(map.width / map.height).toBeCloseTo(16 / 9);
  });

  it('keeps spawn areas inside the map, away from the edges', () => {
    const m = TARGET_EDGE_MARGIN_PX;
    for (const r of map.spawnAreas) {
      expect(r.x).toBeGreaterThanOrEqual(m);
      expect(r.y).toBeGreaterThanOrEqual(m);
      expect(r.x + r.width).toBeLessThanOrEqual(map.width - m);
      expect(r.y + r.height).toBeLessThanOrEqual(map.height - m);
    }
  });

  it('starts the player on open ground inside the map', () => {
    const { x, y } = map.playerStart;
    expect(x).toBeGreaterThan(0);
    expect(y).toBeGreaterThan(0);
    expect(x).toBeLessThan(map.width);
    expect(y).toBeLessThan(map.height);
    // The player's box (24x32, centred) must not start inside something solid.
    const box = { x: x - 12, y: y - 16, width: 24, height: 32 };
    for (const r of map.collision) {
      const overlaps =
        box.x < r.x + r.width &&
        box.x + box.width > r.x &&
        box.y < r.y + r.height &&
        box.y + box.height > r.y;
      expect(overlaps, `start overlaps ${JSON.stringify(r)}`).toBe(false);
    }
  });

  it('has an atlas frame for each prop, and props only with an atlas', () => {
    const atlas = atlases[`../../public/assets/maps/${id}-props.json`];
    expect(Boolean(MAPS[id].props), 'atlas listed in maps.ts').toBe(
      Boolean(atlas),
    );
    for (const prop of map.props) {
      expect(atlas?.frames[prop.frame], prop.frame).toBeDefined();
    }
  });

  it('buries every target in a spawn area, off anything solid', () => {
    // A low tide (P8) buries the most there ever are.
    const location = locationToday(
      { ...createNewGame(), dailyEventId: 'low-tide' },
      LOCATIONS.find((l) => l.id === id)!,
    );
    const area = spawnAreaFor(
      map,
      TARGET_SOLID_PADDING_PX,
      TARGET_START_CLEAR_PX,
    );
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
        expect(map.spawnAreas.some((r) => inside(r, t.x, t.y))).toBe(true);
        expect(map.collision.some((r) => inside(r, t.x, t.y))).toBe(false);
      }
    }
  });
});
