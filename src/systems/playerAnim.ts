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
 * flip back and forth; otherwise the side view wins, since that's the one
 * that shows the detector out in front.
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

/**
 * The animation tag to play (docs/ART.md › Naming): digging beats walking,
 * walking beats standing; standing still over a signal sweeps the detector
 * to pinpoint it, otherwise the player idles. Digging only has side views,
 * so facing up or down digs to the right.
 */
export function playerAnimTag(state: PlayerAnimState): string {
  if (state.digging) {
    return state.facing === 'left' ? 'dig-left' : 'dig-right';
  }
  if (state.moving) return `walk-${state.facing}`;
  if (state.signal > 0) return `sweep-${state.facing}`;
  return `idle-${state.facing}`;
}
