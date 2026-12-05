/**
 * Reads what the game needs out of a Tiled map (A4). Pure: works on the map's
 * JSON, so tests can check the real beach map without Phaser.
 *
 * Tiled saves a map as JSON (.tmj). Ours are one image layer (the painted
 * picture) with two object layers, lists of shapes, over it:
 * - `collision`: rectangles you can't walk through (sea, rocks, driftwood).
 * - `spawns`: rectangles where targets may be buried, plus a point named
 *   `player-start` where the run begins.
 * - `props` (optional): tall things cut out of the picture (umbrellas, palm
 *   crowns), drawn sorted against the player. Each rectangle is where its
 *   sprite sits; its name is the frame in the map's props atlas.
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
  /** Custom properties (props: `base` or `overhead`). */
  properties?: TiledProperty[];
}

/** A custom property set in Tiled. */
export interface TiledProperty {
  name: string;
  type?: string;
  value: unknown;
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
  /** Custom properties; `scale` = world pixels per picture pixel. */
  properties?: TiledProperty[];
}

/**
 * A tall thing on the map, cut out of the picture as a sprite so the player
 * can walk behind it (see systems/depthSort.ts). World pixels.
 */
export interface MapProp {
  /** Its frame in the map's props atlas. */
  frame: string;
  /** The sprite's top-left corner and size. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Where it touches the ground. Meaningless when overhead. */
  baseY: number;
  /** Always drawn above the player (palm crowns). */
  overhead: boolean;
}

/** What a run needs from its map, in world pixels. */
export interface RunMap {
  /** World pixels per picture pixel (the map's `scale` property). */
  scale: number;
  width: number;
  height: number;
  /** Walls: the player can't enter these and no target is buried in them. */
  collision: Rect[];
  /** Targets are only buried inside these. */
  spawnAreas: Rect[];
  playerStart: Point;
  /** Sprites drawn sorted against the player; empty for most maps. */
  props: MapProp[];
}

/**
 * How much a painted map is enlarged when the map doesn't say (its `scale`
 * property): 2 = one pixel of the picture covers 2x2 game pixels. Shapes in
 * the .tmj are in the picture's pixels, so in Tiled they line up with it;
 * readRunMap scales them to world pixels.
 */
export const MAP_SCALE = 2;

/** The map's `scale` property, or MAP_SCALE. */
export function mapScale(map: TiledMap): number {
  const value = map.properties?.find((p) => p.name === 'scale')?.value;
  return typeof value === 'number' && value > 0 ? value : MAP_SCALE;
}

export const BACKGROUND_LAYER = 'background';
export const COLLISION_LAYER = 'collision';
export const SPAWNS_LAYER = 'spawns';
export const PROPS_LAYER = 'props';
export const PLAYER_START = 'player-start';

/**
 * Reads the collision and spawn layers. Throws with a readable message if the
 * map is missing something, so a broken map fails the tests instead of
 * starting a run with nowhere to dig.
 */
export function readRunMap(map: TiledMap): RunMap {
  const scale = mapScale(map);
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
      x: o.x * scale,
      y: o.y * scale,
      width: o.width * scale,
      height: o.height * scale,
    };
  };

  const property = (o: TiledObject, name: string) =>
    o.properties?.find((p) => p.name === name)?.value;
  const propsLayer = map.layers.find((l) => l.name === PROPS_LAYER);
  const props = (propsLayer?.objects ?? []).map((o): MapProp => {
    const overhead = property(o, 'overhead') === true;
    const base = property(o, 'base');
    if (!overhead && typeof base !== 'number') {
      throw new Error(`prop ${o.id} (${o.name}) has no "base" or "overhead"`);
    }
    return {
      frame: o.name,
      ...toRect(o, PROPS_LAYER),
      baseY: overhead ? 0 : (base as number) * scale,
      overhead,
    };
  });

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
    scale,
    width: map.width * map.tilewidth * scale,
    height: map.height * map.tileheight * scale,
    collision: objects(COLLISION_LAYER).map((o) => toRect(o, COLLISION_LAYER)),
    spawnAreas,
    playerStart: {
      x: Math.round(start.x * scale),
      y: Math.round(start.y * scale),
    },
    props,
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
