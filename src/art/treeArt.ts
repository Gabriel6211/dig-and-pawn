import { CLEAR, type PaletteKey, type PixelMap } from './palette';

/**
 * Upgrade tree art (A11), from the owner's skill tree design
 * (skill-tree-reference.html). Each picture is a list of rectangles,
 * [x, y, width, height, colour], painted in order onto a small grid, so later
 * rectangles cover earlier ones. The design's colours are snapped to the
 * nearest Endesga 32 colour (src/art/palette.ts).
 */
export type Rect = readonly [
  x: number,
  y: number,
  width: number,
  height: number,
  colour: PaletteKey,
];

/** Paints rectangles onto a size x size transparent grid. */
export function fromRects(size: number, rects: readonly Rect[]): PixelMap {
  const grid = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => CLEAR as string),
  );
  for (const [x, y, w, h, colour] of rects) {
    for (let row = y; row < y + h; row++) {
      for (let col = x; col < x + w; col++) grid[row][col] = colour;
    }
  }
  return grid.map((row) => row.join(''));
}

/** START: a gold coin, 16x16. */
export const COIN_ICON: PixelMap = fromRects(16, [
  [4, 2, 8, 12, 'O'],
  [2, 4, 12, 8, 'O'],
  [3, 3, 10, 10, 'O'],
  [4, 3, 8, 10, 'Y'],
  [3, 4, 10, 8, 'Y'],
  [5, 5, 2, 3, 'y'],
  [8, 5, 2, 6, 'O'],
]);

/** Owned nodes: a gold check badge, 10x10. */
export const CHECK_BADGE: PixelMap = fromRects(10, [
  [0, 0, 10, 10, 'Y'],
  [2, 5, 1, 1, 'o'],
  [3, 6, 1, 1, 'o'],
  [4, 5, 1, 1, 'o'],
  [5, 4, 1, 1, 'o'],
  [6, 3, 1, 1, 'o'],
  [7, 2, 1, 1, 'o'],
]);

/** Locked nodes: a grey padlock badge, 10x10. */
export const LOCK_BADGE: PixelMap = fromRects(10, [
  [3, 0, 4, 1, '4'],
  [2, 1, 1, 3, '4'],
  [7, 1, 1, 3, '4'],
  [1, 4, 8, 6, '4'],
  [4, 6, 2, 2, 'o'],
]);

/** The "?" on coming-soon nodes, drawn as pixels so it centres exactly. */
export const QUESTION_MARK: PixelMap = [
  '.333.',
  '3...3',
  '....3',
  '...3.',
  '..3..',
  '..3..',
  '.....',
  '..3..',
];

/** One background tile's size: a faint dot every 22 px, like the design. */
export const DOT_SPACING = 22;

/** One background tile: dark, with a small dot in the corner. */
export function dotTile(): PixelMap {
  return Array.from({ length: DOT_SPACING }, (_, y) =>
    Array.from({ length: DOT_SPACING }, (_, x) =>
      x < 2 && y < 2 ? '1' : 'o',
    ).join(''),
  );
}
