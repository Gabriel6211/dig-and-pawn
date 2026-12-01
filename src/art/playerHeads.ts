import type { PixelMap } from './palette';

/**
 * The player's head, drawn by hand pixel by pixel at full size (not scaled
 * up like the body parts), so the face and hair read cleanly: curly brown
 * hair with a green bandana tied round the forehead. Letters are palette
 * colours (src/art/palette.ts). Light from the top-left.
 *
 * Each head is a face plus the hair drawn behind and around it, plus the
 * bandana on top.
 */

/** Faces: skin d/w/u/s (edge, shade, base, highlight), brows and eyes e. */
const FACE_FRONT = [
  '.......wuuuuuuude',
  '......wuuuuuuuuud',
  '.....wuuuuuuuuuuud',
  '.....uueeeuuueeeud',
  '...wduuueuuuuueuud',
  '..edwduuuuuuuuuuuud',
  '..edwwuuuuuuuusuuwd',
  '..eddwuuuuuuuuswuwd',
  '...edwuuuuuuuuuuuwd',
  '...edwwuuuuuuuuuuwd',
  '....dwwuuuuddduuwd',
  '....dwwwuuuuuuuwwd',
  '.....dwwwwuuuuwwd',
  '......ddwwwwwwdd',
  '........dddddd',
];

const FACE_SIDE = [
  '..........wuuuude',
  '.........wuuuuuuud',
  '........wuuuuuuuud',
  '........wuuueeeuud',
  '.....wwdwuuuueuuud',
  '....wuuwduuuuuuuusd',
  '....wuwwduuuuuuuuuwd',
  '....dwwdwuuuuuuuuwd',
  '.....dddwuuuuuuuuwd',
  '........wuuuudddwd',
  '........wuuuuuuuwd',
  '........dwwuuuuuwwd',
  '.........dwwwwwwwwd',
  '..........dddddddd',
];

/**
 * Curly hair: e is the darkest brown (the gaps between curls and the
 * outline), d the hair, b the light on the top-left of each curl.
 */
const CURLS = [
  '.....ee..ee..eee......',
  '...eebde.ebde.bdee....',
  '..ebdddeebdddebdddee..',
  '.ebdeddbdedeebdeedde..',
  '.edbdebdddbddeddbdde..',
  'ebdedbedebdedbddebdde.',
  'edbddeddbdedbedbddedde',
  'ebdeddbedbdebdebdbde..',
  'eddebdedebdbdedebdde..',
  'edbdedbdedbdebdeedde..',
  'eddedbdedbedbdedebde..',
  '.edebdedbdedbdeddde...',
  '..eedbdedbdedbdee.....',
];

/** The green bandana: light top edge, mid, dark bottom edge. */
const BAND = ['F', 'f', 'h'];
const BAND_Y = 7;

function grid(width: number, height: number): string[][] {
  return Array.from({ length: height }, () => Array<string>(width).fill('.'));
}

function stamp(g: string[][], rows: readonly string[], x: number, y: number) {
  rows.forEach((row, dy) =>
    [...row].forEach((c, dx) => {
      if (c !== '.' && g[y + dy]?.[x + dx] !== undefined) g[y + dy][x + dx] = c;
    }),
  );
}

/** Ties the bandana round the head and hangs the knot's tails at `knotX`. */
function bandana(g: string[][], knotX: number, tailDir: number): void {
  BAND.forEach((colour, i) => {
    const y = BAND_Y + i;
    const xs = g[y].map((c, x) => (c !== '.' ? x : -1)).filter((x) => x >= 0);
    for (let x = xs[0]; x <= xs[xs.length - 1]; x++) {
      g[y][x] = x === xs[0] || x === xs[xs.length - 1] ? 'h' : colour;
    }
  });
  const tail: [number, number, string][] = [
    [0, 0, 'f'],
    [1, 0, 'h'],
    [2, 1, 'f'],
    [3, 0, 'f'],
    [3, 1, 'h'],
    [4, 0, 'h'],
    [4, 2, 'f'],
    [5, 2, 'h'],
    [5, 3, 'f'],
    [6, 3, 'h'],
  ];
  for (const [dy, dx, c] of tail) {
    const x = knotX + dx * tailDir;
    const y = BAND_Y + dy;
    if (g[y]?.[x] !== undefined) g[y][x] = c;
  }
}

function rows(g: string[][]): PixelMap {
  return g.map((r) => r.join(''));
}

/** Facing down, turned a little to the right: knot at the back (left). */
export const HEAD_FRONT: PixelMap = (() => {
  const g = grid(24, 24);
  stamp(g, CURLS, 1, 0);
  stamp(g, FACE_FRONT, 2, 8);
  bandana(g, 0, 1);
  return rows(g);
})();

/** Profile facing right: more hair at the back, the face at the front. */
export const HEAD_SIDE: PixelMap = (() => {
  const g = grid(24, 24);
  stamp(g, CURLS, 0, 0);
  stamp(g, FACE_SIDE, 3, 8);
  bandana(g, 0, 1);
  return rows(g);
})();

/** From behind: all curls, the knot in the middle with its tails hanging. */
export const HEAD_BACK: PixelMap = (() => {
  const g = grid(24, 24);
  // The back of the head is all curls, down to the nape: the curls are
  // stacked twice so they reach as low as the jaw does from the front.
  stamp(g, CURLS.slice(3), 1, 9);
  stamp(g, CURLS, 1, 0);
  // Ears peek out at the sides.
  stamp(g, ['wu', 'wu', 'dw'], 0, 11);
  stamp(g, ['uw', 'uw', 'wd'], 21, 11);
  bandana(g, 11, 1);
  return rows(g);
})();
