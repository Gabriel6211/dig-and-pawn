import Phaser from 'phaser';

/*
 * The shop screen redesign (owner's brief, made with Claude Design): its own
 * colours and the "pixel frame" used on its panels and buttons. The brief's
 * reference canvas is 1600x900; our design canvas is 960x540, so its numbers
 * are multiplied by 0.6 here.
 */

export const SHOP_THEME = {
  /** Behind the tray, under the panels. */
  tray: 0x10142a,
  /** Inside a panel. */
  panel: 0x1d2440,
  /** Darker boxes inside a panel (sell options, value row). */
  well: 0x141a30,
  /** Small secondary buttons and chips. */
  chip: 0x2b3458,
  /** Every frame's outer outline. */
  outline: 0x0a0d18,
  /** The line under the shop scene, above the tray. */
  trimDark: 0x0a0d18,
  trimGold: 0xc98a4a,
  wood: 0x6e3b2e,
  woodDark: 0x3a1912,
  ink: 0x1a0f0a,
  text: 0xf3e6c8,
  label: 0x9fa8c8,
  gold: 0xf5c542,
  primary: 0xf5b53a,
  primaryText: 0x2a160a,
  blue: 0x2f6fae,
} as const;

/**
 * Draws the brief's pixel frame (§6) into `g`: a solid outline around the
 * box, the fill, a light line along the inner top and a shadow along the
 * inner bottom. `line` is the outline's thickness in game pixels; the
 * highlight and shadow follow it. No rounded corners.
 */
export function pixelFrame(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  fill: number,
  line = 2,
): Phaser.GameObjects.Graphics {
  const shadow = Math.round(line * 1.34);
  return g
    .fillStyle(SHOP_THEME.outline)
    .fillRect(x - line, y - line, width + 2 * line, height + 2 * line)
    .fillStyle(fill)
    .fillRect(x, y, width, height)
    .fillStyle(0xffffff, 0.14)
    .fillRect(x, y, width, line)
    .fillStyle(0x000000, 0.35)
    .fillRect(x, y + height - shadow, width, shadow)
    .fillStyle(0xffffff, 1);
}

/**
 * A tiny icon from the brief's mockup, as rectangles on a size x size grid
 * (its SVGs use shape-rendering crispEdges): [x, y, width, height, colour].
 */
export interface PixelIcon {
  size: number;
  rects: [number, number, number, number, number][];
}

const T = SHOP_THEME;
/** The brief's icons (pawnshop-ui-mockup.html), same pixels and colours. */
export const SHOP_ICONS = {
  coins: {
    size: 9,
    rects: [
      [1, 6, 7, 3, T.ink],
      [2, 6, 5, 2, 0xd98a2b],
      [2, 6, 5, 1, T.gold],
      [1, 3, 7, 3, T.ink],
      [2, 3, 5, 2, 0xd98a2b],
      [2, 3, 5, 1, T.gold],
      [1, 0, 7, 3, T.ink],
      [2, 0, 5, 2, T.gold],
      [3, 1, 3, 1, 0xfff1a8],
    ],
  },
  sun: {
    size: 8,
    rects: [
      [2, 2, 4, 4, T.gold],
      [3, 0, 2, 1, T.gold],
      [3, 7, 2, 1, T.gold],
      [0, 3, 1, 2, T.gold],
      [7, 3, 1, 2, T.gold],
    ],
  },
  skillTree: {
    size: 8,
    rects: [
      [3, 0, 2, 2, T.gold],
      [0, 5, 2, 2, T.gold],
      [6, 5, 2, 2, T.gold],
      [3, 2, 2, 2, T.text],
      [1, 4, 6, 1, T.text],
    ],
  },
  detector: {
    size: 8,
    rects: [
      [6, 0, 1, 5, T.text],
      [5, 0, 2, 1, T.text],
      [3, 5, 4, 1, T.text],
      [0, 5, 4, 3, T.gold],
      [1, 6, 2, 1, T.wood],
    ],
  },
  book: {
    size: 8,
    rects: [
      [0, 1, 8, 6, T.gold],
      [0, 0, 3, 6, T.text],
      [5, 0, 3, 6, T.text],
      [3, 1, 2, 5, T.text],
      [4, 1, 1, 5, T.ink],
    ],
  },
  door: {
    size: 8,
    rects: [
      [1, 0, 6, 8, T.wood],
      [2, 1, 4, 3, 0x2b4f78],
      [5, 5, 1, 1, 0xfff1d6],
      [0, 2, 1, 1, T.primaryText],
    ],
  },
  goDetecting: {
    size: 8,
    rects: [
      [5, 0, 1, 5, 0xf3f7ff],
      [4, 0, 3, 1, 0xf3f7ff],
      [3, 4, 3, 1, 0xf3f7ff],
      [0, 5, 4, 2, T.gold],
      [0, 7, 8, 1, 0x1d4a78],
    ],
  },
  magnifier: {
    size: 6,
    rects: [
      [1, 0, 2, 1, T.text],
      [0, 1, 1, 2, T.text],
      [3, 1, 1, 2, T.text],
      [1, 3, 2, 1, T.text],
      [4, 4, 2, 2, T.gold],
    ],
  },
  pause: {
    size: 8,
    rects: [
      [1, 1, 2, 6, T.text],
      [5, 1, 2, 6, T.text],
    ],
  },
  lock: {
    size: 10,
    rects: [
      [2, 0, 5, 1, 0xc9b9a0],
      [1, 1, 1, 4, 0xc9b9a0],
      [7, 1, 1, 4, 0xc9b9a0],
      [0, 4, 9, 6, 0xc9b9a0],
      [4, 6, 1, 2, 0x2a2236],
    ],
  },
} satisfies Record<string, PixelIcon>;
