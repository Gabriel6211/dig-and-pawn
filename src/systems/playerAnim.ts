/**
 * Which animation the player shows, as pure functions so they can be tested
 * without Phaser. RunScene asks every frame and plays the answer.
 */

/** The four directions the player can face. */
export type Facing = 'down' | 'up' | 'left' | 'right';

/**
 * The direction to face while walking in `dir` (each axis -1, 0 or 1).
 * Standing still keeps the current facing. On a diagonal the current facing
 * is kept if it's one of the two directions walked, so the sprite doesn't
 * flip back and forth; otherwise the side view wins.
 */
export function facingFor(
  dir: { x: number; y: number },
  current: Facing,
): Facing {
  const across = dir.x < 0 ? 'left' : dir.x > 0 ? 'right' : null;
  const along = dir.y < 0 ? 'up' : dir.y > 0 ? 'down' : null;
  if (current === across || current === along) return current;
  return across ?? along ?? current;
}

export interface PlayerAnimState {
  facing: Facing;
  /** A direction key is held. */
  moving: boolean;
  /** The dig minigame is open. */
  digging: boolean;
  /** Detector signal strength, 0..1. */
  signal: number;
}

/** An animation tag from the player sheet, and whether to mirror it. */
export interface PlayerAnim {
  tag: string;
  /** Left-facing poses are the right-facing ones mirrored. */
  flip: boolean;
}

/**
 * The animation to play (tags in public/assets/sprites/char-player.json):
 * digging beats walking, walking beats standing; standing still over a
 * signal sweeps the detector to pinpoint it, otherwise the player idles.
 * Sweeping and digging are only drawn side-on, so facing up or down they
 * play facing right.
 */
export function playerAnim(state: PlayerAnimState): PlayerAnim {
  const flip = state.facing === 'left';
  const side = state.facing === 'left' || state.facing === 'right';
  const view = side ? 'right' : state.facing;
  if (state.digging) return { tag: 'dig-right', flip };
  if (state.moving) return { tag: `walk-${view}`, flip };
  if (state.signal > 0) return { tag: 'sweep-right', flip };
  return { tag: `idle-${view}`, flip };
}
