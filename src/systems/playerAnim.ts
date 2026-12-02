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
  /** The last way he faced sideways, for poses only drawn side-on. */
  side: 'left' | 'right';
  /** A direction key is held. */
  moving: boolean;
  /** The dig minigame is open. */
  digging: boolean;
  /** The dig just found its item: he holds it up (A12). */
  revealing?: boolean;
  /** Detector signal strength, 0..1. */
  signal: number;
}

/**
 * The sheet's dig-right tag is kneel, dig, throw sand, hold up the find.
 * RunScene splits it in two (A12): 'dig-loop' repeats the first three while
 * digging, and 'dig-hold' is the last frame, shown as the item comes out.
 */
export const DIG_TAG = 'dig-right';
export const DIG_LOOP_FRAMES = 3;

/** An animation tag from the player sheet, and whether to mirror it. */
export interface PlayerAnim {
  tag: string;
  /** Left-facing poses are the right-facing ones mirrored. */
  flip: boolean;
}

/**
 * The animation to play (tags in public/assets/sprites/char-player.json,
 * plus the two dig parts above):
 * digging beats walking, walking beats standing; standing still over a
 * signal sweeps the detector to pinpoint it, otherwise the player idles.
 * Walking, sweeping and digging are only drawn side-on, so facing up or
 * down they play towards the last side he faced (there are no up/down walk
 * frames yet). Standing still, up and down have their own poses.
 */
export function playerAnim(state: PlayerAnimState): PlayerAnim {
  const flip = state.side === 'left';
  if (state.digging) {
    return { tag: state.revealing ? 'dig-hold' : 'dig-loop', flip };
  }
  if (state.moving) return { tag: 'walk-right', flip };
  if (state.signal > 0) return { tag: 'sweep-right', flip };
  if (state.facing === 'up' || state.facing === 'down') {
    return { tag: `idle-${state.facing}`, flip: false };
  }
  return { tag: 'idle-right', flip };
}
