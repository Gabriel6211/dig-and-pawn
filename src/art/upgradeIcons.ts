import type { PixelMap } from './palette';
import { fromRects } from './treeArt';

/**
 * Upgrade tree icons (A11, the owner's design): one 16x16 picture per upgrade
 * track, keyed by the upgrade's `icon` field (`upgrade-<track id>`,
 * src/data/upgrades.ts). Built from the design's rectangles (see fromRects),
 * with its colours snapped to the palette. A test checks every track has one.
 */
export const UPGRADE_ICONS: Readonly<Record<string, PixelMap>> = {
  // A steel battery with green charge cells.
  'upgrade-battery': fromRects(16, [
    [6, 1, 4, 2, '5'],
    [4, 3, 8, 12, 'o'],
    [5, 4, 6, 10, '2'],
    [5, 11, 6, 3, 'F'],
    [5, 8, 6, 2, 'F'],
    [5, 5, 6, 2, 'G'],
    [6, 5, 1, 1, 'W'],
  ]),
  // A detector's search coil on its shaft.
  'upgrade-coil': fromRects(16, [
    [11, 0, 3, 2, 'o'],
    [11, 2, 2, 2, '5'],
    [10, 4, 2, 2, '5'],
    [9, 6, 2, 2, '5'],
    [8, 8, 2, 2, '5'],
    [3, 10, 10, 1, 'Y'],
    [2, 11, 1, 2, 'Y'],
    [13, 11, 1, 2, 'Y'],
    [3, 13, 10, 1, 'Y'],
    [3, 11, 10, 2, '2'],
    [4, 15, 2, 1, 'C'],
    [7, 15, 2, 1, 'C'],
    [10, 15, 2, 1, 'C'],
  ]),
  // A spade: wooden grip and handle, steel blade.
  'upgrade-shovel': fromRects(16, [
    [5, 1, 6, 2, 'd'],
    [7, 3, 2, 6, 'w'],
    [5, 9, 6, 4, '5'],
    [6, 13, 4, 1, '5'],
    [7, 14, 2, 1, '5'],
    [6, 10, 1, 2, 's'],
    [9, 11, 2, 2, '4'],
  ]),
  // A leather satchel with a brass clasp.
  'upgrade-bag': fromRects(16, [
    [6, 2, 4, 2, 'd'],
    [5, 4, 6, 1, 'w'],
    [3, 5, 10, 9, 'w'],
    [4, 14, 8, 1, 'b'],
    [3, 11, 10, 3, 'b'],
    [4, 6, 1, 3, 't'],
    [7, 7, 3, 3, 'Y'],
    [8, 8, 1, 1, 'O'],
  ]),
  // A wooden shelf with a few finds on it.
  'upgrade-shelf': fromRects(16, [
    [1, 1, 1, 14, 'd'],
    [14, 1, 1, 14, 'd'],
    [1, 1, 14, 1, 'b'],
    [1, 7, 14, 1, 'b'],
    [1, 13, 14, 1, 'b'],
    [3, 5, 2, 2, 'Y'],
    [7, 3, 3, 4, 'L'],
    [8, 2, 1, 1, 'L'],
    [11, 5, 2, 2, '5'],
    [3, 10, 3, 3, '5'],
    [8, 11, 2, 2, 'k'],
    [11, 9, 2, 4, 'G'],
  ]),
  // A magnifying glass: a round lens with a glint, a steel rim lit from the
  // top-left, and a wooden handle (redrawn after owner feedback).
  'upgrade-appraisal': [
    '................',
    '....ooooo.......',
    '...o55555o......',
    '..o5LLLLL4o.....',
    '.o5LWWLLLL4o....',
    '.o5LWLLLLL4o....',
    '.o5LLLLLLL4o....',
    '.o5LLLLLLB4o....',
    '.o5LLLLLBB4o....',
    '..o4LLBBB4o.....',
    '...o44444oo.....',
    '....ooooodbo....',
    '.........odbo...',
    '..........odbo..',
    '...........odbo.',
    '............ooo.',
  ],
  // A hanging lamp: cord, brass shade, warm bulb and its glow (P3).
  'upgrade-lights': fromRects(16, [
    [7, 0, 2, 4, '2'],
    [5, 4, 6, 2, 't'],
    [3, 6, 10, 3, 'O'],
    [4, 6, 8, 1, 'Y'],
    [6, 9, 4, 2, 'y'],
    [7, 9, 1, 1, 'W'],
    [2, 12, 1, 1, 'y'],
    [13, 12, 1, 1, 'y'],
    [5, 13, 1, 1, 'y'],
    [10, 13, 1, 1, 'y'],
    [7, 14, 2, 1, 'y'],
  ]),
  // A red velvet cushion with a gold ring on it (P3).
  'upgrade-velvet': fromRects(16, [
    [2, 9, 12, 5, 'R'],
    [1, 10, 14, 3, 'R'],
    [2, 9, 12, 1, 'E'],
    [3, 13, 10, 1, 'e'],
    [5, 4, 6, 6, 'Y'],
    [6, 5, 4, 4, 'R'],
    [5, 4, 2, 1, 'y'],
    [7, 2, 2, 2, 'C'],
    [7, 2, 1, 1, 'W'],
  ]),
  // An antique glass cabinet: a gold crown over a coin and a gem (P3, A14).
  'upgrade-cabinet': fromRects(16, [
    [5, 0, 6, 1, 'b'],
    [2, 1, 12, 2, 'b'],
    [2, 2, 12, 1, 'd'],
    [3, 3, 10, 10, 'd'],
    [4, 3, 8, 8, 'e'],
    [6, 4, 1, 1, 'y'],
    [9, 4, 1, 1, 'y'],
    [6, 5, 4, 1, 'Y'],
    [4, 6, 8, 1, 'L'],
    [5, 8, 2, 2, 'Y'],
    [5, 8, 1, 1, 'y'],
    [9, 8, 2, 2, 'G'],
    [9, 8, 1, 1, 'W'],
    [4, 10, 8, 1, 'L'],
    [2, 11, 12, 1, 'b'],
    [3, 12, 10, 2, 'd'],
    [7, 12, 2, 1, 'Y'],
    [3, 14, 2, 1, 'e'],
    [11, 14, 2, 1, 'e'],
  ]),
  // A bucket of soapy water with a brush in it (P3).
  'upgrade-cleaning': fromRects(16, [
    [11, 1, 1, 6, 'b'],
    [10, 0, 3, 1, 'b'],
    [3, 6, 10, 9, '3'],
    [4, 7, 8, 8, '4'],
    [4, 7, 8, 2, 'L'],
    [4, 4, 2, 2, 'W'],
    [7, 3, 2, 2, 'C'],
    [3, 5, 1, 1, 'W'],
  ]),
};
