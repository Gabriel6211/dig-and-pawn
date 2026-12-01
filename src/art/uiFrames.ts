import { CLEAR, type PaletteKey, type PixelMap } from './palette';

/**
 * The UI kit's frames (A7): windows, sunken wells and buttons, as pixel maps
 * in the Endesga 32 palette (src/art/palette.ts), drawn at the game's own
 * pixel size (1 art pixel = 1 game pixel at 960x540, like Graveyard Keeper's
 * menus).
 *
 * Each frame is a small square that the UI stretches as a 9-slice (see
 * src/ui/nineSlice.ts): the corners stay as drawn, the edges stretch one way
 * and the middle both ways. So everything decorative (corner brackets,
 * rivets, chamfers) lives in the corners, and every edge row/column is the
 * same colour all along, so stretching it only makes the line longer.
 *
 * Frames are built from rings, outside in, each with a colour for the lit
 * top/left sides and one for the shaded bottom/right sides (light comes from
 * the top-left, docs/ART.md). Several rings make the multi-step bevels.
 */
export interface FrameArt {
  /** The map is size x size. */
  size: number;
  /** Corner squares of the 9-slice: never stretched. */
  corner: number;
  map: PixelMap;
}

/** A ring's colour on the lit top/left sides and the shaded bottom/right. */
export type Ring = readonly [lit: PaletteKey, shade: PaletteKey];

export interface FrameSpec {
  size: number;
  corner: number;
  /** Outside in. Ring 0 is the outline. */
  rings: readonly Ring[];
  fill: PaletteKey;
  /** Chamfer: how many pixels each corner is cut diagonally. */
  cut: number;
}

/** Builds a bevelled square: rings, a chamfer on each corner, then the fill. */
export function bevel(spec: FrameSpec): string[][] {
  const { size, rings, fill, cut } = spec;
  const last = size - 1;
  const grid: string[][] = [];
  for (let y = 0; y < size; y++) {
    const row: string[] = [];
    for (let x = 0; x < size; x++) {
      // Steps from the nearest corner, along both axes.
      const fromCorner = Math.min(x, last - x) + Math.min(y, last - y);
      const depth = Math.min(x, y, last - x, last - y);
      let pixel: string;
      if (fromCorner < cut) pixel = CLEAR;
      else if (fromCorner === cut) pixel = rings[0][0];
      else if (depth < rings.length) {
        // Lit: the top row and left column of this ring, except the two
        // corner pixels that touch the shaded sides.
        const lit =
          (y === depth && x < last - depth) ||
          (x === depth && y < last - depth);
        pixel = rings[depth][lit ? 0 : 1];
      } else pixel = fill;
      row.push(pixel);
    }
    grid.push(row);
  }
  return grid;
}

interface MetalRamp {
  outline: PaletteKey;
  light: PaletteKey;
  face: PaletteKey;
  dark: PaletteKey;
}

/**
 * Draws a shape (`#` pixels) as a raised metal piece lit from the top-left: a
 * 1 px outline, a light top/left edge, a dark bottom/right edge and a
 * mid-tone face. The light never flips, so a mirrored shape is still lit
 * from the top-left.
 */
function shadeShape(
  grid: string[][],
  shape: PixelMap,
  originX: number,
  originY: number,
  ramp: MetalRamp,
): void {
  const inShape = (x: number, y: number) =>
    y >= 0 && y < shape.length && x >= 0 && x < shape[y].length
      ? shape[y][x] === '#'
      : false;
  for (let y = 0; y < shape.length; y++) {
    for (let x = 0; x < shape[y].length; x++) {
      if (!inShape(x, y)) continue;
      let p: PaletteKey;
      if (
        !inShape(x - 1, y) ||
        !inShape(x + 1, y) ||
        !inShape(x, y - 1) ||
        !inShape(x, y + 1)
      )
        p = ramp.outline;
      else if (!inShape(x - 2, y) || !inShape(x, y - 2)) p = ramp.light;
      else if (!inShape(x + 2, y) || !inShape(x, y + 2)) p = ramp.dark;
      else p = ramp.face;
      grid[originY + y][originX + x] = p;
    }
  }
}

const flipX = (m: PixelMap): PixelMap =>
  m.map((row) => [...row].reverse().join(''));
const flipY = (m: PixelMap): PixelMap => [...m].reverse();

const STEEL: MetalRamp = { outline: 'o', light: '5', face: '4', dark: '3' };

/** The window's corner bracket (top-left one; the others are mirrored). */
const BRACKET: PixelMap = [
  '##############..',
  '##############..',
  '##############..',
  '##############..',
  '##############..',
  '##############..',
  '#######.........',
  '######..........',
  '######..........',
  '######..........',
  '######..........',
  '######..........',
  '######..........',
  '######..........',
  '................',
  '................',
];

/** Adds an iron bracket with a rivet to each corner of a window. */
function addBrackets(grid: string[][]): void {
  const n = grid.length;
  const w = BRACKET[0].length;
  const h = BRACKET.length;
  shadeShape(grid, BRACKET, 0, 0, STEEL);
  shadeShape(grid, flipX(BRACKET), n - w, 0, STEEL);
  shadeShape(grid, flipY(BRACKET), 0, n - h, STEEL);
  shadeShape(grid, flipX(flipY(BRACKET)), n - w, n - h, STEEL);
  // Rivets: a bright head with a dark rim below-right.
  for (const [x, y] of [
    [2, 2],
    [n - 4, 2],
    [2, n - 4],
    [n - 4, n - 4],
  ]) {
    grid[y][x] = 'W';
    grid[y][x + 1] = '4';
    grid[y + 1][x] = '4';
    grid[y + 1][x + 1] = '2';
  }
}

export const toMap = (grid: string[][]): PixelMap =>
  grid.map((row) => row.join(''));

/**
 * A window: a dark wooden frame (three bevel steps), a groove, a thin brass
 * trim, and iron corner brackets with rivets. The inside is COLORS.panel.
 */
export function panelFrame(): FrameArt {
  const spec: FrameSpec = {
    size: 36,
    corner: 17,
    cut: 1,
    rings: [
      ['o', 'o'], // outline
      ['t', 'd'], // wood: lit edge
      ['b', 'd'], // wood, four steps darker inwards
      ['d', 'e'],
      ['d', 'e'],
      ['e', 'e'],
      ['o', 'o'], // groove
      ['Y', 'O'], // brass trim
      ['o', '2'], // the inside, sunk under the trim
    ],
    fill: '1',
  };
  const grid = bevel(spec);
  addBrackets(grid);
  return { size: spec.size, corner: spec.corner, map: toMap(grid) };
}

/**
 * A sunken well inside a window: item slots, bars, the price box. Its top
 * and left sides are in shadow and its bottom/right lip catches the light.
 * `selected` is the same well lit up (a lighter inside and a brighter lip):
 * how a selected slot or the price box being typed in shows.
 */
export function insetFrame(selected = false): FrameArt {
  const spec: FrameSpec = {
    size: 12,
    corner: 4,
    cut: 1,
    rings: selected
      ? [
          ['o', '5'],
          ['2', '4'],
        ]
      : [
          ['o', '3'],
          ['o', '2'],
        ],
    fill: selected ? '3' : 'o',
  };
  return { size: spec.size, corner: spec.corner, map: toMap(bevel(spec)) };
}

/**
 * A small raised box for speech bubbles and tooltips: too small for the
 * window's brackets, so just an outline and a one-step bevel.
 */
export function tooltipFrame(): FrameArt {
  const spec: FrameSpec = {
    size: 10,
    corner: 4,
    cut: 1,
    rings: [
      ['o', 'o'],
      ['3', '2'],
    ],
    fill: '1',
  };
  return { size: spec.size, corner: spec.corner, map: toMap(bevel(spec)) };
}

/** The four looks of a button, in frame order. */
export const BUTTON_STATES = [
  'normal',
  'hover',
  'pressed',
  'disabled',
] as const;
export type ButtonState = (typeof BUTTON_STATES)[number];

const BUTTON_LOOKS: Record<
  ButtonState,
  { rings: readonly Ring[]; fill: PaletteKey }
> = {
  normal: {
    rings: [
      ['o', 'o'],
      ['O', 'd'], // brass rim
      ['b', 'e'], // wood bevel, two steps
      ['b', 'e'],
    ],
    fill: 'd',
  },
  hover: {
    rings: [
      ['o', 'o'],
      ['y', 'O'],
      ['t', 'd'],
      ['t', 'd'],
    ],
    fill: 'r',
  },
  pressed: {
    rings: [
      ['o', 'o'],
      ['d', 'O'],
      ['e', 'b'],
      ['e', 'd'],
    ],
    fill: 'd',
  },
  disabled: {
    rings: [
      ['o', 'o'],
      ['3', '1'],
      ['2', '1'],
      ['2', '1'],
    ],
    fill: '1',
  },
};

/**
 * A button: a raised wooden plaque with a brass rim. Hover warms it up and
 * brightens the rim, pressed flips the bevel so it looks pushed in, and
 * disabled is flat grey.
 */
export function buttonFrame(state: ButtonState): FrameArt {
  const spec: FrameSpec = {
    size: 16,
    corner: 6,
    cut: 2,
    ...BUTTON_LOOKS[state],
  };
  return { size: spec.size, corner: spec.corner, map: toMap(bevel(spec)) };
}
