import type { Point, Rect, SpawnArea } from './detector';

/**
 * Where the player can walk on a run's map, and keeping buried targets there
 * (so every target can be dug).
 *
 * The player's physics body is just the feet (see RunScene). The sprite's
 * origin is the bottom-centre of the feet, so player.x/y, the point the
 * detector reads from, is the middle of the feet's bottom edge.
 */
export interface PlayerShape {
  /** The feet body, in game pixels. */
  feetWidth: number;
  feetHeight: number;
  /** The drawn character: its height and half its width, in game pixels. */
  height: number;
  halfWidth: number;
}

/**
 * How many game pixels each of the player sprite's pixels covers. 1 since P4:
 * about as tall as the beach's umbrellas are wide. It was 2 (A3) until the owner's maps made it look too big.
 */
export const PLAYER_SCALE = 1;

/**
 * The run's player: a 28x6 feet box and 68 px tall in the sprite's own
 * pixels, times the scale. The feet box is wider than the boots (about 18 px)
 * because the detector's coil swings up to 40 px out beside them: wider keeps
 * the coil from reaching as far into umbrellas and rocks, while the pier and
 * the boardwalk (over 100 px wide) stay easy to walk.
 */
export const PLAYER_SHAPE: PlayerShape = {
  feetWidth: 28 * PLAYER_SCALE,
  feetHeight: 6 * PLAYER_SCALE,
  height: 68 * PLAYER_SCALE,
  halfWidth: 16 * PLAYER_SCALE,
};

/**
 * Where the feet body may go (the physics world bounds): the map, minus
 * `topReserve` (the HUD's band covers it) and a `gap` at every edge, with
 * room for the drawn character above and beside the feet. So the whole
 * character always stays in view: the camera stops at the map's edges, so
 * there the map's edge is the screen's edge.
 */
export function walkBounds(
  mapWidth: number,
  mapHeight: number,
  topReserve: number,
  gap: number,
  shape: PlayerShape = PLAYER_SHAPE,
): Rect {
  const top = topReserve + gap + shape.height - shape.feetHeight;
  const side = gap + shape.halfWidth - shape.feetWidth / 2;
  return {
    x: side,
    y: top,
    width: mapWidth - 2 * side,
    height: mapHeight - top - gap,
  };
}

/** Where player.x/y (the feet's bottom-centre) can be inside `bounds`. */
export function feetRange(
  bounds: Rect,
  shape: PlayerShape = PLAYER_SHAPE,
): Rect {
  return {
    x: bounds.x + shape.feetWidth / 2,
    y: bounds.y + shape.feetHeight,
    width: bounds.width - shape.feetWidth,
    height: bounds.height - shape.feetHeight,
  };
}

/** The feet body's box when player.x/y is at `p`. */
export function feetBox(p: Point, shape: PlayerShape = PLAYER_SHAPE): Rect {
  return {
    x: p.x - shape.feetWidth / 2,
    y: p.y - shape.feetHeight,
    width: shape.feetWidth,
    height: shape.feetHeight,
  };
}

/** The overlap of two rectangles, or null if they don't overlap. */
export function intersect(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  return right > x && bottom > y
    ? { x, y, width: right - x, height: bottom - y }
    : null;
}

/**
 * The spawn areas cut to `range`, where the player can stand: a target
 * buried there is right under the player's feet when they stand on it.
 */
export function clipSpawnArea(spawn: SpawnArea, range: Rect): SpawnArea {
  const areas = spawn.areas
    .map((a) => intersect(a, range))
    .filter((a): a is Rect => a !== null);
  return { ...spawn, areas };
}
