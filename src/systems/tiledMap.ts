/**
 * Reads what the game needs out of a Tiled map (A4). Pure: works on the map's
 * JSON, so tests can check the real beach map without Phaser.
 *
 * Tiled saves a map as JSON (.tmj): tile layers are grids of tile numbers,
 * object layers are lists of shapes. The run uses two object layers:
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
  /** 'tilelayer' or 'objectgroup' (also 'imagelayer', 'group'; not used). */
  type: string;
  /** Tile layers: one tile number per cell, row by row; 0 = empty. */
  data?: number[];
  objects?: TiledObject[];
}

/** A tile with an animation: frames are tile ids in the same tileset. */
export interface TiledTileData {
  id: number;
  animation?: { tileid: number; duration: number }[];
}

export interface TiledTileset {
  firstgid: number;
  name: string;
  tiles?: TiledTileData[];
}

/** The parts of a Tiled JSON map this game reads. */
export interface TiledMap {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  layers: TiledLayer[];
  tilesets: TiledTileset[];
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

/** Tile layers, drawn in this order (the player walks on top of both). */
export const GROUND_LAYER = 'ground';
export const DECORATION_LAYER = 'decoration';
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
    return { x: o.x, y: o.y, width: o.width, height: o.height };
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
    width: map.width * map.tilewidth,
    height: map.height * map.tileheight,
    collision: objects(COLLISION_LAYER).map((o) => toRect(o, COLLISION_LAYER)),
    spawnAreas,
    playerStart: { x: Math.round(start.x), y: Math.round(start.y) },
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

/**
 * An animated tile: while the map runs, every cell showing `tile` cycles
 * through `frames`. Tile numbers here are Phaser's tile indexes (Tiled's tile
 * id + the tileset's firstgid), the numbers a tile layer stores.
 */
export interface TileAnimation {
  tile: number;
  frames: { tile: number; durationMs: number }[];
}

/**
 * The tile animations defined in the map's tilesets. Phaser 3 draws a Tiled
 * map but doesn't play its tile animations, so the run scene does that with
 * these and animationFrame().
 */
export function tileAnimations(map: TiledMap): TileAnimation[] {
  return map.tilesets.flatMap((tileset) =>
    (tileset.tiles ?? [])
      .filter((tile) => (tile.animation?.length ?? 0) > 0)
      .map((tile) => ({
        tile: tileset.firstgid + tile.id,
        frames: (tile.animation ?? []).map((frame) => ({
          tile: tileset.firstgid + frame.tileid,
          durationMs: frame.duration,
        })),
      })),
  );
}

/** The frame (tile index) an animation shows `elapsedMs` after it started. It loops. */
export function animationFrame(
  animation: TileAnimation,
  elapsedMs: number,
): number {
  const total = animation.frames.reduce((sum, f) => sum + f.durationMs, 0);
  if (total <= 0) return animation.tile;
  let t = elapsedMs % total;
  for (const frame of animation.frames) {
    if (t < frame.durationMs) return frame.tile;
    t -= frame.durationMs;
  }
  return animation.frames[animation.frames.length - 1].tile;
}
