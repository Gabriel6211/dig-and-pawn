/**
 * Which button gets keyboard focus next. No Phaser code, so it can be tested.
 *
 * Focus is an index into a list of `count` buttons, or -1 when nothing is
 * focused yet. Moving past either end wraps around, like most game menus.
 */
export function moveFocus(
  current: number,
  count: number,
  step: 1 | -1,
): number {
  if (count <= 0) return -1;
  // Nothing focused yet: forward picks the first button, backward the last.
  if (current < 0 || current >= count) return step > 0 ? 0 : count - 1;
  return (current + step + count) % count;
}
