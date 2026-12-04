/**
 * Which animation the player shows, as pure functions so they can be tested
 * without Phaser. RunScene asks every frame and plays the answer.
 */

/** The eight directions the player can face, as the sheet's rows name them. */
export type Facing =
  | 'down'
  | 'down-right'
  | 'right'
  | 'up-right'
  | 'up'
  | 'up-left'
  | 'left'
  | 'down-left';

/**
 * The direction to face while walking in `dir` (each axis below, at or above
 * 0). Standing still keeps the current facing.
 */
export function facingFor(
  dir: { x: number; y: number },
  current: Facing,
): Facing {
  const across = dir.x < 0 ? 'left' : dir.x > 0 ? 'right' : null;
  const along = dir.y < 0 ? 'up' : dir.y > 0 ? 'down' : null;
  if (across && along) return `${along}-${across}`;
  return across ?? along ?? current;
}

/** Which way `facing` points sideways, or null for straight up and down. */
export function sideOf(facing: Facing): 'left' | 'right' | null {
  if (facing.endsWith('left')) return 'left';
  return facing.endsWith('right') ? 'right' : null;
}

export interface PlayerAnimState {
  facing: Facing;
  /** The last way they faced sideways, for poses only drawn side-on. */
  side: 'left' | 'right';
  /** A direction key is held. */
  moving: boolean;
  /** The dig minigame is open. */
  digging: boolean;
  /** The dig just found its item: they hold it up (A12). */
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
 * The animation to play (tags in public/assets/sprites/char-player-*.json,
 * plus the two dig parts above):
 * digging beats walking, walking beats standing; standing still over a
 * signal sweeps the detector to pinpoint it, otherwise the player idles.
 * Digging is only drawn side-on, so it plays towards the last side faced.
 */
export function playerAnim(state: PlayerAnimState): PlayerAnim {
  if (state.digging) {
    return {
      tag: state.revealing ? 'dig-hold' : 'dig-loop',
      flip: state.side === 'left',
    };
  }
  const action = state.moving ? 'walk' : state.signal > 0 ? 'sweep' : 'idle';
  return {
    tag: `${action}-${state.facing.replace('left', 'right')}`,
    flip: sideOf(state.facing) === 'left',
  };
}
