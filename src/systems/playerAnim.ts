/**
 * Which animation the player shows, as pure functions so they can be tested
 * without Phaser. RunScene asks every frame and plays the answer.
 *
 * The player sprite only has side views (it's drawn for left/right
 * movement), so he faces left or right; walking straight up or down keeps
 * the way he last faced.
 */

/** The two directions the player can face. */
export type Facing = 'left' | 'right';

/** The direction to face while walking in `dir` (each axis -1, 0 or 1). */
export function facingFor(
  dir: { x: number; y: number },
  current: Facing,
): Facing {
  if (dir.x < 0) return 'left';
  if (dir.x > 0) return 'right';
  return current;
}

export interface PlayerAnimState {
  /** A direction key is held. */
  moving: boolean;
  /** The dig minigame is open. */
  digging: boolean;
  /** Detector signal strength, 0..1. */
  signal: number;
}

/** The player sheet's animation tags (public/assets/sprites/char-player.json). */
export type PlayerAnimTag = 'idle' | 'walk' | 'sweep' | 'dig';

/**
 * The animation tag to play: digging beats walking, walking beats standing;
 * standing still over a signal sweeps the detector to pinpoint it,
 * otherwise the player idles. Facing left is the same tag, flipped.
 */
export function playerAnimTag(state: PlayerAnimState): PlayerAnimTag {
  if (state.digging) return 'dig';
  if (state.moving) return 'walk';
  if (state.signal > 0) return 'sweep';
  return 'idle';
}
