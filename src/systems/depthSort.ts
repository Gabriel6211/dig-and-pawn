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
