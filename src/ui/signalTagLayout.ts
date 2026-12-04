import { TEXT_HEIGHT } from './pixelFont';

/**
 * The run's signal meter (SIGNAL): a small wooden tag that floats over the
 * player's head, so you never look away from them while sweeping. It holds a
 * bar that fills with the strongest signal and, beside it, the target ID
 * guess ('GOLD', '?'). In dig range the bar turns gold and the text says
 * "Dig here!". Same wood and cream as the top band's plaques (hudPlaque.ts),
 * so it reads on sand, mud and stone alike.
 *
 * Sizes are game pixels; the run isn't scaled by uiScale (layout.ts).
 */
export const TAG_BAR_WIDTH = 40;
export const TAG_BAR_HEIGHT = 6;
/** Wood between the outline and what's inside. */
export const TAG_PAD = 3;
/** Ink outline around the tag. */
export const TAG_LINE = 1;
/** Space between the bar and the text. */
export const TAG_GAP = 4;
/** Space between the player's head (or feet) and the tag. */
export const TAG_CLEAR = 6;

export interface TagBox {
  /** Top-left corner of the tag, in the same space as `head`. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** True when it had to go under the feet (no room above the head). */
  below: boolean;
}

/**
 * Where the tag goes: centred over the head, or under the feet when the head
 * is so close to `topLimit` (the top band's bottom edge) that the tag would
 * slide under it. `textWidth` is 0 when there's no text.
 */
export function tagBox(
  head: { x: number; top: number; bottom: number },
  textWidth: number,
  topLimit: number,
): TagBox {
  const inner = TAG_PAD + TAG_LINE;
  const content = TAG_BAR_WIDTH + (textWidth > 0 ? TAG_GAP + textWidth : 0);
  const width = content + 2 * inner;
  const height = Math.max(TAG_BAR_HEIGHT, TEXT_HEIGHT) + 2 * inner;
  const x = Math.round(head.x - width / 2);
  const above = head.top - TAG_CLEAR - height;
  if (above >= topLimit) return { x, y: above, width, height, below: false };
  return { x, y: head.bottom + TAG_CLEAR, width, height, below: true };
}
