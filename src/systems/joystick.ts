import type { Direction } from './run';

/**
 * The floating joystick's maths (M2). The stick's centre is where the thumb
 * landed; `dx`/`dy` is how far the thumb is from it now, in screen pixels.
 *
 * The stick gives one of 8 directions, like the arrow keys, not any angle.
 * Walking snaps the player to a whole pixel whenever the direction changes
 * (see RunScene.update), which keeps diagonals straight. A free angle would
 * change direction almost every frame and make the walk jitter.
 */

/** Below this share of the radius the thumb is resting: no walking. */
export const DEAD_ZONE = 0.2;
/** Up to this share of the radius the player walks slowly, for fine steering. */
export const SLOW_ZONE = 0.6;
/**
 * The slow walk's share of full speed. Half of 240 px/s is 2 px per frame at
 * 60 Hz: a whole number, so slow walking doesn't stutter either.
 */
export const SLOW_SPEED = 0.5;

/**
 * The walking direction for a thumb `dx`, `dy` from the stick's centre, with
 * the ring's `radius`. Its length is the speed: 1 = full, SLOW_SPEED = slow.
 * Diagonals are scaled like the keyboard's, so they aren't faster.
 */
export function stickDirection(
  dx: number,
  dy: number,
  radius: number,
): Direction {
  const distance = Math.hypot(dx, dy);
  if (!(radius > 0) || distance < DEAD_ZONE * radius) return { x: 0, y: 0 };
  const speed = distance < SLOW_ZONE * radius ? SLOW_SPEED : 1;
  // Which of 8 slices of 45° the thumb is in; slice 0 is straight right.
  const slice = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  const angle = (slice * Math.PI) / 4;
  const unit = slice % 2 !== 0 ? Math.SQRT1_2 : 1;
  // Rounding cos/sin to -1, 0 or 1 avoids tiny values like 6e-17; `+ 0`
  // turns -0 into 0, so a direction compares equal to the keyboard's.
  return {
    x: Math.round(Math.cos(angle)) * unit * speed + 0,
    y: Math.round(Math.sin(angle)) * unit * speed + 0,
  };
}

/** Where to draw the knob: under the thumb, but never outside the ring. */
export function knobOffset(
  dx: number,
  dy: number,
  radius: number,
): { x: number; y: number } {
  const distance = Math.hypot(dx, dy);
  if (distance <= radius) return { x: dx, y: dy };
  const k = radius / distance;
  return { x: dx * k, y: dy * k };
}

/**
 * A length meant for a thumb, in game pixels: `css` CSS pixels at the
 * game's zoom (CSS pixels per game pixel). On a phone a game pixel is under
 * one CSS pixel, so game-pixel sizes would be too small to tap.
 */
export function thumbSize(css: number, cssPerGamePixel: number): number {
  if (!(cssPerGamePixel > 0)) return css;
  return Math.round(css / cssPerGamePixel);
}
