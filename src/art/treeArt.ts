import { CLEAR, type PaletteKey, type PixelMap } from './palette';
import {
  bevel,
  type FrameArt,
  type FrameSpec,
  type Ring,
  toMap,
} from './uiFrames';

/**
 * Upgrade tree art (A11), drawn in code like the rest of the UI kit: a frame
 * per node state, the START medallion, a padlock badge for locked nodes and
 * the faint map grid behind the tree. Same rules as docs/ART.md: palette
 * letters, light from the top-left, a dark `o` outline.
 */

/** A node's look on the tree; the same names as nodeState() in systems/upgrades.ts. */
export const TREE_NODE_STATES = [
  'owned',
  'affordable',
  'available',
  'locked',
] as const;
export type TreeNodeState = (typeof TREE_NODE_STATES)[number];

/**
 * Each state's bevel, outside in. Owned is polished gold, affordable is a
 * bright green ("you can buy this"), too expensive is plain steel and locked
 * is dark iron, so the state reads from the metal, not just a line colour.
 * The last ring is a dark groove the icon sits in.
 */
const NODE_LOOKS: Record<
  TreeNodeState,
  { rings: readonly Ring[]; fill: PaletteKey; studs?: PaletteKey }
> = {
  owned: {
    rings: [
      ['o', 'o'],
      ['y', 'O'],
      ['Y', 'O'],
      ['O', 'd'],
      ['o', 'o'],
    ],
    fill: '1',
    studs: 'W',
  },
  affordable: {
    rings: [
      ['o', 'o'],
      ['G', 'F'],
      ['G', 'f'],
      ['F', 'h'],
      ['o', 'o'],
    ],
    fill: '1',
    studs: 'y',
  },
  available: {
    rings: [
      ['o', 'o'],
      ['4', '2'],
      ['3', '2'],
      ['2', '1'],
      ['o', 'o'],
    ],
    fill: '1',
  },
  locked: {
    rings: [
      ['o', 'o'],
      ['2', '1'],
      ['2', '1'],
      ['1', 'o'],
      ['o', 'o'],
    ],
    fill: 'o',
  },
};

/** Art pixels of frame around a node's icon: the 5 rings plus 1 px of fill. */
export const NODE_FRAME_WIDTH = 6;

/**
 * A node's frame, a 9-slice like the UI kit's (see src/ui/nineSlice.ts): a
 * chunky bevel, with a bright stud in each corner on the gold and green ones.
 */
export function nodeFrame(state: TreeNodeState): FrameArt {
  const look = NODE_LOOKS[state];
  const spec: FrameSpec = {
    size: 20,
    corner: 8,
    cut: 2,
    rings: look.rings,
    fill: look.fill,
  };
  const grid = bevel(spec);
  if (look.studs) {
    const last = spec.size - 1;
    for (const [x, y] of [
      [3, 3],
      [last - 3, 3],
      [3, last - 3],
      [last - 3, last - 3],
    ]) {
      grid[y][x] = look.studs;
    }
  }
  return { size: spec.size, corner: spec.corner, map: toMap(grid) };
}

/** A small padlock (iron shackle, brass body) pinned to locked nodes. */
export const LOCK_BADGE: PixelMap = [
  '..oooo..',
  '.o4334o.',
  '.o3oo2o.',
  '.o3oo2o.',
  'oooooooo',
  'oYyyyYOo',
  'oYYooYOo',
  'oYYooYOo',
  'oOOOOOdo',
  'oooooooo',
];

/**
 * The START hub: a round brass medallion with a compass star, the spot every
 * branch grows from. 40x40, drawn at 2x like the upgrade icons.
 */
export function hubMedallion(): PixelMap {
  const size = 40;
  const centre = (size - 1) / 2;
  const rows: string[] = [];
  for (let y = 0; y < size; y++) {
    let row = '';
    for (let x = 0; x < size; x++) {
      const dx = x - centre;
      const dy = y - centre;
      const d = Math.hypot(dx, dy);
      // Light from the top-left: the side facing it is lit.
      const lit = dx + dy < -4;
      const shade = dx + dy > 4;
      let p: string;
      if (d > 19.6) p = CLEAR;
      else if (d > 18.4) p = 'o';
      else if (d > 16.4) p = lit ? 'y' : shade ? 'O' : 'Y';
      else if (d > 15.2) p = shade ? 'd' : 'O';
      else if (d > 14) p = 'o';
      else p = star(dx, dy) ?? (d > 12.4 && tick(dx, dy) ? '3' : '1');
      row += p;
    }
    rows.push(row);
  }
  return rows;
}

/** Whether (a, b), folded into one quarter, is inside the compass star. */
function inStar(a: number, b: number): boolean {
  // Four long thin points along the axes...
  const long = (u: number, v: number) => v * 4 + u < 13.5;
  // ...and four short ones on the diagonals.
  const short = Math.abs(a - b) * 2.2 + (a + b) * 0.55 < 6.5;
  return long(a, b) || long(b, a) || short;
}

/** The compass star's pixel at (dx, dy) from the centre, outline included. */
function star(dx: number, dy: number): string | undefined {
  if (!inStar(Math.abs(dx), Math.abs(dy))) {
    // One pixel of outline around the star.
    for (const [ox, oy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      if (inStar(Math.abs(dx + ox), Math.abs(dy + oy))) return 'o';
    }
    return undefined;
  }
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return 'W'; // the pivot
  // The north point is red, like a real compass needle.
  if (dy < -1 && Math.abs(dx) < 1.5) return dx < 0 ? 'E' : 'R';
  // Halves facing the top-left are bright gold, the others darker.
  if (dx < 0) return 'y';
  return dy < 0 ? 'Y' : 'O';
}

/** Small tick marks around the dial at the eight compass points. */
function tick(dx: number, dy: number): boolean {
  const turns = Math.atan2(dy, dx) / (Math.PI / 4);
  return Math.abs(turns - Math.round(turns)) < 0.08;
}

/**
 * One 32x32 tile of the tree's background: a dark survey map with a faint
 * cross where the grid lines meet and dotted lines between. Low contrast, so
 * the nodes stand out.
 */
export function mapTile(): PixelMap {
  const size = 32;
  const rows: string[] = [];
  for (let y = 0; y < size; y++) {
    let row = '';
    for (let x = 0; x < size; x++) {
      const cross =
        (x === 0 && (y <= 2 || y >= size - 2)) ||
        (y === 0 && (x <= 2 || x >= size - 2));
      const dot = (x === 0 || y === 0) && (x + y) % 4 === 0;
      row += cross || dot ? 'h' : '1';
    }
    rows.push(row);
  }
  return rows;
}
