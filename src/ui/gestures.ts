/**
 * What a touch tap on `tapped` does (M3): touch has no hover, so the first tap
 * shows what hover shows (`'show'`), and a second tap on the same thing
 * confirms it (`'confirm'`). See TapPeek in tapPeek.ts.
 */
export function peekTap<K>(shown: K | null, tapped: K): 'show' | 'confirm' {
  return shown === tapped ? 'confirm' : 'show';
}

/**
 * Touch gestures on the shop's storage grid (M3). A swipe up to scroll and a
 * drag up to a shelf start the same way, so touch tells them apart by time:
 * hold an item still this long to pick it up; move sooner and it's a swipe.
 * The mouse keeps dragging straight away (it scrolls with the wheel).
 */
export const HOLD_MS = 300;

/** What a touch drag on the storage grid does, by how long it was held still. */
export function touchDragKind(heldMs: number): 'item' | 'scroll' {
  return heldMs >= HOLD_MS ? 'item' : 'scroll';
}

/**
 * The storage row a swipe shows: the rows follow the finger, so moving it up
 * (negative `dy`) shows later rows. Clamped to `0..maxRow`.
 */
export function swipeRow(
  startRow: number,
  dy: number,
  rowHeight: number,
  maxRow: number,
): number {
  const row = startRow - Math.round(dy / rowHeight);
  return Math.max(0, Math.min(maxRow, row));
}
