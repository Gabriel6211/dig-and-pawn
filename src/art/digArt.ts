import type { PixelMap } from './palette';

/**
 * The dig dial's pixel art (A12), drawn in code like the item icons. The
 * rings and the needle are drawn by DigScene with Graphics; these are the
 * small pieces on the item in the middle.
 */

/** The unknown item in the middle of the dial while you dig: a grey "?". */
export const MYSTERY_MAP: PixelMap = [
  '.4444.',
  '44..44',
  '....44',
  '...44.',
  '..44..',
  '..44..',
  '......',
  '..44..',
];
export const MYSTERY_KEY = 'dig-mystery';

/**
 * One crack per miss, drawn over the item's 24x24 icon (x, y in icon
 * pixels). The first runs down from the top-left, the second up from the
 * bottom-right; the third miss breaks the item, so there is no third crack.
 */
export const CRACKS: readonly (readonly [number, number][])[] = [
  [
    [3, 2],
    [4, 3],
    [4, 4],
    [5, 5],
    [4, 6],
    [5, 7],
    [6, 8],
    [6, 9],
  ],
  [
    [20, 21],
    [19, 20],
    [19, 19],
    [18, 18],
    [19, 17],
    [18, 16],
    [17, 15],
    [17, 14],
  ],
];
