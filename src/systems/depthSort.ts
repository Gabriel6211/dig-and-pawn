/**
 * Who's drawn in front on a run map: the player or a prop (an umbrella, the
 * sandcastle). Top-down games sort by where things touch the ground: the one
 * standing lower on the screen is nearer the viewer, so it's drawn in front.
 *
 * RunScene puts the player and the props in one Phaser layer and gives each a
 * depth from these functions; the layer draws higher depths on top.
 */
import type { MapProp } from './tiledMap';

/** Above anything on the map: palm crowns hang over the player's head. */
export const OVERHEAD_DEPTH = 1e9;

/** A prop's depth: its base line (world px), or above everything if overhead. */
export function propDepth(prop: MapProp): number {
  return prop.overhead ? OVERHEAD_DEPTH : prop.baseY;
}

/**
 * The player's depth, from its feet (player.y, world px). Feet above a prop's
 * base: the prop covers the player. Feet on or below it: the player is in
 * front. The half pixel decides the tie, since equal depths draw in whatever
 * order they were added.
 */
export function playerDepth(feetY: number): number {
  return feetY + 0.5;
}

/**
 * A prop that covers the player turns see-through to this alpha, so you can
 * see where you are behind a ruins tree or an umbrella. It shows the prop is
 * still there, unlike hiding it.
 */
export const SEE_THROUGH_ALPHA = 0.5;

/**
 * Palm crowns fade further: they cover the whole body and often overlap, and
 * two crowns at 0.5 left only a quarter of the player showing, green on green.
 */
export const SEE_THROUGH_OVERHEAD_ALPHA = 0.3;

/** How see-through `prop` gets while it covers the player. */
export function seeThroughAlpha(prop: MapProp): number {
  return prop.overhead ? SEE_THROUGH_OVERHEAD_ALPHA : SEE_THROUGH_ALPHA;
}

/** Seconds the fade between solid and see-through takes. */
export const SEE_THROUGH_FADE_S = 0.15;

/** A point in world pixels. */
export interface Spot {
  x: number;
  y: number;
}

/**
 * Points on the drawn player, from the feet (`feet`, player.x/y) up to near
 * the top of the head (`height` px tall): head, shoulders, waist and knees.
 * A prop covers the player when one of them is on a painted pixel of it.
 */
export function playerSpots(feet: Spot, height: number): Spot[] {
  const up = (share: number) => Math.round(feet.y - height * share);
  const x = Math.round(feet.x);
  return [
    { x, y: up(0.85) },
    { x: x - 8, y: up(0.6) },
    { x: x + 8, y: up(0.6) },
    { x, y: up(0.4) },
    { x, y: up(0.15) },
  ];
}

/**
 * The spots that fall inside the prop's picture, and so may be covered by it:
 * none when the prop is drawn behind the player (feet on or below its base).
 */
export function spotsUnder(
  prop: MapProp,
  feetY: number,
  spots: Spot[],
): Spot[] {
  if (propDepth(prop) < playerDepth(feetY)) return [];
  return spots.filter(
    (s) =>
      s.x >= prop.x &&
      s.x < prop.x + prop.width &&
      s.y >= prop.y &&
      s.y < prop.y + prop.height,
  );
}
