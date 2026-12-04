/**
 * Reads what the game needs out of a Tiled map (A4). Pure: works on the map's
 * JSON, so tests can check the real beach map without Phaser.
 *
 * Tiled saves a map as JSON (.tmj). Ours are one image layer (the painted
 * picture) with two object layers, lists of shapes, over it:
 * - `collision`: rectangles you can't walk through (sea, rocks, driftwood).
 * - `spawns`: rectangles where targets may be buried, plus a point named
 *   `player-start` where the run begins.
 */
import type { Point, Rect, SpawnArea } from './detector';

/** One object (shape) on a Tiled object layer. Only rectangles and points are used. */
export interface TiledObject {
  id: number;
  name: string;
  type?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  point?: boolean;
  ellipse?: boolean;
  polygon?: unknown;
  polyline?: unknown;
}

export interface TiledLayer {
  name: string;
  /** 'imagelayer' (the picture) or 'objectgroup' (shapes). */
  type: string;
  /** Image layers: the picture's file, next to the map. */
  image?: string;
  objects?: TiledObject[];
}

/** The parts of a Tiled JSON map this game reads. */
export interface TiledMap {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  layers: TiledLayer[];
}

/** What a run needs from its map, in world pixels. */
export interface RunMap {
  width: number;
  height: number;
  /** Walls: the player can't enter these and no target is buried in them. */
  collision: Rect[];
  /** Targets are only buried inside these. */
  spawnAreas: Rect[];
  playerStart: Point;
}

/**
 * The painted maps are drawn at 2x: one pixel of the picture covers 2x2 game
 * pixels. Shapes in the .tmj are in the picture's pixels, so in Tiled they
 * line up with it; readRunMap scales them to world pixels.
 */
export const MAP_SCALE = 2;

export const BACKGROUND_LAYER = 'background';
export const COLLISION_LAYER = 'collision';
export const SPAWNS_LAYER = 'spawns';
export const PLAYER_START = 'player-start';

/**
 * Reads the collision and spawn layers. Throws with a readable message if the
 * map is missing something, so a broken map fails the tests instead of
 * starting a run with nowhere to dig.
 */
export function readRunMap(map: TiledMap): RunMap {
  const objects = (name: string) => {
    const layer = map.layers.find((l) => l.name === name);
    if (!layer || layer.type !== 'objectgroup') {
      throw new Error(`map has no object layer "${name}"`);
    }
    return layer.objects ?? [];
  };
  const toRect = (o: TiledObject, layer: string): Rect => {
    if (o.point || o.ellipse || o.polygon || o.polyline) {
      throw new Error(
        `"${layer}" object ${o.id} (${o.name}) must be a rectangle`,
      );
    }
    return {
      x: o.x * MAP_SCALE,
      y: o.y * MAP_SCALE,
      width: o.width * MAP_SCALE,
      height: o.height * MAP_SCALE,
    };
  };

  const spawnObjects = objects(SPAWNS_LAYER);
  const start = spawnObjects.find((o) => o.name === PLAYER_START);
  if (!start) throw new Error(`"${SPAWNS_LAYER}" has no "${PLAYER_START}"`);
  const spawnAreas = spawnObjects
    .filter((o) => o !== start)
    .map((o) => toRect(o, SPAWNS_LAYER));
  if (spawnAreas.length === 0) {
    throw new Error(`"${SPAWNS_LAYER}" has no spawn rectangles`);
  }

  return {
    width: map.width * map.tilewidth * MAP_SCALE,
    height: map.height * map.tileheight * MAP_SCALE,
    collision: objects(COLLISION_LAYER).map((o) => toRect(o, COLLISION_LAYER)),
    spawnAreas,
    playerStart: {
      x: Math.round(start.x * MAP_SCALE),
      y: Math.round(start.y * MAP_SCALE),
    },
  };
}

/**
 * Where a run buries its targets on this map: inside the spawn areas, at
 * least `padding` px from anything solid (so you can stand on every target),
 * and not within `keepClearRadius` of the player's start.
 */
export function spawnAreaFor(
  map: RunMap,
  padding: number,
  keepClearRadius: number,
): SpawnArea {
  return {
    areas: map.spawnAreas,
    blocked: map.collision.map((r) => ({
      x: r.x - padding,
      y: r.y - padding,
      width: r.width + 2 * padding,
      height: r.height + 2 * padding,
    })),
    keepClear: map.playerStart,
    keepClearRadius,
  };
}
