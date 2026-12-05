import { px } from './layout';

/** The most storage slots across and down (the redesign brief's 7 x 3). */
export const MAX_COLUMNS = 7;
export const MAX_ROWS = 3;
/** Item icons are 24x24 art pixels. */
const ICON = 24;
/**
 * How big an icon should look, in design pixels: 2x at k 1.44 (the owner's
 * 1440x778 window), the size the owner was happy with.
 */
const ICON_TARGET = 33;

export interface StorageGridLayout {
  columns: number;
  rows: number;
  /** A slot's side, in game pixels. */
  slot: number;
  /** Between slots, across and down, in game pixels. */
  gap: number;
  /** The icon's whole-number scale. */
  iconScale: number;
  /** The grid's size, in game pixels. */
  width: number;
  height: number;
}

/**
 * The shop's storage grid at UI scale k, inside an area of `areaWidth` x
 * `areaHeight` game pixels.
 *
 * Icons are pixel art, so they only scale by whole numbers, and never below
 * 2x: at 1x (1080p fullscreen, k 1) they looked too small. A slot is the
 * icon plus a margin, never smaller than the old 40 design px, so at sizes
 * where 2x or 3x needs a bigger slot, fewer columns and rows fit (5 x 2 at
 * k 1) and the scroll bar shows the rest.
 */
export function storageGridLayout(
  k: number,
  areaWidth: number,
  areaHeight: number,
): StorageGridLayout {
  // Rounded a bit up: 3x from about k 1.68, where 2x looked small.
  const iconScale = Math.max(2, Math.round((ICON_TARGET * k) / ICON + 0.2));
  const slot = Math.max(px(40, k), iconScale * ICON + Math.max(8, px(6, k)));
  const minGap = Math.max(2, px(3, k));
  const fit = (area: number, most: number) =>
    Math.max(1, Math.min(most, Math.floor((area + minGap) / (slot + minGap))));
  const columns = fit(areaWidth, MAX_COLUMNS);
  const rows = fit(areaHeight, MAX_ROWS);
  // Spread the slots over the area, up to the old 5 px gap.
  const spread = (area: number, count: number) =>
    count > 1 ? Math.floor((area - count * slot) / (count - 1)) : Infinity;
  const gap = Math.max(
    minGap,
    Math.min(px(5, k), spread(areaWidth, columns), spread(areaHeight, rows)),
  );
  return {
    columns,
    rows,
    slot,
    gap,
    iconScale,
    width: columns * slot + (columns - 1) * gap,
    height: rows * slot + (rows - 1) * gap,
  };
}

/**
 * The scroll bar's thumb for `rows` visible rows of `totalRows`, scrolled to
 * `scrollRow`, on a track `track` px long: its offset and length (at least
 * `minLength`). Null when everything fits and no bar is needed.
 */
export function scrollThumb(
  rows: number,
  totalRows: number,
  scrollRow: number,
  track: number,
  minLength: number,
): { offset: number; length: number } | null {
  if (totalRows <= rows) return null;
  const length = Math.max(minLength, Math.round((track * rows) / totalRows));
  const maxRow = totalRows - rows;
  const row = Math.min(maxRow, Math.max(0, scrollRow));
  return { offset: Math.round(((track - length) * row) / maxRow), length };
}

/** The first row to show when the thumb's middle is dragged to `at` px down the track. */
export function rowAtThumb(
  rows: number,
  totalRows: number,
  at: number,
  track: number,
  minLength: number,
): number {
  const thumb = scrollThumb(rows, totalRows, 0, track, minLength);
  if (!thumb) return 0;
  const maxRow = totalRows - rows;
  const free = track - thumb.length;
  if (free <= 0) return 0;
  const row = Math.round(((at - thumb.length / 2) / free) * maxRow);
  return Math.min(maxRow, Math.max(0, row));
}
