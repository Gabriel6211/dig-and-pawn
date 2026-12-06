/**
 * Grandpa's treasure map (P9), drawn from rectangles in art pixels: an old
 * parchment torn into four pieces, pinned to the wall. A piece not found yet
 * is a dotted gap. Used small on the shop wall and big in the map panel.
 *
 * Pieces, in HOARD_MILESTONES' map-piece order: 0 = Grandpa's torn corner
 * (top left, the compass), 1 = Beach (top right, the coast), 2 = Battlefield
 * (bottom left, the road), 3 = Ruins (bottom right, the stones and the X).
 */
/** x, y, width, height, colour. */
export type MapRect = [number, number, number, number, number];

export const MAP_ART = { width: 32, height: 24 } as const;

/**
 * SHOP_THEME.outline's value, which ShopProp looks for to draw the lit glow.
 * Not imported: shopTheme loads Phaser, and this art is tested without it.
 */
const OUTLINE = 0x0a0d18;
const GLOW = 0xf7d27a;
const PAPER = 0xead6a6;
const PAPER_DARK = 0xc9ae7c;
const INK = 0x6b4a2b;
const SEA = 0x5f9fc0;
const SAND = 0xf0dc9a;
const STONE = 0x8d8a85;
const RED = 0xe43b44;
const BRASS = 0xd9a441;
const GAP = 0x9a7d58;

/** Each piece's box: top left, top right, bottom left, bottom right. */
const PIECES: readonly [number, number, number, number][] = [
  [0, 3, 16, 10],
  [17, 3, 15, 10],
  [0, 14, 16, 10],
  [17, 14, 15, 10],
];

/** What's drawn on each piece, in the piece's own coordinates. */
const DETAILS: readonly MapRect[][] = [
  // Grandpa's corner: a compass rose and a scribbled line.
  [
    [5, 2, 1, 5, INK],
    [3, 4, 5, 1, INK],
    [5, 1, 1, 1, RED],
    [9, 6, 4, 1, PAPER_DARK],
    [9, 8, 3, 1, PAPER_DARK],
  ],
  // Beach: the sea down the right edge, the sand, a palm.
  [
    [10, 1, 4, 8, SEA],
    [8, 1, 2, 8, SAND],
    [4, 3, 1, 3, INK],
    [3, 2, 3, 1, 0x4f9a38],
  ],
  // Battlefield: a dashed road from the corner towards the Ruins.
  [
    [2, 2, 2, 1, INK],
    [5, 3, 2, 1, INK],
    [8, 4, 2, 1, INK],
    [11, 5, 2, 1, INK],
    [14, 6, 1, 1, INK],
    [3, 6, 1, 3, PAPER_DARK],
    [2, 7, 3, 1, PAPER_DARK],
  ],
  // Ruins: old stones.
  [
    [2, 5, 3, 3, STONE],
    [6, 4, 2, 4, STONE],
    [2, 2, 1, 1, INK],
    [4, 2, 1, 1, INK],
  ],
];

/** The X on the Ruins piece, where the hoard is. */
const X: readonly MapRect[] = [
  [9, 3, 1, 1, RED],
  [10, 4, 1, 1, RED],
  [11, 5, 1, 1, RED],
  [11, 3, 1, 1, RED],
  [9, 5, 1, 1, RED],
];

export interface MapArtOptions {
  /** Which of the four pieces are found. */
  found: readonly boolean[];
  /** Pieces drawn with a gold outline: just found. */
  glow?: readonly number[];
}

/** The map's rectangles, back to front. */
export function treasureMapRects({
  found,
  glow = [],
}: MapArtOptions): MapRect[] {
  const rects: MapRect[] = [
    // The brass pin holding it to the wall.
    [15, 0, 2, 2, BRASS],
    [15, 2, 2, 1, OUTLINE],
  ];
  PIECES.forEach(([x, y, w, h], i) => {
    if (!found[i]) {
      rects.push(...dottedBox(x, y, w, h));
      return;
    }
    rects.push(
      [x, y, w, h, glow.includes(i) ? GLOW : OUTLINE],
      [x + 1, y + 1, w - 2, h - 2, PAPER],
    );
    const details = i === 3 ? [...DETAILS[i], ...X] : DETAILS[i];
    for (const [dx, dy, dw, dh, c] of details) {
      rects.push([x + dx, y + dy, dw, dh, c]);
    }
  });
  return rects;
}

/** A piece not found yet: a dotted outline where it goes. */
function dottedBox(x: number, y: number, w: number, h: number): MapRect[] {
  const dots: MapRect[] = [];
  for (let dx = 0; dx < w; dx += 2) {
    dots.push([x + dx, y, 1, 1, GAP], [x + dx, y + h - 1, 1, 1, GAP]);
  }
  for (let dy = 2; dy < h - 1; dy += 2) {
    dots.push([x, y + dy, 1, 1, GAP], [x + w - 1, y + dy, 1, 1, GAP]);
  }
  return dots;
}
