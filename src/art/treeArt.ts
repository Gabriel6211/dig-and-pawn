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

/** Art pixels of frame around a node's icon: the 5 rings plus 2 px of fill. */
export const NODE_FRAME_WIDTH = 7;

/**
 * A node's frame, a 9-slice like the UI kit's (see src/ui/nineSlice.ts): a
 * chunky bevel with cut corners (an octagon, like a socket for a gem) and a
 * rivet in each corner, bright on the gold and green frames, dull iron on
 * the others.
 */
export function nodeFrame(state: TreeNodeState): FrameArt {
  const look = NODE_LOOKS[state];
  const spec: FrameSpec = {
    size: 26,
    corner: 11,
    cut: 4,
    rings: look.rings,
    fill: look.fill,
  };
  const grid = bevel(spec);
  const last = spec.size - 1;
  const [head, rim] = look.studs ? [look.studs, look.rings[3][1]] : ['3', '1'];
  for (const [x, y] of [
    [4, 4],
    [last - 5, 4],
    [4, last - 5],
    [last - 5, last - 5],
  ]) {
    grid[y][x] = head;
    grid[y][x + 1] = rim;
    grid[y + 1][x] = rim;
    grid[y + 1][x + 1] = 'o';
  }
  return { size: spec.size, corner: spec.corner, map: toMap(grid) };
}

/** A padlock (iron shackle, brass body, dark keyhole) pinned to locked nodes. */
export const LOCK_BADGE: PixelMap = [
  '...oooooo...',
  '..o554433o..',
  '.o4oooooo2o.',
  '.o4o....o2o.',
  '.o3o....o2o.',
  'oooooooooooo',
  'oyyyyyyyyYOo',
  'oyYYYooYYYOo',
  'oyYYYooYYYOo',
  'oyYYYYoYYYOo',
  'oYOOOOOOOOdo',
  'oooooooooooo',
];

/**
 * The START hub: a round brass medallion, like the dial of an old compass,
 * with tick marks around a dark face and a faint compass rose behind the
 * word START (written on it with the game font). 68x68, drawn at 2x like
 * the icons and node frames.
 */
export const HUB_SIZE = 68;
export function hubMedallion(): PixelMap {
  const size = HUB_SIZE;
  const centre = (size - 1) / 2;
  const R = size / 2 - 0.4;
  const rows: string[] = [];
  for (let y = 0; y < size; y++) {
    let row = '';
    for (let x = 0; x < size; x++) {
      const dx = x - centre;
      const dy = y - centre;
      const d = Math.hypot(dx, dy);
      // How much this point faces the light (top-left): 1 lit, -1 shaded.
      const light = d === 0 ? 0 : -(dx + dy) / (d * Math.SQRT2);
      let p: string;
      if (d > R) p = CLEAR;
      else if (d > R - 1.2) p = 'o';
      else if (d > R - 4) p = brass(light);
      else if (d > R - 5) p = 'o';
      else if (d > R - 7) p = dialTick(dx, dy) ? 'Y' : brass(-light, true);
      else if (d > R - 8) p = 'o';
      else p = rose(dx, dy) ? '2' : '1';
      row += p;
    }
    rows.push(row);
  }
  return rows;
}

/** A brass ramp by light; `dim` is the darker inner band. */
function brass(light: number, dim = false): string {
  const ramp = dim ? ['e', 'd', 'O', 'O'] : ['d', 'O', 'Y', 'y'];
  const i = Math.min(3, Math.max(0, Math.floor((light + 1) * 2)));
  return ramp[i];
}

/** Gold tick marks in the dial's inner band, at the eight compass points. */
function dialTick(dx: number, dy: number): boolean {
  const turns = Math.atan2(dy, dx) / (Math.PI / 4);
  const off = Math.abs(turns - Math.round(turns)) * (Math.PI / 4);
  return off * Math.hypot(dx, dy) < 0.75; // px from the tick's centre line
}

/** A faint eight-point compass rose behind the text. */
function rose(dx: number, dy: number): boolean {
  const a = Math.abs(dx);
  const b = Math.abs(dy);
  const long = (u: number, v: number) => v * 5 + u < 24;
  const diagonal = Math.abs(a - b) * 3 + (a + b) * 0.5 < 11;
  return long(a, b) || long(b, a) || diagonal;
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
