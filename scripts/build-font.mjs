// Turns the m5x7 pixel font (art/fonts/m5x7.ttf, CC0, by Daniel Linssen) into
// a BMFont, drawn at 2x: one PNG with every letter on it, plus an XML file saying where each
// letter is. Phaser loads that pair with this.load.bitmapFont().
//
// Run it only when the font changes:  node scripts/build-font.mjs
//
// m5x7 is drawn on a pixel grid: one font pixel is 64 font units (16 px per
// em). So instead of "drawing" the outlines with smoothing, we test the centre
// of every pixel: inside the outline means lit, outside means empty. That gives
// exactly the pixels the designer drew, with no blur.
import { mkdirSync, writeFileSync } from 'node:fs';
import opentype from 'opentype.js';
import { encodePng } from './png.mjs';

const SOURCE = 'art/fonts/m5x7.ttf';
const OUT_DIR = 'public/assets/fonts';
const NAME = 'm5x7';
const UNITS_PER_PIXEL = 64;
/** Rows above the baseline (capital letters are 7 tall) and below it. */
const ASCENT = 7;
const DESCENT = 2;
const CELL_HEIGHT = ASCENT + DESCENT;
/** Top of one line to the top of the next: a 2 px gap under descenders. */
const LINE_HEIGHT = 11;
/**
 * The "size" Phaser treats as 1x. We keep 8 (like the old font) so existing
 * code still works: bitmapText(..., 8) is native, 16 is exactly 2x.
 */
const NOMINAL_SIZE = 8;
/**
 * Every font pixel is stored as a SCALE x SCALE block (F8: the game is
 * 960x540 but text keeps its old on-screen size), so size 8 draws 2x text
 * without stretching anything. Metrics in the XML are in atlas pixels.
 */
const SCALE = 2;
const ATLAS_WIDTH = 128;
const CHARS = Array.from({ length: 126 - 32 + 1 }, (_, i) =>
  String.fromCharCode(32 + i),
);

/** Splits a glyph path into closed polygons (m5x7 only uses straight lines). */
function polygons(path) {
  const result = [];
  let current = [];
  for (const cmd of path.commands) {
    if (cmd.type === 'M') {
      if (current.length) result.push(current);
      current = [[cmd.x, cmd.y]];
    } else if (cmd.type === 'L') current.push([cmd.x, cmd.y]);
    else if (cmd.type === 'Z') {
      if (current.length) result.push(current);
      current = [];
    } else throw new Error(`Unexpected curve "${cmd.type}" in a pixel font`);
  }
  if (current.length) result.push(current);
  return result;
}

function cross(x1, y1, x2, y2, x, y) {
  return (x2 - x1) * (y - y1) - (x - x1) * (y2 - y1);
}

/** Non-zero winding rule: is the point inside the outline? */
function inside(polys, x, y) {
  let winding = 0;
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      if (y1 <= y && y2 > y && cross(x1, y1, x2, y2, x, y) > 0) winding++;
      else if (y1 > y && y2 <= y && cross(x1, y1, x2, y2, x, y) < 0) winding--;
    }
  }
  return winding !== 0;
}

const font = opentype.loadSync(SOURCE);
const glyphs = CHARS.map((char) => {
  const glyph = font.charToGlyph(char);
  if (glyph.index === 0) throw new Error(`m5x7 has no "${char}"`);
  const advance = Math.round(glyph.advanceWidth / UNITS_PER_PIXEL);
  const polys = polygons(glyph.path);
  // Lit pixels as [column, row], row 0 = top of the capitals.
  const pixels = [];
  for (let row = 0; row < CELL_HEIGHT; row++) {
    for (let col = 0; col < advance + 2; col++) {
      const x = (col + 0.5) * UNITS_PER_PIXEL;
      const y = (ASCENT - row - 0.5) * UNITS_PER_PIXEL;
      if (inside(polys, x, y)) pixels.push([col, row]);
    }
  }
  // Trim to the lit area so the atlas only stores what's drawn.
  const cols = pixels.map(([c]) => c);
  const rows = pixels.map(([, r]) => r);
  const left = pixels.length ? Math.min(...cols) : 0;
  const top = pixels.length ? Math.min(...rows) : 0;
  const width = pixels.length ? Math.max(...cols) - left + 1 : 0;
  const height = pixels.length ? Math.max(...rows) - top + 1 : 0;
  return { char, advance, pixels, left, top, width, height, x: 0, y: 0 };
});

// Pack the letters left to right in rows, 1 px apart so they never bleed.
let packX = 0;
let packY = 0;
for (const g of glyphs) {
  if (packX + g.width > ATLAS_WIDTH) {
    packX = 0;
    packY += CELL_HEIGHT + 1;
  }
  g.x = packX;
  g.y = packY + g.top;
  packX += g.width + 1;
}
const atlasHeight = packY + CELL_HEIGHT;

// White pixels, so setTint() can colour the text in the game.
const W = ATLAS_WIDTH * SCALE;
const H = atlasHeight * SCALE;
const rgba = new Uint8Array(W * H * 4);
for (const g of glyphs) {
  for (const [c, r] of g.pixels) {
    const x0 = (g.x + c - g.left) * SCALE;
    const y0 = (g.y + r - g.top) * SCALE;
    for (let dy = 0; dy < SCALE; dy++) {
      for (let dx = 0; dx < SCALE; dx++) {
        rgba.set([255, 255, 255, 255], ((y0 + dy) * W + x0 + dx) * 4);
      }
    }
  }
}
const S = (n) => n * SCALE;

const charLines = glyphs.map(
  (g) =>
    `    <char id="${g.char.charCodeAt(0)}" x="${S(g.x)}" y="${S(g.y)}" ` +
    `width="${S(g.width)}" height="${S(g.height)}" xoffset="${S(g.left)}" ` +
    `yoffset="${S(g.top)}" xadvance="${S(g.advance)}" page="0" chnl="15"/>`,
);
const xml = `<?xml version="1.0"?>
<!-- Generated by scripts/build-font.mjs from art/fonts/m5x7.ttf. Don't edit by hand. -->
<!-- m5x7 by Daniel Linssen (https://managore.itch.io/m5x7), CC0 1.0. -->
<font>
  <info face="${NAME}" size="${NOMINAL_SIZE}" bold="0" italic="0" smooth="0"/>
  <common lineHeight="${S(LINE_HEIGHT)}" base="${S(ASCENT)}" scaleW="${W}" scaleH="${H}" pages="1"/>
  <pages>
    <page id="0" file="${NAME}.png"/>
  </pages>
  <chars count="${glyphs.length}">
${charLines.join('\n')}
  </chars>
</font>
`;

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(`${OUT_DIR}/${NAME}.png`, encodePng(W, H, rgba));
writeFileSync(`${OUT_DIR}/${NAME}.xml`, xml);
console.log(`Wrote ${OUT_DIR}/${NAME}.png and .xml (${glyphs.length} glyphs)`);
