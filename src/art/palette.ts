/**
 * Endesga 32 (docs/ART.md), as the one-letter codes the pixel maps in this
 * folder are drawn with. Each map is a list of rows; each character is one
 * pixel: a letter below, or '.' for transparent. These are the same 32 colours
 * as art/palette/endesga-32.hex, so a map can only use palette colours.
 *
 * The letters are picked to be easy to remember:
 * - digits 1-5 are the steel ramp, dark to light (5 = near-white silver)
 * - lower/upper case pairs are a darker/lighter shade, e.g. Y/y gold
 * - o is the #181425 outline every item icon has
 */
export const PALETTE = {
  // Sand & earth, dark → light
  e: '#3e2731',
  d: '#733e39',
  b: '#b86f50',
  t: '#e4a672',
  s: '#ead4aa',
  // Copper, rust, skin
  r: '#be4a2f',
  c: '#d77643',
  w: '#c28569',
  u: '#e8b796',
  // Red
  R: '#a22633',
  E: '#e43b44',
  k: '#f6757a',
  X: '#ff0044',
  // Gold, dark → light (r and W finish the ramp)
  O: '#f77622',
  Y: '#feae34',
  y: '#fee761',
  // Green
  h: '#193c3e',
  f: '#265c42',
  F: '#3e8948',
  G: '#63c74d',
  // Blue
  B: '#124e89',
  L: '#0099db',
  C: '#2ce8f5',
  // Steel & silver, dark → light
  o: '#181425',
  '1': '#262b44',
  '2': '#3a4466',
  '3': '#5a6988',
  '4': '#8b9bb4',
  '5': '#c0cbdc',
  W: '#ffffff',
  // Purple
  p: '#68386c',
  P: '#b55088',
} as const;

export type PaletteKey = keyof typeof PALETTE;

/** The character for a transparent pixel. */
export const CLEAR = '.';

/** A pixel map: equal-length rows of palette keys or '.'. */
export type PixelMap = readonly string[];
