import { describe, expect, it } from 'vitest';
import {
  TARGET_EDGE_MARGIN_PX,
  TARGET_SOLID_PADDING_PX,
  TARGET_START_CLEAR_PX,
} from '../data/balance';
import { LOCATIONS } from '../data/locations';
import { spawnTargets, type Rect } from './detector';
import { createRng } from './rng';
import {
  animationFrame,
  DECORATION_LAYER,
  GROUND_LAYER,
  readRunMap,
  spawnAreaFor,
  tileAnimations,
  type TiledMap,
  type TiledObject,
  type TileAnimation,
} from './tiledMap';

// The real map files, read at test time by Vite as text.
const maps = import.meta.glob<string>('../../public/assets/maps/*.tmj', {
  eager: true,
  query: '?raw',
  import: 'default',
});
const beachJson = maps['../../public/assets/maps/beach.tmj'];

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
  tilesets: [],
});

const inside = (r: Rect, x: number, y: number) =>
  x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height;

describe('readRunMap', () => {
  it('reads the size, collision, spawn areas and start', () => {
    expect(readRunMap(tinyMap())).toEqual({
      width: 320,
      height: 160,
      collision: [{ x: 0, y: 0, width: 100, height: 50 }],
      spawnAreas: [{ x: 64, y: 64, width: 100, height: 50 }],
      playerStart: { x: 150, y: 40 },
    });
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
    expect(area.blocked).toEqual([{ x: -10, y: -10, width: 120, height: 70 }]);
    expect(area.keepClear).toEqual({ x: 150, y: 40 });
    expect(area.keepClearRadius).toBe(99);
  });
});

describe('tile animations', () => {
  const map = tinyMap();
  map.tilesets = [
    {
      firstgid: 1,
      name: 'tiles',
      tiles: [
        { id: 4 }, // not animated
        {
          id: 8,
          animation: [
            { tileid: 8, duration: 100 },
            { tileid: 9, duration: 200 },
          ],
        },
      ],
    },
  ];
  const [wave] = tileAnimations(map);

  it('lists animated tiles as Phaser tile indexes (id + firstgid)', () => {
    expect(tileAnimations(map)).toEqual([
      {
        tile: 9,
        frames: [
          { tile: 9, durationMs: 100 },
          { tile: 10, durationMs: 200 },
        ],
      },
    ]);
  });

  it('picks the frame for the time, and loops', () => {
    expect(animationFrame(wave, 0)).toBe(9);
    expect(animationFrame(wave, 99)).toBe(9);
    expect(animationFrame(wave, 100)).toBe(10);
    expect(animationFrame(wave, 299)).toBe(10);
    expect(animationFrame(wave, 300)).toBe(9);
    expect(animationFrame(wave, 3_000_150)).toBe(10);
  });

  it('shows the first tile if the frames have no length', () => {
    const still: TileAnimation = { tile: 5, frames: [] };
    expect(animationFrame(still, 1234)).toBe(5);
  });
});

describe('the beach map (public/assets/maps/beach.tmj)', () => {
  it('exists', () => {
    expect(beachJson, 'beach.tmj is missing').toBeDefined();
  });
  const tiled = JSON.parse(beachJson ?? '{}') as TiledMap;
  const map = readRunMap(tiled);
  const layer = (name: string) => tiled.layers.find((l) => l.name === name);

  it('uses 32x32 tiles and the beach tileset, embedded', () => {
    expect(tiled.tilewidth).toBe(32);
    expect(tiled.tileheight).toBe(32);
    expect(tiled.tilesets).toHaveLength(1);
    // Phaser can't load a tileset saved in its own file (.tsx/.tsj).
    expect(tiled.tilesets[0]).toMatchObject({
      name: 'tiles-beach',
      image: 'tiles-beach.png',
      firstgid: 1,
    });
  });

  it('has a full ground layer and a decoration layer using only real tiles', () => {
    const count = (tiled.tilesets[0] as { tilecount?: number }).tilecount ?? 0;
    const ground = layer(GROUND_LAYER)?.data ?? [];
    expect(ground).toHaveLength(tiled.width * tiled.height);
    expect(ground.every((gid) => gid >= 1 && gid <= count)).toBe(true);
    const decoration = layer(DECORATION_LAYER)?.data ?? [];
    expect(decoration).toHaveLength(tiled.width * tiled.height);
    expect(decoration.every((gid) => gid >= 0 && gid <= count)).toBe(true);
  });

  it('animates the waves', () => {
    expect(tileAnimations(tiled).length).toBeGreaterThan(0);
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

  it('walls off every water tile except under the pier', () => {
    // Water is tile ids 12–23 in the tileset (shallow, deep, drop-off);
    // map data adds firstgid 1. The pier (ids 40–45) is walkable over water.
    const ground = layer(GROUND_LAYER)?.data ?? [];
    const decoration = layer(DECORATION_LAYER)?.data ?? [];
    for (let i = 0; i < ground.length; i++) {
      const water = ground[i] >= 13 && ground[i] <= 24;
      const pier = decoration[i] >= 41 && decoration[i] <= 46;
      if (!water || pier) continue;
      const cx = (i % tiled.width) * 32 + 16;
      const cy = Math.floor(i / tiled.width) * 32 + 16;
      const walled = map.collision.some((r) => inside(r, cx, cy));
      expect(walled, `water tile at ${cx},${cy} is walkable`).toBe(true);
    }
  });

  it('buries every Beach target on the map, on sand and off the rocks', () => {
    const beach = LOCATIONS.find((l) => l.id === 'beach')!;
    const area = spawnAreaFor(
      map,
      TARGET_SOLID_PADDING_PX,
      TARGET_START_CLEAR_PX,
    );
    for (let seed = 0; seed < 50; seed++) {
      const targets = spawnTargets(beach, area, {}, createRng(seed));
      expect(targets).toHaveLength(beach.targetCount);
      for (const t of targets) {
        expect(map.spawnAreas.some((r) => inside(r, t.x, t.y))).toBe(true);
        expect(map.collision.some((r) => inside(r, t.x, t.y))).toBe(false);
      }
    }
  });
});
